// Branded images sent on WhatsApp: the stamp card and the offer card.
// Drawn as SVG and rendered to PNG with resvg, using the bundled brand fonts,
// so text (including Arabic) looks the same on any server.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.join(here, 'assets', 'fonts');
const FONT_FILES = fs.readdirSync(FONT_DIR).filter((f) => f.endsWith('.ttf')).map((f) => path.join(FONT_DIR, f));
const LOGO = JSON.parse(fs.readFileSync(path.join(here, 'assets', 'logo-paths.json'), 'utf8'));
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

const W = 1200;
const H = 720;
const C = { ink: '#171614', ink2: '#24211E', ash: '#E4E1E2', brand: '#DC5F26', deep: '#6E3619', muted: '#8A8480' };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const font = (lang) => (lang === 'ar' ? 'Alexandria' : 'Archivo');

function logo(x, y, height, parts = ['GLOW', 'AREA']) {
  // viewBox of the wordmark: 90 322 1780 178
  const scale = height / 178;
  const fills = { GLOW: C.ash, AREA: C.brand, AR_MAIN: C.ash, AR_ACCENT: C.brand };
  const shapes = parts.flatMap((p) => LOGO[p].map(([tag, d]) =>
    tag === 'path' ? `<path d="${d}" fill="${fills[p]}"/>` : `<polygon points="${d}" fill="${fills[p]}"/>`));
  return `<g transform="translate(${x} ${y}) scale(${scale}) translate(-90 -322)">${shapes.join('')}</g>`;
}

function backdrop(lang) {
  // The car-mat glow: orange light bleeding in from the far edge
  const gx = lang === 'ar' ? 0 : W;
  return `
    <defs>
      <radialGradient id="glow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#E25919"/>
        <stop offset="0.45" stop-color="#B74518" stop-opacity="0.85"/>
        <stop offset="0.75" stop-color="${C.deep}" stop-opacity="0.45"/>
        <stop offset="1" stop-color="${C.ink}" stop-opacity="0"/>
      </radialGradient>
      <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="40"/></filter>
    </defs>
    <rect width="${W}" height="${H}" fill="${C.ink}"/>
    <ellipse cx="${gx}" cy="${H * 0.62}" rx="560" ry="520" fill="url(#glow)" filter="url(#soft)"/>`;
}

const GIFT = 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z';
const CHECK = 'M5 12.5l4.5 4.5L19 7.5';

function stampRow({ stamps, need, lang, y }) {
  const slots = need + 1; // last one is the reward
  const gap = Math.max(10, Math.min(24, 200 / slots));
  const size = Math.min(110, (W - 160 - gap * (slots - 1)) / slots);
  const total = slots * size + (slots - 1) * gap;
  let x0 = (W - total) / 2;
  const order = Array.from({ length: slots }, (_, i) => i);
  if (lang === 'ar') order.reverse(); // Arabic reads right to left
  return order.map((i, pos) => {
    const cx = x0 + pos * (size + gap) + size / 2;
    const cy = y + size / 2;
    const r = size / 2;
    if (i === need) {
      const full = stamps >= need;
      return `<g>
        <rect x="${cx - r}" y="${cy - r}" width="${size}" height="${size}" rx="${size * 0.28}" fill="${full ? C.brand : 'none'}" stroke="${C.brand}" stroke-width="4" ${full ? '' : 'stroke-dasharray="10 8"'}/>
        <g transform="translate(${cx - size * 0.24} ${cy - size * 0.24}) scale(${(size * 0.48) / 24})" fill="none" stroke="${full ? '#fff' : C.brand}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${GIFT}"/></g>
      </g>`;
    }
    if (i < stamps) {
      return `<g>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.brand}"/>
        <circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="2"/>
        <g transform="translate(${cx - size * 0.22} ${cy - size * 0.22}) scale(${(size * 0.44) / 24})" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${CHECK}"/></g>
      </g>`;
    }
    return `<g>
      <circle cx="${cx}" cy="${cy}" r="${r - 2}" fill="${C.ink2}" fill-opacity="0.6" stroke="${C.ash}" stroke-opacity="0.35" stroke-width="3"/>
      <text x="${cx}" y="${cy + size * 0.13}" text-anchor="middle" font-family="Archivo" font-weight="600" font-size="${size * 0.34}" fill="${C.ash}" fill-opacity="0.45">${i + 1}</text>
    </g>`;
  }).join('');
}

function textLine({ x, y, text, size, weight = 600, color = C.ash, lang, anchor }) {
  const a = anchor || (lang === 'ar' ? 'end' : 'start');
  return `<text x="${x}" y="${y}" text-anchor="${a}" font-family="${font(lang)}" font-weight="${weight}" font-size="${size}" fill="${color}" ${lang === 'ar' ? 'direction="rtl"' : ''}>${esc(text)}</text>`;
}

const COPY = {
  en: {
    title: 'Your Glow card',
    left: (n, reward) => (n === 1 ? `1 more wash to your ${reward}` : `${n} more washes to your ${reward}`),
    full: 'Your card is full',
    codeLabel: 'Your code',
    show: 'Show this at the counter',
    offer: 'Offer',
    until: (d) => `Valid until ${d}`,
    code: 'Code',
  },
  ar: {
    title: 'بطاقة جلو',
    left: (n, reward) => `باقي ${n === 1 ? 'غسلة واحدة' : n === 2 ? 'غسلتين' : n <= 10 ? `${n} غسلات` : `${n} غسلة`} وتحصل على ${reward}`,
    full: 'اكتملت بطاقتك',
    codeLabel: 'رمزك',
    show: 'اعرضه عند الكاشير',
    offer: 'عرض',
    until: (d) => `ساري حتى ${d}`,
    code: 'الرمز',
  },
};

/** Stamp card. kind: 'stamp' | 'reward' */
export function stampCardSvg({ lang = 'ar', stamps, need, rewardName, code, name, kind = 'stamp' }) {
  const t = COPY[lang] || COPY.ar;
  const L = lang === 'ar';
  const sx = L ? W - 80 : 80; // text start x
  const reward = kind === 'reward';
  const shown = reward ? need : stamps;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${backdrop(lang)}
    ${logo(L ? W - 80 - 1780 * (40 / 178) : 80, 70, 40)}
    ${name ? textLine({ x: L ? 80 : W - 80, y: 102, text: name, size: 30, weight: 500, color: C.ash, lang, anchor: L ? 'start' : 'end' }) : ''}
    ${textLine({ x: sx, y: 220, text: reward ? t.full : t.title, size: 62, weight: 700, color: '#fff', lang })}
    ${stampRow({ stamps: shown, need, lang, y: reward ? 270 : 300 })}
    ${reward ? `
      <rect x="${(W - 560) / 2}" y="440" width="560" height="170" rx="28" fill="#fff"/>
      ${textLine({ x: W / 2, y: 490, text: t.codeLabel, size: 28, weight: 500, color: C.muted, lang, anchor: 'middle' })}
      <text x="${W / 2}" y="580" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="84" letter-spacing="14" fill="${C.ink}">${esc(code)}</text>
      ${textLine({ x: W / 2, y: 668, text: `${rewardName} · ${t.show}`, size: 28, weight: 500, color: C.ash, lang, anchor: 'middle' })}
    ` : `
      <text x="${sx}" y="560" text-anchor="${L ? 'end' : 'start'}" font-family="Archivo" font-weight="800" font-size="96" fill="#fff">${shown}/${need}</text>
      ${textLine({ x: sx, y: 630, text: t.left(Math.max(need - shown, 0), rewardName), size: 34, weight: 500, color: C.ash, lang })}
    `}
  </svg>`;
}

/** Offer card for campaigns. */
export function offerCardSvg({ lang = 'ar', headline, details, code, until }) {
  const t = COPY[lang] || COPY.ar;
  const L = lang === 'ar';
  const sx = L ? W - 80 : 80;
  const wrap = (s, max) => {
    const words = String(s || '').split(/\s+/); const lines = []; let cur = '';
    for (const w of words) { if ((cur + ' ' + w).trim().length > max) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; }
    if (cur.trim()) lines.push(cur.trim());
    return lines.slice(0, 3);
  };
  const head = wrap(headline, L ? 22 : 20);
  const det = wrap(details, L ? 48 : 44).slice(0, 2);
  const headSize = head.length > 2 ? 64 : 84;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${backdrop(lang)}
    ${logo(L ? W - 80 - 1780 * (40 / 178) : 80, 70, 40)}
    <rect x="${L ? W - 80 - 130 : 80}" y="160" width="130" height="48" rx="24" fill="${C.brand}"/>
    ${textLine({ x: L ? W - 80 - 65 : 145, y: 194, text: t.offer, size: 26, weight: 700, color: '#fff', lang, anchor: 'middle' })}
    ${head.map((line, i) => textLine({ x: sx, y: 300 + i * (headSize + 10), text: line, size: headSize, weight: 700, color: '#fff', lang })).join('')}
    ${det.map((line, i) => textLine({ x: sx, y: 300 + head.length * (headSize + 10) + 30 + i * 44, text: line, size: 32, weight: 500, color: C.ash, lang })).join('')}
    ${code ? `
      <rect x="${L ? 80 : W - 80 - 420}" y="${H - 190}" width="420" height="120" rx="24" fill="#fff"/>
      ${textLine({ x: L ? 80 + 210 : W - 80 - 210, y: H - 145, text: t.code, size: 24, weight: 500, color: C.muted, lang, anchor: 'middle' })}
      <text x="${L ? 80 + 210 : W - 80 - 210}" y="${H - 92}" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="50" letter-spacing="6" fill="${C.ink}">${esc(code)}</text>` : ''}
    ${until ? textLine({ x: sx, y: H - 90, text: t.until(until), size: 28, weight: 500, color: C.ash, lang }) : ''}
  </svg>`;
}

export function renderPng(svg) {
  const r = new Resvg(svg, {
    font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Archivo' },
    fitTo: { mode: 'width', value: W },
  });
  return r.render().asPng();
}

// Signed, self-describing image URLs: the server can redraw any card from the URL alone,
// and nobody can forge one with a different code.
const sign = (data) => crypto.createHmac('sha256', SECRET).update(data).digest('base64url').slice(0, 22);

export function publicBase() {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return null;
}

export function imagePath(kind, params) {
  const d = Buffer.from(JSON.stringify(params)).toString('base64url');
  return `/wa/img/${kind}/${d}.${sign(kind + d)}.png`;
}

export function imageUrl(kind, params) {
  const base = publicBase();
  return base ? base + imagePath(kind, params) : null;
}

export function decodeImagePath(kind, file) {
  const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{22})\.png$/.exec(file);
  if (!m || sign(kind + m[1]) !== m[2]) return null;
  try { return JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')); } catch { return null; }
}
