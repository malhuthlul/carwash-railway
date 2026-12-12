import crypto from 'node:crypto';
import { getSettings, q } from './db.js';
import { sendWhatsApp } from './whatsapp.js';

const T = (name) => (process.env[name] ? process.env[name] : null);

function newCode() {
  // 6 digits, easy to read out at the counter
  return String(crypto.randomInt(100000, 1000000));
}

export async function findOrCreateCustomer(client, phone, name = null) {
  const { rows } = await client.query(
    `INSERT INTO customers (phone, name) VALUES ($1, $2)
     ON CONFLICT (phone) DO UPDATE SET name = COALESCE(customers.name, EXCLUDED.name)
     RETURNING *`,
    [phone, name]
  );
  return rows[0];
}

/** Called inside the sale transaction. Adds a stamp and issues a reward when the card is full. */
export async function addStamp(client, customerId) {
  const settings = await getSettings(client);
  const { rows } = await client.query('UPDATE customers SET stamps = stamps + 1 WHERE id = $1 RETURNING *', [customerId]);
  let customer = rows[0];
  let reward = null;
  if (customer.stamps >= settings.stamps_required) {
    for (let i = 0; i < 5 && !reward; i++) {
      const r = await client.query(
        `INSERT INTO rewards (customer_id, code) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING RETURNING *`,
        [customerId, newCode()]
      );
      reward = r.rows[0] || null;
    }
    const u = await client.query('UPDATE customers SET stamps = stamps - $2 WHERE id = $1 RETURNING *', [
      customerId, settings.stamps_required,
    ]);
    customer = u.rows[0];
  }
  return { customer, reward, settings };
}

/** Sent after the sale commits, so a WhatsApp outage never blocks the till. */
export async function notifyAfterSale({ customer, reward, settings }) {
  const need = settings.stamps_required;
  if (reward) {
    await sendWhatsApp({
      phone: customer.phone,
      customerId: customer.id,
      body: `🎉 Thanks for visiting ${settings.business_name}! You've earned: ${settings.reward_name}.\nYour code: *${reward.code}*\nShow it at the counter next visit.\n\nمبروك! حصلت على ${settings.reward_name}. رمزك: ${reward.code}`,
      template: T('TWILIO_TEMPLATE_REWARD') && { sid: T('TWILIO_TEMPLATE_REWARD'), variables: { 1: settings.reward_name, 2: reward.code } },
    });
  } else {
    await sendWhatsApp({
      phone: customer.phone,
      customerId: customer.id,
      body: `Thanks for visiting ${settings.business_name}! 🚗 Stamps: ${customer.stamps}/${need}. ${need - customer.stamps} more to your ${settings.reward_name}.\n\nشكراً لزيارتك! الأختام: ${customer.stamps}/${need}`,
      template: T('TWILIO_TEMPLATE_STAMP') && { sid: T('TWILIO_TEMPLATE_STAMP'), variables: { 1: String(customer.stamps), 2: String(need) } },
    });
  }
}

export async function openRewards(customerId) {
  const { rows } = await q(`SELECT * FROM rewards WHERE customer_id = $1 AND status = 'open' ORDER BY created_at`, [customerId]);
  return rows;
}
