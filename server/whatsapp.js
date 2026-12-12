// Every outgoing WhatsApp message goes through sendWhatsApp().
// To move from Twilio to Meta's Cloud API later, only this file changes.
import twilio from 'twilio';
import { q } from './db.js';

const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM } = process.env;
const client = TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN ? twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN) : null;

export const whatsappEnabled = () => Boolean(client && TWILIO_WHATSAPP_FROM);

const WINDOW_MS = 24 * 3600 * 1000;
export const inServiceWindow = (customer) =>
  Boolean(customer?.last_inbound_at && Date.now() - new Date(customer.last_inbound_at).getTime() < WINDOW_MS);

/** Twilio Content template SID for a message kind and language, e.g. TWILIO_TEMPLATE_STAMP_AR. */
export function templateSid(key, lang) {
  return process.env[`TWILIO_TEMPLATE_${key}_${lang.toUpperCase()}`] || process.env[`TWILIO_TEMPLATE_${key}`] || null;
}

/**
 * Send one WhatsApp message.
 * msg: { body, image: { path, url }, template: { key, variables }, lang } from messages.js
 * Inside the 24h customer service window we send free text + image.
 * Outside it, WhatsApp only allows approved templates, so we use the template if one is configured.
 */
export async function sendWhatsApp({ customer, phone, msg, campaignId = null }) {
  const to = phone || customer.phone;
  let status = 'simulated';
  let error = null;
  const outside = !inServiceWindow(customer);
  const sid = msg.template && outside ? templateSid(msg.template.key, msg.lang || 'ar') : null;
  // How WhatsApp will bill it: free text inside the window is a "service" message;
  // outside the window only a template can go out (offer = marketing, the rest = utility).
  const category = outside && msg.template ? (msg.template.key === 'OFFER' ? 'marketing' : 'utility') : 'service';

  if (whatsappEnabled()) {
    try {
      const m = { from: TWILIO_WHATSAPP_FROM, to: `whatsapp:${to}` };
      if (sid) {
        m.contentSid = sid;
        m.contentVariables = JSON.stringify(msg.template.variables);
      } else {
        m.body = msg.body;
        if (msg.image?.url) m.mediaUrl = [msg.image.url];
      }
      await client.messages.create(m);
      status = sid ? 'sent (template)' : 'sent';
    } catch (e) {
      status = 'failed';
      error = e.message;
      console.error('WhatsApp send failed:', e.message);
    }
  } else {
    console.log(`[whatsapp:simulated] -> ${to}: ${msg.body.replace(/\n/g, ' | ')}`);
  }

  await q('INSERT INTO messages (customer_id, direction, phone, body, status, error, media_path, campaign_id, category) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
    customer?.id || null, 'out', to, msg.body, status, error, msg.image?.path || null, campaignId, category,
  ]);
  return status;
}

// Validates that a webhook really came from Twilio.
export function verifyTwilio(req) {
  if (!TWILIO_AUTH_TOKEN) return true; // local/dev mode
  if (process.env.TWILIO_SKIP_SIGNATURE === 'true') return true;
  const signature = req.get('X-Twilio-Signature');
  const base = process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  return twilio.validateRequest(TWILIO_AUTH_TOKEN, signature, base + req.originalUrl, req.body);
}

// Normalise Saudi numbers to E.164: 05XXXXXXXX / 5XXXXXXXX / 9665XXXXXXXX -> +9665XXXXXXXX
export function normalizePhone(raw) {
  if (!raw) return null;
  let p = String(raw).replace(/^whatsapp:/, '').replace(/[^\d+]/g, '');
  if (p.startsWith('+')) return p;
  if (p.startsWith('00')) return '+' + p.slice(2);
  if (p.startsWith('966')) return '+' + p;
  if (p.startsWith('05') && p.length === 10) return '+966' + p.slice(1);
  if (p.startsWith('5') && p.length === 9) return '+966' + p;
  return '+' + p;
}
