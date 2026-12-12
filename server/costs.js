// WhatsApp cost estimates. Rates are USD per delivered message (editable in the app).
//   marketing: offer templates           utility: stamp/reward templates outside the 24h window
//   service:   free text inside the window (first `service_free` per month are free)
//   twilio:    Twilio's own fee, charged on every message in and out
import { q } from './db.js';
import { inServiceWindow } from './whatsapp.js';

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** Cost of sending a campaign to these customers. Those who messaged in the last 24h get free text (service). */
export function campaignEstimate(customers, r) {
  const inWindow = customers.filter(inServiceWindow).length;
  const marketing = customers.length - inWindow;
  const mkSar = round(marketing * (r.marketing + r.twilio) * r.usd_to_sar);
  const inSar = round(inWindow * (r.service + r.twilio) * r.usd_to_sar);
  const usd = marketing * (r.marketing + r.twilio) + inWindow * (r.service + r.twilio);
  return {
    marketing, in_window: inWindow, marketing_sar: mkSar, in_window_sar: inSar,
    usd: round(usd, 4), sar: round(mkSar + inSar),
    per_message_sar: round((r.marketing + r.twilio) * r.usd_to_sar, 3),
  };
}

/** What a month has cost so far, by category, plus a straight-line projection to month end. */
export async function monthCost(month, r, tz) {
  const { rows } = await q(
    `SELECT coalesce(category, CASE WHEN direction = 'in' THEN 'inbound' ELSE 'service' END) AS category, count(*)::int AS n
     FROM messages
     WHERE status IS DISTINCT FROM 'failed'
       AND created_at >= ($1 || '-01')::date::timestamp AT TIME ZONE '${tz}'
       AND created_at < (($1 || '-01')::date + interval '1 month')::timestamp AT TIME ZONE '${tz}'
     GROUP BY 1`, [month]);
  const n = { inbound: 0, service: 0, utility: 0, marketing: 0, ...Object.fromEntries(rows.map((x) => [x.category, x.n])) };
  const paidService = Math.max(0, n.service - r.service_free);
  const meta = {
    marketing: n.marketing * r.marketing,
    utility: n.utility * r.utility,
    service: paidService * r.service,
  };
  const twilio = (n.inbound + n.service + n.utility + n.marketing) * r.twilio;
  const usd = meta.marketing + meta.utility + meta.service + twilio;

  // Projection: scale by days elapsed in the month (Riyadh time)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: tz });
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const elapsed = today.slice(0, 7) === month ? Number(today.slice(8, 10)) : today > month ? daysInMonth : 0;
  const projected = elapsed ? (usd / elapsed) * daysInMonth : 0;

  const sar = (v) => round(v * r.usd_to_sar);
  return {
    month, rates: r, counts: n, free_service_left: Math.max(0, r.service_free - n.service),
    lines: [
      { key: 'marketing', count: n.marketing, sar: sar(meta.marketing) },
      { key: 'utility', count: n.utility, sar: sar(meta.utility) },
      { key: 'service', count: n.service, paid: paidService, sar: sar(meta.service) },
      { key: 'twilio', count: n.inbound + n.service + n.utility + n.marketing, sar: sar(twilio) },
    ],
    total_sar: sar(usd), total_usd: round(usd, 4),
    projected_sar: sar(projected), days_elapsed: elapsed, days_in_month: daysInMonth,
  };
}
