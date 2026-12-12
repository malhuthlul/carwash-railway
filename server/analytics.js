// Customer analytics: per-customer stats, segments, cohorts and campaign conversion.
// Everything is computed from sales (non-voided), customers, campaigns and rewards. Fine for a few
// thousand customers; add materialised views if Glow Area grows to many branches.
import { q } from './db.js';

const DAY = 86400000;

/**
 * Segment rules (in this order):
 *   no_visit  joined on WhatsApp, never washed
 *   lost      90+ days since last visit
 *   at_risk   overdue: more than max(30 days, 1.5 × their usual gap) since last visit
 *   new       first visit in the last 30 days
 *   vip       4+ visits in the last 90 days
 *   regular   everyone else who's active
 */
export function segmentOf(c) {
  if (!c.visits) return 'no_visit';
  if (c.days_since >= 90) return 'lost';
  const due = Math.max(30, c.avg_gap ? c.avg_gap * 1.5 : 30);
  if (c.days_since > due) return 'at_risk';
  if (c.days_since_first <= 30) return 'new';
  if (c.visits_90 >= 4) return 'vip';
  return 'regular';
}

export const SEGMENTS = ['vip', 'regular', 'new', 'at_risk', 'lost', 'no_visit'];

/** One row per customer with everything the insights screens need. */
export async function customerStats(filterIds = null) {
  const { rows } = await q(`
    WITH s AS (
      SELECT customer_id, created_at, total, campaign_id, reward_id, id
      FROM sales WHERE voided_at IS NULL AND customer_id IS NOT NULL
    ),
    agg AS (
      SELECT customer_id, count(*)::int AS visits, sum(total) AS spent, min(created_at) AS first_visit, max(created_at) AS last_visit,
             count(*) FILTER (WHERE created_at > now() - interval '90 days')::int AS visits_90,
             count(*) FILTER (WHERE campaign_id IS NOT NULL)::int AS offers_used,
             count(*) FILTER (WHERE reward_id IS NOT NULL)::int AS rewards_used
      FROM s GROUP BY customer_id
    ),
    fav AS (
      SELECT DISTINCT ON (s.customer_id) s.customer_id, i.name AS fav_service, sv.name_ar AS fav_service_ar
      FROM s JOIN sale_items i ON i.sale_id = s.id LEFT JOIN services sv ON sv.id = i.service_id
      GROUP BY s.customer_id, i.name, sv.name_ar ORDER BY s.customer_id, sum(i.qty) DESC
    ),
    plates AS (
      SELECT customer_id, string_agg(DISTINCT plate, ', ') AS plates FROM sales
      WHERE customer_id IS NOT NULL AND plate IS NOT NULL AND voided_at IS NULL GROUP BY customer_id
    ),
    offers AS (
      SELECT customer_id, count(*) FILTER (WHERE status = 'sent')::int AS offers_received FROM campaign_recipients GROUP BY customer_id
    )
    SELECT c.id, c.name, c.phone, c.lang, c.opted_in, c.stamps, c.created_at,
           coalesce(a.visits, 0) AS visits, coalesce(a.spent, 0) AS spent, a.first_visit, a.last_visit,
           coalesce(a.visits_90, 0) AS visits_90, coalesce(a.offers_used, 0) AS offers_used, coalesce(a.rewards_used, 0) AS rewards_used,
           f.fav_service, f.fav_service_ar, p.plates, coalesce(o.offers_received, 0) AS offers_received
    FROM customers c
    LEFT JOIN agg a ON a.customer_id = c.id
    LEFT JOIN fav f ON f.customer_id = c.id
    LEFT JOIN plates p ON p.customer_id = c.id
    LEFT JOIN offers o ON o.customer_id = c.id
    ${filterIds ? 'WHERE c.id = ANY($1)' : ''}`, filterIds ? [filterIds] : []);

  const now = Date.now();
  return rows.map((c) => {
    const last = c.last_visit ? new Date(c.last_visit).getTime() : null;
    const first = c.first_visit ? new Date(c.first_visit).getTime() : null;
    const avgGap = c.visits > 1 ? (last - first) / DAY / (c.visits - 1) : null;
    const out = {
      ...c,
      avg_ticket: c.visits ? c.spent / c.visits : 0,
      days_since: last ? Math.floor((now - last) / DAY) : null,
      days_since_first: first ? Math.floor((now - first) / DAY) : null,
      avg_gap: avgGap ? Math.round(avgGap * 10) / 10 : null,
      next_due: last && avgGap ? new Date(last + avgGap * DAY).toISOString() : null,
    };
    out.segment = segmentOf(out);
    return out;
  });
}

/** Business-wide customer metrics. */
export async function insights() {
  const people = await customerStats();
  const visited = people.filter((c) => c.visits > 0);
  const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

  const segments = SEGMENTS.map((key) => {
    const list = people.filter((c) => c.segment === key);
    return { key, count: list.length, revenue: sum(list, (c) => c.spent), opted_in: list.filter((c) => c.opted_in).length };
  });

  const repeaters = visited.filter((c) => c.visits >= 2);
  const gaps = visited.map((c) => c.avg_gap).filter(Boolean).sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;

  // New customers per week (by first visit), last 12 weeks
  const weekStart = (d) => { const x = new Date(d); x.setUTCHours(0, 0, 0, 0); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 1) % 7)); return x; }; // weeks start Saturday
  const thisWeek = weekStart(new Date());
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = new Date(thisWeek.getTime() - (11 - i) * 7 * DAY);
    return { week: start.toISOString().slice(0, 10), new: 0 };
  });
  for (const c of visited) {
    const w = weekStart(c.first_visit).toISOString().slice(0, 10);
    const row = weeks.find((x) => x.week === w);
    if (row) row.new += 1;
  }

  // Retention by month of first visit: share who came back in each following month
  const { rows: sales } = await q(`SELECT customer_id, created_at FROM sales
    WHERE voided_at IS NULL AND customer_id IS NOT NULL AND created_at > now() - interval '10 months'`);
  const monthIdx = (d) => { const x = new Date(d); return x.getUTCFullYear() * 12 + x.getUTCMonth(); };
  const firstMonth = new Map(visited.map((c) => [c.id, monthIdx(c.first_visit)]));
  const nowIdx = monthIdx(new Date());
  const cohorts = [];
  for (let m = nowIdx - 5; m <= nowIdx; m++) {
    const members = visited.filter((c) => firstMonth.get(c.id) === m).map((c) => c.id);
    const set = new Set(members);
    const back = [1, 2, 3].map((k) => {
      if (m + k > nowIdx) return null;
      const returned = new Set(sales.filter((s) => set.has(s.customer_id) && monthIdx(s.created_at) === m + k).map((s) => s.customer_id));
      return members.length ? returned.size / members.length : null;
    });
    cohorts.push({ month: `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`, customers: members.length, back });
  }

  // New customers who came back within 30 days of their first visit
  const firstSecond = await q(`
    SELECT customer_id, min(created_at) AS first, (array_agg(created_at ORDER BY created_at))[2] AS second
    FROM sales WHERE voided_at IS NULL AND customer_id IS NOT NULL GROUP BY customer_id
    HAVING min(created_at) < now() - interval '30 days'`);
  const eligible = firstSecond.rows.length;
  const within30 = firstSecond.rows.filter((r) => r.second && new Date(r.second) - new Date(r.first) <= 30 * DAY).length;

  const { rows: rw } = await q(`SELECT count(*)::int AS issued, count(*) FILTER (WHERE status = 'redeemed')::int AS redeemed FROM rewards`);

  return {
    totals: {
      customers: people.length,
      visited: visited.length,
      active_90: visited.filter((c) => c.days_since < 90).length,
      on_whatsapp: people.filter((c) => c.opted_in).length,
      repeat_rate: visited.length ? repeaters.length / visited.length : 0,
      return_30: eligible ? within30 / eligible : null,
      avg_visits: visited.length ? sum(visited, (c) => c.visits) / visited.length : 0,
      avg_value: visited.length ? sum(visited, (c) => c.spent) / visited.length : 0,
      median_gap: median,
      due_this_week: visited.filter((c) => c.next_due && new Date(c.next_due) - Date.now() < 7 * DAY && new Date(c.next_due) - Date.now() > -7 * DAY && c.segment !== 'lost').length,
      rewards_issued: rw[0].issued,
      rewards_redeemed: rw[0].redeemed,
    },
    segments,
    weeks,
    cohorts,
    campaigns: await campaignConversion(),
  };
}

/**
 * Ad conversion per sent campaign:
 *   used     sales that used the offer code
 *   visited  recipients who came back at all between sending and the offer's end (or 14 days), code or not
 */
export async function campaignConversion() {
  const { rows } = await q(`
    WITH k AS (
      SELECT id, name, code, sent_at, coalesce(valid_until + 1, (sent_at + interval '14 days')::date) AS until_date
      FROM campaigns WHERE status <> 'draft'
    )
    SELECT k.id, k.name, k.code, k.sent_at,
      (SELECT count(*)::int FROM campaign_recipients r WHERE r.campaign_id = k.id AND r.status = 'sent') AS sent,
      (SELECT count(*)::int FROM sales s WHERE s.campaign_id = k.id AND s.voided_at IS NULL) AS used,
      (SELECT coalesce(sum(s.total), 0) FROM sales s WHERE s.campaign_id = k.id AND s.voided_at IS NULL) AS revenue,
      (SELECT count(DISTINCT r.customer_id)::int FROM campaign_recipients r JOIN sales s ON s.customer_id = r.customer_id
        WHERE r.campaign_id = k.id AND r.status = 'sent' AND s.voided_at IS NULL
          AND s.created_at >= k.sent_at AND s.created_at < k.until_date) AS visited,
      (SELECT coalesce(sum(s.total), 0) FROM campaign_recipients r JOIN sales s ON s.customer_id = r.customer_id
        WHERE r.campaign_id = k.id AND r.status = 'sent' AND s.voided_at IS NULL
          AND s.created_at >= k.sent_at AND s.created_at < k.until_date) AS visited_revenue
    FROM k ORDER BY k.sent_at DESC`);
  return rows.map((r) => ({ ...r, conversion: r.sent ? r.used / r.sent : 0, visit_rate: r.sent ? r.visited / r.sent : 0 }));
}

/** Everything about one customer. */
export async function customerProfile(id) {
  const [c] = await customerStats([Number(id)]);
  if (!c) return null;
  const { rows: history } = await q(`
    SELECT s.id, s.created_at, s.total, s.discount, s.payment_method, s.plate, s.voided_at,
      (SELECT string_agg(i.name || CASE WHEN i.qty > 1 THEN ' ×' || i.qty ELSE '' END, ', ') FROM sale_items i WHERE i.sale_id = s.id) AS items,
      (SELECT string_agg(coalesce(sv.name_ar, i.name), '، ') FROM sale_items i LEFT JOIN services sv ON sv.id = i.service_id WHERE i.sale_id = s.id) AS items_ar,
      (SELECT string_agg(w.name, ', ') FROM sale_workers sw JOIN staff w ON w.id = sw.staff_id WHERE sw.sale_id = s.id) AS workers,
      k.code AS offer_code, (s.reward_id IS NOT NULL) AS used_reward
    FROM sales s LEFT JOIN campaigns k ON k.id = s.campaign_id
    WHERE s.customer_id = $1 ORDER BY s.created_at DESC LIMIT 100`, [id]);
  const { rows: offers } = await q(`
    SELECT k.name, k.code, r.sent_at, r.status,
      EXISTS (SELECT 1 FROM sales s WHERE s.customer_id = r.customer_id AND s.campaign_id = k.id AND s.voided_at IS NULL) AS used
    FROM campaign_recipients r JOIN campaigns k ON k.id = r.campaign_id
    WHERE r.customer_id = $1 ORDER BY r.sent_at DESC NULLS LAST`, [id]);
  const { rows: rewards } = await q(`SELECT code, status, created_at, redeemed_at FROM rewards WHERE customer_id = $1 ORDER BY created_at DESC`, [id]);
  return { customer: c, history, offers, rewards };
}

/** Customer ids in a segment, for campaign audiences. */
export async function segmentIds(segment) {
  const people = await customerStats();
  return people.filter((c) => c.segment === segment).map((c) => c.id);
}
