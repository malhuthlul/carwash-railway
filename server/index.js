import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

import { q, tx, migrate, getSettings } from './db.js';
import { signIn, requireStaff, requireOwner } from './auth.js';
import { sendWhatsApp, verifyTwilio, normalizePhone, whatsappEnabled } from './whatsapp.js';
import { stampCardSvg, offerCardSvg, renderPng, decodeImagePath, publicBase } from './card.js';
import { monthCost, campaignEstimate } from './costs.js';
import { insights, customerStats, customerProfile, segmentIds, SEGMENTS } from './analytics.js';
import {
  CHECKIN_TEXT, detectLang, intentOf, checkinMessage, balanceMessage, helpMessage, stopMessage, offerMessage, offerImageParams,
} from './messages.js';
import { findOrCreateCustomer, addStamp, notifyAfterSale, openRewards } from './loyalty.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', true); // Railway sits behind a proxy; needed for https URLs and Twilio signatures
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const httpError = (status, message) => Object.assign(new Error(message), { status });

app.get('/health', (req, res) => res.json({ ok: true }));

/* ------------------------------------------------------------------ auth */

app.get('/api/staff/list', wrap(async (req, res) => {
  const { rows } = await q(`SELECT id, name, role FROM staff WHERE active AND role <> 'worker' ORDER BY role DESC, name`);
  res.json(rows);
}));

app.post('/api/login', wrap(async (req, res) => {
  const { staffId, pin } = req.body;
  const { rows } = await q(`SELECT * FROM staff WHERE id = $1 AND active AND role <> 'worker'`, [staffId]);
  const staff = rows[0];
  if (!staff || !staff.pin_hash || !(await bcrypt.compare(String(pin || ''), staff.pin_hash))) throw httpError(401, 'Wrong PIN');
  signIn(res, staff);
  res.json({ id: staff.id, name: staff.name, role: staff.role });
}));

app.post('/api/logout', (req, res) => {
  res.clearCookie('session');
  res.json({ ok: true });
});

app.get('/api/me', requireStaff, wrap(async (req, res) => {
  res.json({ ...req.staff, settings: await getSettings(), whatsapp: whatsappEnabled() });
}));

/* -------------------------------------------------------------- cashier */

app.get('/api/services', requireStaff, wrap(async (req, res) => {
  const all = req.query.all === '1' && req.staff.role === 'owner';
  const { rows } = await q(`SELECT * FROM services ${all ? '' : 'WHERE active'} ORDER BY sort, id`);
  res.json(rows);
}));

app.get('/api/workers', requireStaff, wrap(async (req, res) => {
  const { rows } = await q(`SELECT id, name FROM staff WHERE active AND role = 'worker' ORDER BY name`);
  res.json(rows);
}));

app.get('/api/customers/lookup', requireStaff, wrap(async (req, res) => {
  const phone = normalizePhone(req.query.phone);
  if (!phone) throw httpError(400, 'Phone required');
  const { rows } = await q(
    `SELECT c.*, (SELECT count(*)::int FROM sales s WHERE s.customer_id = c.id AND s.voided_at IS NULL) AS visits,
            (SELECT max(created_at) FROM sales s WHERE s.customer_id = c.id AND s.voided_at IS NULL) AS last_visit
     FROM customers c WHERE phone = $1`, [phone]);
  const customer = rows[0] || null;
  res.json({ phone, customer, rewards: customer ? await openRewards(customer.id) : [] });
}));

app.get('/api/rewards/:code', requireStaff, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT r.*, c.phone, c.name FROM rewards r JOIN customers c ON c.id = r.customer_id WHERE r.code = $1`,
    [req.params.code.trim()]);
  if (!rows[0]) throw httpError(404, 'Code not found');
  res.json(rows[0]);
}));

app.get('/api/offers/:code', requireStaff, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT id, name, code, discount_type, discount_value, valid_until, headline_ar, headline_en FROM campaigns
     WHERE code = $1 AND status <> 'draft' AND (valid_until IS NULL OR valid_until >= (now() AT TIME ZONE '${process.env.TZ_NAME || 'Asia/Riyadh'}')::date)`,
    [String(req.params.code).trim().toUpperCase()]);
  if (!rows[0]) throw httpError(404, 'Offer code not found or expired');
  res.json(rows[0]);
}));

app.get('/api/checkins', requireStaff, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT k.id, k.created_at, c.id AS customer_id, c.phone, c.name, c.stamps
     FROM checkins k JOIN customers c ON c.id = k.customer_id
     WHERE k.status = 'waiting' AND k.created_at > now() - interval '3 hours'
     ORDER BY k.created_at`);
  res.json(rows);
}));

app.post('/api/checkins/:id/dismiss', requireStaff, wrap(async (req, res) => {
  await q(`UPDATE checkins SET status = 'dismissed' WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
}));

app.post('/api/sales', requireStaff, wrap(async (req, res) => {
  const { items = [], phone: rawPhone, name, plate, payment_method, reward_code, offer_code, idempotency_key, checkin_id, consent, workers = [] } = req.body;
  if (reward_code && offer_code) throw httpError(400, 'Use either a reward or an offer, not both');
  if (!items.length) throw httpError(400, 'Add at least one service');
  if (!['cash', 'card'].includes(payment_method)) throw httpError(400, 'Choose cash or card');

  // A retried request (double tap, flaky wifi) returns the original sale instead of charging twice.
  if (idempotency_key) {
    const prev = await q('SELECT * FROM sales WHERE idempotency_key = $1', [idempotency_key]);
    if (prev.rows[0]) return res.json({ sale: prev.rows[0], duplicate: true });
  }

  const result = await tx(async (c) => {
    const settings = await getSettings(c);

    // Prices always come from the database, never from the browser.
    const ids = items.map((i) => Number(i.service_id));
    const { rows: svc } = await c.query('SELECT * FROM services WHERE id = ANY($1) AND active', [ids]);
    const byId = new Map(svc.map((s) => [s.id, s]));
    const lines = items.map((i) => {
      const s = byId.get(Number(i.service_id));
      if (!s) throw httpError(400, 'Unknown service');
      return { service: s, qty: Math.max(1, parseInt(i.qty, 10) || 1) };
    });
    // Workers on the car: required whenever any workers are set up.
    const workerIds = [...new Set(workers.map(Number).filter(Boolean))];
    const { rows: wk } = await c.query(`SELECT id FROM staff WHERE active AND role = 'worker' AND id = ANY($1)`, [workerIds]);
    if (wk.length !== workerIds.length) throw httpError(400, 'Unknown worker');
    if (!workerIds.length) {
      const any = await c.query(`SELECT 1 FROM staff WHERE active AND role = 'worker' LIMIT 1`);
      if (any.rows[0]) throw httpError(400, 'Choose who washed the car');
    }

    const subtotal = round2(lines.reduce((sum, l) => sum + l.service.price * l.qty, 0));

    let customer = null;
    const phone = normalizePhone(rawPhone);
    let reward = null;

    if (reward_code) {
      const r = await c.query(`SELECT * FROM rewards WHERE code = $1 FOR UPDATE`, [String(reward_code).trim()]);
      reward = r.rows[0];
      if (!reward) throw httpError(400, 'Reward code not found');
      if (reward.status !== 'open') throw httpError(400, 'Reward code already used');
      const owner = await c.query('SELECT * FROM customers WHERE id = $1', [reward.customer_id]);
      if (phone && owner.rows[0].phone !== phone) throw httpError(400, 'This code belongs to a different customer');
      customer = owner.rows[0];
    }
    if (!customer && phone) customer = await findOrCreateCustomer(c, phone, name || null);
    if (customer && name && !customer.name) {
      customer = (await c.query('UPDATE customers SET name = $2 WHERE id = $1 RETURNING *', [customer.id, name])).rows[0];
    }
    if (customer && consent && !customer.opted_in) {
      customer = (await c.query('UPDATE customers SET opted_in = true WHERE id = $1 RETURNING *', [customer.id])).rows[0];
    }

    let campaign = null;
    if (offer_code) {
      const r = await c.query(
        `SELECT * FROM campaigns WHERE code = $1 AND status <> 'draft'
         AND (valid_until IS NULL OR valid_until >= (now() AT TIME ZONE '${process.env.TZ_NAME || 'Asia/Riyadh'}')::date)`,
        [String(offer_code).trim().toUpperCase()]);
      campaign = r.rows[0];
      if (!campaign) throw httpError(400, 'Offer code not found or expired');
      if (customer) {
        const used = await c.query('SELECT 1 FROM sales WHERE campaign_id = $1 AND customer_id = $2 AND voided_at IS NULL', [campaign.id, customer.id]);
        if (used.rows[0]) throw httpError(400, 'This customer already used this offer');
      }
    }

    const discount = reward ? round2(Math.min(settings.reward_value, subtotal))
      : campaign ? round2(Math.min(subtotal, campaign.discount_type === 'percent' ? subtotal * campaign.discount_value / 100 : campaign.discount_value))
      : 0;
    const total = round2(subtotal - discount);
    const earnsStamp = Boolean(customer) && total > 0 && lines.some((l) => l.service.earns_stamp);

    const { rows: saleRows } = await c.query(
      `INSERT INTO sales (customer_id, staff_id, subtotal, discount, total, payment_method, plate, reward_id, idempotency_key, stamp_earned, campaign_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [customer?.id || null, req.staff.id, subtotal, discount, total, total === 0 ? 'free' : payment_method,
       plate || null, reward?.id || null, idempotency_key || null, earnsStamp, campaign?.id || null]);
    const sale = saleRows[0];

    for (const l of lines) {
      await c.query('INSERT INTO sale_items (sale_id, service_id, name, price, qty, commission) VALUES ($1,$2,$3,$4,$5,$6)',
        [sale.id, l.service.id, l.service.name, l.service.price, l.qty, l.service.commission || 0]);
    }
    for (const id of workerIds) {
      await c.query('INSERT INTO sale_workers (sale_id, staff_id, share) VALUES ($1,$2,$3)', [sale.id, id, 1 / workerIds.length]);
    }
    if (reward) {
      await c.query(`UPDATE rewards SET status = 'redeemed', redeemed_at = now(), sale_id = $2 WHERE id = $1`, [reward.id, sale.id]);
    }
    if (checkin_id) await c.query(`UPDATE checkins SET status = 'served' WHERE id = $1`, [checkin_id]);
    else if (customer) await c.query(`UPDATE checkins SET status = 'served' WHERE customer_id = $1 AND status = 'waiting'`, [customer.id]);

    let loyalty = null;
    if (earnsStamp) loyalty = await addStamp(c, customer.id);
    return { sale, customer: loyalty?.customer || customer, loyalty, settings };
  });

  // Outside the transaction: a WhatsApp hiccup never blocks or rolls back a sale.
  if (result.loyalty && result.loyalty.customer.opted_in) {
    notifyAfterSale(result.loyalty).catch((e) => console.error(e));
  }
  res.json({
    sale: result.sale,
    customer: result.customer,
    newReward: result.loyalty?.reward || null,
    whatsappSent: Boolean(result.loyalty && result.loyalty.customer.opted_in),
  });
}));

app.get('/api/sales/today', requireStaff, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT s.id, s.total, s.payment_method, s.created_at, s.voided_at, s.plate, c.phone, c.name AS customer_name,
            (SELECT string_agg(name, ', ') FROM sale_items WHERE sale_id = s.id) AS items,
            (SELECT string_agg(coalesce(sv.name_ar, i.name), '، ') FROM sale_items i LEFT JOIN services sv ON sv.id = i.service_id WHERE i.sale_id = s.id) AS items_ar,
            (SELECT string_agg(w.name, ', ' ORDER BY w.name) FROM sale_workers sw JOIN staff w ON w.id = sw.staff_id WHERE sw.sale_id = s.id) AS workers
     FROM sales s LEFT JOIN customers c ON c.id = s.customer_id
     WHERE s.created_at >= date_trunc('day', now() AT TIME ZONE $1) AT TIME ZONE $1
     ${req.staff.role === 'owner' ? '' : 'AND s.staff_id = $2'}
     ORDER BY s.created_at DESC`,
    req.staff.role === 'owner' ? [TZ] : [TZ, req.staff.id]);
  res.json(rows);
}));

/* ---------------------------------------------------------------- owner */

const TZ = process.env.TZ_NAME || 'Asia/Riyadh';

function range(req) {
  // Dates arrive as YYYY-MM-DD in the business time zone; `to` is inclusive.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : today;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : today;
  return { from, to };
}
const inRange = (col = 'created_at') =>
  `${col} >= ($1::date)::timestamp AT TIME ZONE '${TZ}' AND ${col} < (($2::date) + 1)::timestamp AT TIME ZONE '${TZ}'`;

app.get('/api/owner/summary', requireOwner, wrap(async (req, res) => {
  const { from, to } = range(req);
  const p = [from, to];
  const [totals, daily, services, payments, staff, customers, rewards] = await Promise.all([
    q(`SELECT coalesce(sum(total),0) AS revenue, count(*)::int AS sales,
              coalesce(avg(total),0) AS avg_ticket, coalesce(sum(discount),0) AS discounts,
              count(customer_id)::int AS member_sales
       FROM sales WHERE voided_at IS NULL AND ${inRange()}`, p),
    q(`SELECT to_char(created_at AT TIME ZONE '${TZ}', 'YYYY-MM-DD') AS day,
              sum(total) AS revenue, count(*)::int AS sales
       FROM sales WHERE voided_at IS NULL AND ${inRange()} GROUP BY 1 ORDER BY 1`, p),
    q(`SELECT i.name, max(sv.name_ar) AS name_ar, sum(i.qty)::int AS qty, sum(i.price * i.qty) AS revenue
       FROM sale_items i JOIN sales s ON s.id = i.sale_id LEFT JOIN services sv ON sv.id = i.service_id
       WHERE s.voided_at IS NULL AND ${inRange('s.created_at')}
       GROUP BY 1 ORDER BY 2 DESC`, p),
    q(`SELECT payment_method, count(*)::int AS sales, sum(total) AS revenue
       FROM sales WHERE voided_at IS NULL AND ${inRange()} GROUP BY 1 ORDER BY 3 DESC`, p),
    q(`SELECT st.name, count(*)::int AS sales, sum(s.total) AS revenue
       FROM sales s JOIN staff st ON st.id = s.staff_id
       WHERE s.voided_at IS NULL AND ${inRange('s.created_at')}
       GROUP BY 1 ORDER BY 3 DESC`, p),
    q(`SELECT count(*)::int AS new_customers FROM customers WHERE ${inRange()}`, p),
    q(`SELECT count(*) FILTER (WHERE ${inRange()})::int AS issued,
              count(*) FILTER (WHERE status = 'redeemed' AND ${inRange('redeemed_at')})::int AS redeemed
       FROM rewards`, p),
  ]);
  const { rows: tot } = await q('SELECT count(*)::int AS members FROM customers');
  res.json({
    from, to,
    totals: { ...totals.rows[0], ...customers.rows[0], ...rewards.rows[0], members: tot[0].members },
    daily: daily.rows, services: services.rows, payments: payments.rows, staff: staff.rows,
  });
}));

// Worker performance and commission.
// Commission per car comes from each service's "commission" amount (× qty).
// commission_split = 'split': a car washed by 2 workers pays each half. 'full': each gets the whole amount.
// Revenue is always split equally between the workers on a car.
const COMMISSION_LINES = `
  WITH sale_comm AS (
    SELECT i.sale_id, sum(coalesce(i.commission, sv.commission, 0) * i.qty) AS commission
    FROM sale_items i LEFT JOIN services sv ON sv.id = i.service_id GROUP BY i.sale_id
  ),
  n AS (SELECT sale_id, count(*) AS workers FROM sale_workers GROUP BY sale_id)
  SELECT w.id AS worker_id, w.name AS worker, s.id AS sale_id, s.created_at, s.plate, s.total, s.customer_id,
         n.workers, sw.share,
         s.total * sw.share AS revenue,
         coalesce(c.commission, 0) * CASE WHEN $3 = 'full' THEN 1 ELSE sw.share END AS commission,
         (SELECT string_agg(name || CASE WHEN qty > 1 THEN ' x' || qty ELSE '' END, ' + ') FROM sale_items WHERE sale_id = s.id) AS items
  FROM sale_workers sw
  JOIN staff w ON w.id = sw.staff_id
  JOIN sales s ON s.id = sw.sale_id AND s.voided_at IS NULL AND ${inRange('s.created_at')}
  JOIN n ON n.sale_id = s.id
  LEFT JOIN sale_comm c ON c.sale_id = s.id`;

app.get('/api/owner/performance', requireOwner, wrap(async (req, res) => {
  const { from, to } = range(req);
  const settings = await getSettings();
  const { rows: lines } = await q(COMMISSION_LINES, [from, to, settings.commission_split]);
  const { rows: workers } = await q(`SELECT id, name, active FROM staff WHERE role = 'worker' ORDER BY name`);

  const byWorker = new Map(workers.map((w) => [w.id, {
    id: w.id, name: w.name, active: w.active, cars: 0, car_share: 0, revenue: 0, commission: 0, member_cars: 0, days: new Set(),
  }]));
  for (const l of lines) {
    const w = byWorker.get(l.worker_id);
    if (!w) continue;
    w.cars += 1;
    w.car_share += l.share;
    w.revenue += l.revenue;
    w.commission += l.commission;
    if (l.customer_id) w.member_cars += 1;
    w.days.add(new Date(l.created_at).toLocaleDateString('en-CA', { timeZone: TZ }));
  }
  const out = [...byWorker.values()]
    .map((w) => ({ ...w, days: w.days.size, cars_per_day: w.days.size ? w.cars / w.days.size : 0,
      revenue: round2(w.revenue), commission: round2(w.commission) }))
    .filter((w) => w.active || w.cars > 0)
    .sort((a, b) => b.revenue - a.revenue);

  const byHour = await q(
    `SELECT extract(hour FROM s.created_at AT TIME ZONE '${TZ}')::int AS hour, count(*)::int AS cars
     FROM sales s WHERE s.voided_at IS NULL AND ${inRange('s.created_at')} GROUP BY 1 ORDER BY 1`, [from, to]);
  res.json({ from, to, commission_split: settings.commission_split, workers: out, byHour: byHour.rows });
}));

// One row per worker per car, for the detailed commission CSV.
app.get('/api/owner/performance/lines', requireOwner, wrap(async (req, res) => {
  const { from, to } = range(req);
  const settings = await getSettings();
  const { rows } = await q(COMMISSION_LINES + ' ORDER BY w.name, s.created_at', [from, to, settings.commission_split]);
  res.json(rows.map((r) => ({ ...r, revenue: round2(r.revenue), commission: round2(r.commission),
    day: new Date(r.created_at).toLocaleDateString('en-CA', { timeZone: TZ }),
    time: new Date(r.created_at).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) })));
}));

app.get('/api/owner/sales', requireOwner, wrap(async (req, res) => {
  const { from, to } = range(req);
  const { rows } = await q(
    `SELECT s.*, c.phone, c.name AS customer_name, st.name AS staff_name,
            (SELECT string_agg(name || CASE WHEN qty > 1 THEN ' ×' || qty ELSE '' END, ', ') FROM sale_items WHERE sale_id = s.id) AS items,
            (SELECT string_agg(coalesce(sv.name_ar, i.name) || CASE WHEN i.qty > 1 THEN ' ×' || i.qty ELSE '' END, '، ') FROM sale_items i LEFT JOIN services sv ON sv.id = i.service_id WHERE i.sale_id = s.id) AS items_ar,
            (SELECT string_agg(w.name, ', ' ORDER BY w.name) FROM sale_workers sw JOIN staff w ON w.id = sw.staff_id WHERE sw.sale_id = s.id) AS workers
     FROM sales s LEFT JOIN customers c ON c.id = s.customer_id LEFT JOIN staff st ON st.id = s.staff_id
     WHERE ${inRange('s.created_at')}
     ORDER BY s.created_at DESC LIMIT 1000`, [from, to]);
  res.json(rows);
}));

app.post('/api/owner/sales/:id/void', requireOwner, wrap(async (req, res) => {
  await tx(async (c) => {
    const { rows } = await c.query('SELECT * FROM sales WHERE id = $1 FOR UPDATE', [req.params.id]);
    const sale = rows[0];
    if (!sale) throw httpError(404, 'Sale not found');
    if (sale.voided_at) throw httpError(400, 'Already voided');
    await c.query('UPDATE sales SET voided_at = now(), voided_by = $2 WHERE id = $1', [sale.id, req.staff.id]);
    // Give back the stamp it earned, and reopen a reward it used.
    if (sale.stamp_earned) await c.query('UPDATE customers SET stamps = GREATEST(stamps - 1, 0) WHERE id = $1', [sale.customer_id]);
    if (sale.reward_id) await c.query(`UPDATE rewards SET status = 'open', redeemed_at = NULL, sale_id = NULL WHERE id = $1`, [sale.reward_id]);
  });
  res.json({ ok: true });
}));

app.get('/api/owner/customers', requireOwner, wrap(async (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const seg = req.query.segment;
  let rows = await customerStats();
  if (search) rows = rows.filter((c) => c.phone.includes(search) || (c.name || '').toLowerCase().includes(search) || (c.plates || '').toLowerCase().includes(search));
  if (seg && seg !== 'all') rows = rows.filter((c) => c.segment === seg);
  rows.sort((x, y) => (y.last_visit ? new Date(y.last_visit) : 0) - (x.last_visit ? new Date(x.last_visit) : 0));
  const { rows: open } = await q(`SELECT customer_id, count(*)::int AS n FROM rewards WHERE status = 'open' GROUP BY customer_id`);
  const openMap = new Map(open.map((r) => [r.customer_id, r.n]));
  res.json(rows.slice(0, 1000).map((c) => ({ ...c, open_rewards: openMap.get(c.id) || 0 })));
}));

app.get('/api/owner/customers/:id/profile', requireOwner, wrap(async (req, res) => {
  const p = await customerProfile(req.params.id);
  if (!p) throw httpError(404, 'Customer not found');
  res.json(p);
}));

app.get('/api/owner/insights', requireOwner, wrap(async (req, res) => {
  res.json(await insights());
}));

app.put('/api/owner/customers/:id', requireOwner, wrap(async (req, res) => {
  const { name, stamps } = req.body;
  const { rows } = await q('UPDATE customers SET name = $2, stamps = $3 WHERE id = $1 RETURNING *',
    [req.params.id, name || null, Math.max(0, parseInt(stamps, 10) || 0)]);
  res.json(rows[0]);
}));

app.get('/api/owner/messages', requireOwner, wrap(async (req, res) => {
  const { rows } = await q(
    `SELECT m.*, c.name FROM messages m LEFT JOIN customers c ON c.id = m.customer_id ORDER BY m.created_at DESC LIMIT 300`);
  res.json(rows);
}));

// Services
app.post('/api/owner/services', requireOwner, wrap(async (req, res) => {
  const { name, name_ar, price, earns_stamp = true, sort = 0, commission = 0 } = req.body;
  const { rows } = await q('INSERT INTO services (name, name_ar, price, earns_stamp, sort, commission) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [name, name_ar || null, price, earns_stamp, sort, commission || 0]);
  res.json(rows[0]);
}));
app.put('/api/owner/services/:id', requireOwner, wrap(async (req, res) => {
  const { name, name_ar, price, earns_stamp, active, sort, commission } = req.body;
  const { rows } = await q(
    'UPDATE services SET name=$2, name_ar=$3, price=$4, earns_stamp=$5, active=$6, sort=$7, commission=$8 WHERE id=$1 RETURNING *',
    [req.params.id, name, name_ar || null, price, earns_stamp, active, sort || 0, commission || 0]);
  res.json(rows[0]);
}));

// Staff
app.get('/api/owner/staff', requireOwner, wrap(async (req, res) => {
  const { rows } = await q('SELECT id, name, role, active, created_at FROM staff ORDER BY role DESC, name');
  res.json(rows);
}));
app.post('/api/owner/staff', requireOwner, wrap(async (req, res) => {
  const { name, role, pin } = req.body;
  if (!['owner', 'cashier', 'worker'].includes(role)) throw httpError(400, 'Bad role');
  if (role !== 'worker' && !/^\d{4,8}$/.test(String(pin || ''))) throw httpError(400, 'PIN must be 4–8 digits');
  const { rows } = await q('INSERT INTO staff (name, role, pin_hash) VALUES ($1,$2,$3) RETURNING id, name, role, active',
    [name, role, role === 'worker' ? null : await bcrypt.hash(String(pin), 10)]);
  res.json(rows[0]);
}));
app.put('/api/owner/staff/:id', requireOwner, wrap(async (req, res) => {
  const { name, role, active, pin } = req.body;
  if (Number(req.params.id) === req.staff.id && (active === false || role !== 'owner')) {
    throw httpError(400, "You can't deactivate or demote yourself");
  }
  if (pin) {
    if (!/^\d{4,8}$/.test(String(pin))) throw httpError(400, 'PIN must be 4–8 digits');
    await q('UPDATE staff SET pin_hash = $2 WHERE id = $1', [req.params.id, await bcrypt.hash(String(pin), 10)]);
  }
  if (role !== 'worker' && !pin) {
    const cur = await q('SELECT pin_hash FROM staff WHERE id = $1', [req.params.id]);
    if (!cur.rows[0]?.pin_hash) throw httpError(400, 'Set a PIN so they can sign in');
  }
  const { rows } = await q('UPDATE staff SET name=$2, role=$3, active=$4 WHERE id=$1 RETURNING id, name, role, active',
    [req.params.id, name, role, active]);
  res.json(rows[0]);
}));

// Settings
app.get('/api/owner/settings', requireOwner, wrap(async (req, res) => {
  const from = (process.env.TWILIO_WHATSAPP_FROM || '').replace(/^whatsapp:/, '').replace('+', '');
  res.json({
    ...(await getSettings()),
    whatsapp_enabled: whatsappEnabled(),
    whatsapp_number: from || null,
    checkin_text: CHECKIN_TEXT,
    public_url: publicBase(),
  });
}));
app.put('/api/owner/settings', requireOwner, wrap(async (req, res) => {
  const allowed = ['business_name', 'stamps_required', 'reward_name', 'reward_value', 'vat_rate', 'prices_include_vat', 'commission_split', 'business_name_ar', 'reward_name_ar', 'campaign_cooldown_days', 'wa_rate_marketing', 'wa_rate_utility', 'wa_rate_service', 'wa_service_free', 'wa_twilio_fee', 'usd_to_sar'];
  for (const k of allowed) {
    if (req.body[k] !== undefined) {
      await q('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
        [k, String(req.body[k])]);
    }
  }
  res.json(await getSettings());
}));

/* ----------------------------------------------------- WhatsApp webhook */

app.post('/webhooks/whatsapp', wrap(async (req, res) => {
  if (!verifyTwilio(req)) return res.status(403).send('Bad signature');
  const phone = normalizePhone(req.body.From);
  const text = String(req.body.Body || '').trim();
  const lang = detectLang(text);
  const settings = await getSettings();

  // Any message opens the 24h window and (re)joins the customer; their language follows what they wrote.
  const { rows } = await q(
    `INSERT INTO customers (phone, name, opted_in, last_inbound_at, lang) VALUES ($1, $2, true, now(), COALESCE($3, 'ar'))
     ON CONFLICT (phone) DO UPDATE SET opted_in = true, last_inbound_at = now(),
       name = COALESCE(customers.name, EXCLUDED.name), lang = COALESCE($3, customers.lang)
     RETURNING *`, [phone, req.body.ProfileName || null, lang]);
  let customer = rows[0];
  await q('INSERT INTO messages (customer_id, direction, phone, body, status, category) VALUES ($1,$2,$3,$4,$5,$6)',
    [customer.id, 'in', phone, text, 'received', 'inbound']);

  const intent = intentOf(text);
  let msg;
  if (intent === 'stop') {
    customer = (await q('UPDATE customers SET opted_in = false WHERE id = $1 RETURNING *', [customer.id])).rows[0];
    msg = stopMessage({ customer, settings });
  } else if (intent === 'checkin') {
    const open = await q(
      `SELECT 1 FROM checkins WHERE customer_id = $1 AND status = 'waiting' AND created_at > now() - interval '2 hours'`, [customer.id]);
    if (!open.rows[0]) await q('INSERT INTO checkins (customer_id) VALUES ($1)', [customer.id]);
    msg = checkinMessage({ customer, settings, rewards: await openRewards(customer.id) });
  } else if (intent === 'balance') {
    msg = balanceMessage({ customer, settings, rewards: await openRewards(customer.id) });
  } else {
    msg = helpMessage({ customer }); // e.g. "thanks": no check-in, the owner sees it in the WhatsApp log
  }

  await sendWhatsApp({ customer, msg });
  res.type('text/xml').send('<Response></Response>');
}));

/* ---------------------------------------------------- WhatsApp images */

// Public (WhatsApp fetches these), but each URL is signed, so it can't be altered.
const imgCache = new Map();
app.get('/wa/img/:kind/:file', wrap(async (req, res) => {
  const { kind, file } = req.params;
  const p = decodeImagePath(kind, file);
  if (!p || !['stamp', 'offer'].includes(kind)) return res.status(404).end();
  let png = imgCache.get(kind + file);
  if (!png) {
    const svg = kind === 'stamp'
      ? stampCardSvg({ lang: p.lang, stamps: p.s, need: p.n, rewardName: p.r, name: p.nm, code: p.c, kind: p.k || 'stamp' })
      : offerCardSvg({ lang: p.lang, headline: p.h, details: p.d, code: p.c, until: p.u });
    png = renderPng(svg);
    if (imgCache.size > 300) imgCache.delete(imgCache.keys().next().value);
    imgCache.set(kind + file, png);
  }
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type('png').send(png);
}));

/* ---------------------------------------------------------- campaigns */

const AUDIENCE_SQL = `
  SELECT c.* FROM customers c
  WHERE c.opted_in
    AND ($4::int = 0 OR NOT EXISTS (
      SELECT 1 FROM campaign_recipients r WHERE r.customer_id = c.id AND r.status = 'sent'
        AND r.sent_at > now() - make_interval(days => $4::int)))
    AND CASE $1
      WHEN 'lapsed' THEN coalesce((SELECT max(s.created_at) FROM sales s WHERE s.customer_id = c.id AND s.voided_at IS NULL), c.created_at)
                         < now() - make_interval(days => $2::int)
      WHEN 'near_reward' THEN c.stamps >= $3::int - 2
      ELSE true END`;

async function audience(type, days, settings) {
  if (SEGMENTS.includes(type)) {
    // A customer group from Customer insights (vip, at_risk, lost, ...)
    const ids = await segmentIds(type);
    const { rows } = await q(`SELECT c.* FROM customers c WHERE c.id = ANY($1) AND c.opted_in
      AND ($2::int = 0 OR NOT EXISTS (SELECT 1 FROM campaign_recipients r WHERE r.customer_id = c.id AND r.status = 'sent'
        AND r.sent_at > now() - make_interval(days => $2::int)))`, [ids, settings.campaign_cooldown_days]);
    return rows;
  }
  const { rows } = await q(AUDIENCE_SQL, [type, days || 30, settings.stamps_required, settings.campaign_cooldown_days]);
  return rows;
}

const validCode = (c) => /^[A-Z0-9]{3,16}$/.test(c);

// Every automatic message, as a customer would receive it, for the owner to review.
app.get('/api/owner/whatsapp/preview', requireOwner, wrap(async (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'ar';
  const settings = await getSettings();
  const need = settings.stamps_required;
  const customer = { id: 0, phone: '+966500000000', name: lang === 'ar' ? 'فهد' : 'Fahad', lang, stamps: Math.min(3, need - 1) };
  const reward = { code: '482915' };
  const after = { ...customer, stamps: customer.stamps + 1 };
  const list = [
    { kind: 'checkin', title: 'Customer scans the QR code', incoming: CHECKIN_TEXT[lang], ...checkinMessage({ customer, settings, rewards: [] }) },
    { kind: 'stamp', title: 'After paying', ...(await import('./messages.js')).stampMessage({ customer: after, settings }) },
    { kind: 'reward', title: 'Card complete', ...(await import('./messages.js')).rewardMessage({ customer, settings, reward }) },
    { kind: 'balance', title: 'Customer asks for their balance', incoming: lang === 'ar' ? 'رصيد' : 'balance', ...balanceMessage({ customer, settings, rewards: [] }) },
    { kind: 'help', title: 'Any other message', incoming: lang === 'ar' ? 'شكراً' : 'thanks', ...helpMessage({ customer }) },
    { kind: 'stop', title: 'Customer opts out', incoming: lang === 'ar' ? 'إلغاء' : 'STOP', ...stopMessage({ customer, settings }) },
  ];
  res.json(list.map(({ kind, title, incoming, body, image }) => ({ kind, title, incoming, body, image: image?.path || null })));
}));

app.get('/api/owner/whatsapp/costs', requireOwner, wrap(async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : new Date().toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7);
  const settings = await getSettings();
  res.json(await monthCost(month, settings.wa_rates, TZ));
}));

app.get('/api/owner/campaigns', requireOwner, wrap(async (req, res) => {
  const { rows } = await q(`
    SELECT k.*,
      (SELECT count(*)::int FROM campaign_recipients r WHERE r.campaign_id = k.id) AS recipients,
      (SELECT count(*)::int FROM campaign_recipients r WHERE r.campaign_id = k.id AND r.status = 'sent') AS sent,
      (SELECT count(*)::int FROM campaign_recipients r WHERE r.campaign_id = k.id AND r.status = 'failed') AS failed,
      (SELECT count(*)::int FROM sales s WHERE s.campaign_id = k.id AND s.voided_at IS NULL) AS redeemed,
      (SELECT coalesce(sum(s.total), 0) FROM sales s WHERE s.campaign_id = k.id AND s.voided_at IS NULL) AS revenue,
      (SELECT count(*) FILTER (WHERE m.category = 'marketing')::int FROM messages m WHERE m.campaign_id = k.id AND m.status <> 'failed') AS n_marketing,
      (SELECT count(*) FILTER (WHERE m.category <> 'marketing')::int FROM messages m WHERE m.campaign_id = k.id AND m.status <> 'failed') AS n_service
    FROM campaigns k ORDER BY k.created_at DESC`);
  const { wa_rates: r } = await getSettings();
  res.json(rows.map((k) => {
    const usd = k.n_marketing * (r.marketing + r.twilio) + k.n_service * (r.service + r.twilio);
    return { ...k, cost_usd: usd, cost_sar: usd * r.usd_to_sar };
  }));
}));

app.get('/api/owner/campaigns/audience', requireOwner, wrap(async (req, res) => {
  const settings = await getSettings();
  const rows = await audience(req.query.type || 'all', parseInt(req.query.days, 10) || 30, settings);
  const { rows: t } = await q(`SELECT coalesce(avg(total), 0) AS avg_ticket FROM sales
    WHERE voided_at IS NULL AND total > 0 AND created_at > now() - interval '60 days'`);
  res.json({
    count: rows.length,
    cooldown_days: settings.campaign_cooldown_days,
    estimate: campaignEstimate(rows, settings.wa_rates),
    avg_ticket: t[0].avg_ticket,
  });
}));

// Live preview of the offer image while the owner types (owner only, not signed).
app.get('/api/owner/campaigns/preview.png', requireOwner, wrap(async (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'ar';
  const p = offerImageParams({
    headline_ar: req.query.headline_ar, headline_en: req.query.headline_en, details_ar: req.query.details_ar,
    details_en: req.query.details_en, code: String(req.query.code || '').toUpperCase(), valid_until: req.query.valid_until || null,
  }, lang);
  res.type('png').send(renderPng(offerCardSvg({ lang, headline: p.h, details: p.d, code: p.c, until: p.u })));
}));

function campaignBody(b) {
  const code = String(b.code || '').trim().toUpperCase();
  if (!b.name) throw httpError(400, 'Give the campaign a name');
  if (!b.headline_ar && !b.headline_en) throw httpError(400, 'Write the offer headline');
  if (!validCode(code)) throw httpError(400, 'Code must be 3–16 letters or numbers');
  if (!['percent', 'amount'].includes(b.discount_type)) throw httpError(400, 'Choose percent or amount');
  const v = Number(b.discount_value);
  if (!(v > 0) || (b.discount_type === 'percent' && v > 100)) throw httpError(400, 'Check the discount value');
  return [b.name, b.headline_ar || null, b.headline_en || null, b.details_ar || null, b.details_en || null, code, b.discount_type, v,
    b.valid_until || null, ['all', 'lapsed', 'near_reward', ...SEGMENTS].includes(b.audience) ? b.audience : 'all', parseInt(b.audience_days, 10) || 30];
}

app.post('/api/owner/campaigns', requireOwner, wrap(async (req, res) => {
  try {
    const { rows } = await q(`INSERT INTO campaigns (name, headline_ar, headline_en, details_ar, details_en, code, discount_type, discount_value, valid_until, audience, audience_days)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, campaignBody(req.body));
    res.json(rows[0]);
  } catch (e) {
    if (e.code === '23505') throw httpError(400, 'That code is already used by another campaign');
    throw e;
  }
}));

app.put('/api/owner/campaigns/:id', requireOwner, wrap(async (req, res) => {
  const cur = (await q('SELECT status FROM campaigns WHERE id = $1', [req.params.id])).rows[0];
  if (!cur) throw httpError(404, 'Campaign not found');
  const v = campaignBody(req.body);
  if (cur.status !== 'draft') {
    // After sending, only the end date can change (e.g. extend the offer).
    const { rows } = await q('UPDATE campaigns SET valid_until = $2 WHERE id = $1 RETURNING *', [req.params.id, v[8]]);
    return res.json(rows[0]);
  }
  try {
    const { rows } = await q(`UPDATE campaigns SET name=$2, headline_ar=$3, headline_en=$4, details_ar=$5, details_en=$6, code=$7,
      discount_type=$8, discount_value=$9, valid_until=$10, audience=$11, audience_days=$12 WHERE id=$1 RETURNING *`, [req.params.id, ...v]);
    res.json(rows[0]);
  } catch (e) {
    if (e.code === '23505') throw httpError(400, 'That code is already used by another campaign');
    throw e;
  }
}));

app.delete('/api/owner/campaigns/:id', requireOwner, wrap(async (req, res) => {
  const { rowCount } = await q(`DELETE FROM campaigns WHERE id = $1 AND status = 'draft'`, [req.params.id]);
  if (!rowCount) throw httpError(400, 'Only drafts can be deleted');
  res.json({ ok: true });
}));

app.post('/api/owner/campaigns/:id/send', requireOwner, wrap(async (req, res) => {
  const settings = await getSettings();
  const campaign = (await q(`UPDATE campaigns SET status = 'sending', sent_at = now() WHERE id = $1 AND status = 'draft' RETURNING *`, [req.params.id])).rows[0];
  if (!campaign) throw httpError(400, 'This campaign was already sent');
  const people = await audience(campaign.audience, campaign.audience_days, settings);
  for (const c of people) {
    await q('INSERT INTO campaign_recipients (campaign_id, customer_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [campaign.id, c.id]);
  }
  res.json({ ok: true, recipients: people.length });

  // Send in the background, gently (a few per second), so a big list doesn't trip rate limits.
  (async () => {
    for (const customer of people) {
      const status = await sendWhatsApp({ customer, msg: offerMessage({ customer, settings, campaign }), campaignId: campaign.id });
      const ok = status !== 'failed';
      await q(`UPDATE campaign_recipients SET status = $3, sent_at = now() WHERE campaign_id = $1 AND customer_id = $2`,
        [campaign.id, customer.id, ok ? 'sent' : 'failed']);
      await new Promise((r) => setTimeout(r, 250));
    }
    await q(`UPDATE campaigns SET status = 'sent' WHERE id = $1`, [campaign.id]);
  })().catch((e) => console.error('Campaign send failed', e));
}));

/* --------------------------------------------------------------- static */

const dist = path.join(here, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|webhooks).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong' });
});

function round2(n) {
  return Math.round(n * 100) / 100;
}

const port = process.env.PORT || 3000;
await migrate();
app.listen(port, () => console.log(`Car wash app on :${port}`));
