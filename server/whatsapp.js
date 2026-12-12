// Every outgoing WhatsApp message goes through sendWhatsApp().
// To move from Twilio to Meta's Cloud API later, only this file changes.
import twilio from 'twilio';
import { q } from './db.js';

const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM } = process.env;
const client = TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN ? twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN) : null;

export const whatsappEnabled = () => Boolean(client && TWILIO_WHATSAPP_FROM);

/**
 * body: plain text, used inside the 24h customer service window (and in the Twilio sandbox).
 * template: { sid, variables } — an approved Twilio Content template, needed when the
 *           customer hasn't messaged in the last 24h. Used only if a sid is configured.
 */
export async function sendWhatsApp({ phone, customerId = null, body, template }) {
  let status = 'simulated';
  let error = null;

  if (whatsappEnabled()) {
    try {
      const msg = { from: TWILIO_WHATSAPP_FROM, to: `whatsapp:${phone}` };
      if (template?.sid) {
        msg.contentSid = template.sid;
        msg.contentVariables = JSON.stringify(template.variables || {});
      } else {
        msg.body = body;
      }
      await client.messages.create(msg);
      status = 'sent';
    } catch (e) {
      status = 'failed';
      error = e.message;
      console.error('WhatsApp send failed:', e.message);
    }
  } else {
    console.log(`[whatsapp:simulated] -> ${phone}: ${body}`);
  }

  await q('INSERT INTO messages (customer_id, direction, phone, body, status, error) VALUES ($1,$2,$3,$4,$5,$6)', [
    customerId, 'out', phone, body, status, error,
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
