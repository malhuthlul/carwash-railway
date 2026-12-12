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
  const { items = [], phone: rawPhone, name, plate, payment_method, reward_code, idempotency_key, checkin_id, consent, workers = [] } = req.body;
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

    const discount = reward ? round2(Math.min(settings.reward_value, subtotal)) : 0;
    const total = round2(subtotal - discount);
    const earnsStamp = Boolean(customer) && total > 0 && lines.some((l) => l.service.earns_stamp);

    const { rows: saleRows } = await c.query(
      `INSERT INTO sales (customer_id, staff_id, subtotal, discount, total, payment_method, plate, reward_id, idempotency_key, stamp_earned)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [customer?.id || null, req.staff.id, subtotal, discount, total, total === 0 ? 'free' : payment_method,
       plate || null, reward?.id || null, idempotency_key || null, earnsStamp]);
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
  const search = `%${(req.query.search || '').trim()}%`;
  const { rows } = await q(
    `SELECT c.*, count(s.id)::int AS visits, coalesce(sum(s.total),0) AS spent, max(s.created_at) AS last_visit,
            (SELECT count(*)::int FROM rewards r WHERE r.customer_id = c.id AND r.status = 'open') AS open_rewards
     FROM customers c LEFT JOIN sales s ON s.customer_id = c.id AND s.voided_at IS NULL
     WHERE c.phone ILIKE $1 OR coalesce(c.name,'') ILIKE $1
     GROUP BY c.id ORDER BY last_visit DESC NULLS LAST LIMIT 500`, [search]);
  res.json(rows);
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
    checkin_text: process.env.CHECKIN_TEXT || 'Check in',
  });
}));
app.put('/api/owner/settings', requireOwner, wrap(async (req, res) => {
  const allowed = ['business_name', 'stamps_required', 'reward_name', 'reward_value', 'vat_rate', 'prices_include_vat', 'commission_split'];
  for (const k of allowed) {
    if (req.body[k] !== undefined) {
      await q('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
        [k, String(req.body[k])]);
    }
  }
  res.json(await getSettings());
}));

/* ----------------------------------------------------- WhatsApp webhook */

const BALANCE_WORDS = ['balance', 'points', 'stamps', 'رصيد', 'نقاط', 'أختام', 'اختام'];
const STOP_WORDS = ['stop', 'unsubscribe', 'إلغاء', 'الغاء', 'توقف'];

app.post('/webhooks/whatsapp', wrap(async (req, res) => {
  if (!verifyTwilio(req)) return res.status(403).send('Bad signature');
  const phone = normalizePhone(req.body.From);
  const text = String(req.body.Body || '').trim();
  const lower = text.toLowerCase();
  const settings = await getSettings();

  const { rows } = await q(
    `INSERT INTO customers (phone, name, opted_in, last_inbound_at) VALUES ($1, $2, true, now())
     ON CONFLICT (phone) DO UPDATE SET opted_in = true, last_inbound_at = now(),
       name = COALESCE(customers.name, EXCLUDED.name)
     RETURNING *`, [phone, req.body.ProfileName || null]);
  const customer = rows[0];
  await q('INSERT INTO messages (customer_id, direction, phone, body, status) VALUES ($1,$2,$3,$4,$5)',
    [customer.id, 'in', phone, text, 'received']);

  const need = settings.stamps_required;
  let reply;
  if (STOP_WORDS.some((w) => lower === w)) {
    await q('UPDATE customers SET opted_in = false WHERE id = $1', [customer.id]);
    reply = `You won't get any more messages from ${settings.business_name}. Send any message to join again.\nتم إيقاف الرسائل.`;
  } else if (BALANCE_WORDS.some((w) => lower.includes(w))) {
    const rewards = await openRewards(customer.id);
    reply = `Stamps: ${customer.stamps}/${need} 🚗` +
      (rewards.length ? `\nReady to use: ${rewards.map((r) => '*' + r.code + '*').join(', ')} (${settings.reward_name})` : `\n${need - customer.stamps} more to your ${settings.reward_name}.`) +
      `\n\nالأختام: ${customer.stamps}/${need}`;
  } else {
    // Anything else counts as a check-in. Ignore repeats within 2 hours.
    const open = await q(
      `SELECT 1 FROM checkins WHERE customer_id = $1 AND status = 'waiting' AND created_at > now() - interval '2 hours'`, [customer.id]);
    if (!open.rows[0]) await q('INSERT INTO checkins (customer_id) VALUES ($1)', [customer.id]);
    const rewards = await openRewards(customer.id);
    reply = `Welcome to ${settings.business_name}! ✅ You're checked in.\nStamps: ${customer.stamps}/${need}` +
      (rewards.length ? `\nYou have a reward ready: *${rewards[0].code}*` : '') +
      `\nReply "balance" anytime.\n\nأهلاً بك! تم تسجيل وصولك. الأختام: ${customer.stamps}/${need}`;
  }

  await sendWhatsApp({ phone, customerId: customer.id, body: reply });
  res.type('text/xml').send('<Response></Response>');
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
