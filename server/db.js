import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const here = path.dirname(fileURLToPath(import.meta.url));

// Railway gives DATABASE_URL; its internal network doesn't need SSL.
const ssl = process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false;
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl });

// NUMERIC comes back as string by default; money values here are small, so parse to float.
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
// DATE columns stay as 'YYYY-MM-DD' strings (no time zone shifting).
pg.types.setTypeParser(1082, (v) => v);

export const q = (text, params) => pool.query(text, params);

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function migrate() {
  await q(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));

  // First boot: create the owner account and a starter menu.
  const { rows } = await q('SELECT count(*)::int AS n FROM staff');
  if (rows[0].n === 0) {
    const pin = process.env.OWNER_PIN || '1234';
    await q('INSERT INTO staff (name, role, pin_hash) VALUES ($1, $2, $3)', [
      process.env.OWNER_NAME || 'Owner', 'owner', await bcrypt.hash(pin, 10),
    ]);
    console.log(`Created owner account (PIN from OWNER_PIN${process.env.OWNER_PIN ? '' : ', default 1234 — change it'})`);
  }
  const s = await q('SELECT count(*)::int AS n FROM services');
  if (s.rows[0].n === 0) {
    await q(`INSERT INTO services (name, name_ar, price, sort, duration_min) VALUES
      ('Exterior wash', 'غسيل خارجي', 30, 1, 15),
      ('Full wash', 'غسيل كامل', 50, 2, 30),
      ('Interior cleaning', 'تنظيف داخلي', 40, 3, 25),
      ('Wax & polish', 'تلميع وشمع', 80, 4, 45)`);
  }
}

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

export async function getSettings(client = pool) {
  const { rows } = await client.query('SELECT key, value FROM settings');
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    business_name: s.business_name,
    stamps_required: parseInt(s.stamps_required, 10) || 6,
    reward_name: s.reward_name,
    reward_value: parseFloat(s.reward_value) || 0,
    vat_rate: parseFloat(s.vat_rate) || 0,
    prices_include_vat: s.prices_include_vat === 'true',
    commission_split: s.commission_split === 'full' ? 'full' : 'split',
    business_name_ar: s.business_name_ar || 'جلو إيريا',
    reward_name_ar: s.reward_name_ar || '',
    campaign_cooldown_days: parseInt(s.campaign_cooldown_days, 10) || 0,
    wa_rates: {
      marketing: num(s.wa_rate_marketing, 0.0576),
      utility: num(s.wa_rate_utility, 0.0107),
      service: num(s.wa_rate_service, 0.0107),
      service_free: num(s.wa_service_free, 1000),
      twilio: num(s.wa_twilio_fee, 0.005),
      usd_to_sar: num(s.usd_to_sar, 3.75),
    },
  };
}
