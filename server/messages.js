// All WhatsApp copy lives here, in Arabic and English.
// Each customer gets messages in the language they last wrote to us in (Arabic by default).
import { imagePath, imageUrl } from './card.js';

export const CHECKIN_TEXT = { ar: 'تسجيل وصول', en: 'Check in' };

const AR_DIGITS = /[؀-ۿ]/;
const LATIN = /[a-z]/i;

/** Language of an incoming message, or null if it can't tell (emoji, numbers). */
export function detectLang(text) {
  if (AR_DIGITS.test(text)) return 'ar';
  if (LATIN.test(text)) return 'en';
  return null;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ْ]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
const has = (text, words) => words.some((w) => text === w || text.includes(w));

/** What the customer wants: 'stop' | 'checkin' | 'balance' | 'help' */
export function intentOf(raw) {
  const t = norm(raw);
  if (['stop', 'stop offers', 'unsubscribe', 'الغاء', 'إلغاء', 'الغاء الاشتراك', 'إلغاء الاشتراك', 'توقف', 'ايقاف', 'إيقاف'].includes(t)) return 'stop';
  if (has(t, ['check in', 'checkin', 'تسجيل', 'وصلت', 'وصول'])) return 'checkin';
  if (has(t, ['balance', 'points', 'stamps', 'my card', 'رصيد', 'نقاط', 'اختام', 'أختام', 'بطاقتي'])) return 'balance';
  return 'help';
}

const firstName = (n) => (n ? String(n).trim().split(/\s+/)[0].slice(0, 20) : '');
const dots = (stamps, need) => '🟠'.repeat(Math.min(stamps, need)) + '⚪'.repeat(Math.max(need - stamps, 0)) + '🎁';

function remainingAr(n) {
  if (n === 1) return 'غسلة واحدة';
  if (n === 2) return 'غسلتين';
  if (n <= 10) return `${n} غسلات`;
  return `${n} غسلة`;
}

const T = {
  ar: {
    hi: (name) => (name ? `أهلاً ${name} 👋` : 'أهلاً بك 👋'),
    checkedIn: (biz) => `تم تسجيل وصولك في ${biz}`,
    card: (s, n) => `بطاقتك: ${dots(s, n)}`,
    left: (n, reward) => `باقي ${remainingAr(n)} وتحصل على ${reward}`,
    rewardReady: (code) => `مكافأتك جاهزة 🎁 اعرض الرمز *${code}* عند الكاشير`,
    thanks: (biz) => `شكراً لاختيارك ${biz} ✨`,
    full: '🎉 اكتملت بطاقتك!',
    onUs: (reward) => `${reward} علينا في زيارتك القادمة`,
    code: (code) => `رمزك: *${code}*`,
    showIt: 'اعرض هذه الرسالة عند الكاشير',
    help: 'لتسجيل الوصول امسح رمز QR عند الكاشير ✨\nأرسل "رصيد" لمعرفة أختامك',
    stop: (biz) => `تم، لن تصلك رسائل من ${biz}. أرسل أي رسالة للعودة.`,
    offerIntro: (name, biz) => (name ? `${name}، عرض خاص من ${biz} ✨` : `عرض خاص من ${biz} ✨`),
    offerCode: (code) => `استخدم الرمز *${code}* عند الكاشير`,
    until: (d) => `ساري حتى ${d}`,
    optOut: 'لإيقاف العروض أرسل: إلغاء',
  },
  en: {
    hi: (name) => (name ? `Hi ${name} 👋` : 'Hi there 👋'),
    checkedIn: (biz) => `You're checked in at ${biz}`,
    card: (s, n) => `Your card: ${dots(s, n)}`,
    left: (n, reward) => `${n} more ${n === 1 ? 'wash' : 'washes'} to your ${reward}`,
    rewardReady: (code) => `Your reward is ready 🎁 Show code *${code}* at the counter`,
    thanks: (biz) => `Thanks for washing with ${biz} ✨`,
    full: '🎉 Your card is full!',
    onUs: (reward) => `Your ${reward} is on us next visit`,
    code: (code) => `Code: *${code}*`,
    showIt: 'Show this message at the counter',
    help: 'To check in, scan the QR code at the counter ✨\nSend "balance" to see your stamps',
    stop: (biz) => `Done, you won't get messages from ${biz}. Send any message to start again.`,
    offerIntro: (name, biz) => (name ? `${name}, a special offer from ${biz} ✨` : `A special offer from ${biz} ✨`),
    offerCode: (code) => `Use code *${code}* at the counter`,
    until: (d) => `Valid until ${d}`,
    optOut: 'To stop offers, reply STOP',
  },
};

export const langOf = (customer) => (customer?.lang === 'en' ? 'en' : 'ar');
const lowerFirst = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
const rewardFor = (settings, lang) => (lang === 'en' ? lowerFirst(settings.reward_name) : settings.reward_name_ar || settings.reward_name);
const bizFor = (settings, lang) => (lang === 'ar' ? settings.business_name_ar || 'جلو إيريا' : settings.business_name);

function cardImage(kind, params) {
  return { path: imagePath(kind, params), url: imageUrl(kind, params) };
}

/** Messages built here return { body, image, template } where template feeds Twilio Content templates. */
export function checkinMessage({ customer, settings, rewards }) {
  const lang = langOf(customer); const t = T[lang]; const need = settings.stamps_required;
  const name = firstName(customer.name); const reward = rewardFor(settings, lang);
  const lines = [t.hi(name), t.checkedIn(bizFor(settings, lang)), '', t.card(customer.stamps, need)];
  if (rewards.length) lines.push(t.rewardReady(rewards[0].code));
  else lines.push(t.left(need - customer.stamps, reward));
  return { lang, body: lines.join('\n'), image: cardImage('stamp', { lang, s: customer.stamps, n: need, r: reward, nm: name }) };
}

export function balanceMessage({ customer, settings, rewards }) {
  const lang = langOf(customer); const t = T[lang]; const need = settings.stamps_required;
  const reward = rewardFor(settings, lang); const name = firstName(customer.name);
  const lines = [t.card(customer.stamps, need)];
  lines.push(rewards.length ? t.rewardReady(rewards[0].code) : t.left(need - customer.stamps, reward));
  return { lang, body: lines.join('\n'), image: cardImage('stamp', { lang, s: customer.stamps, n: need, r: reward, nm: name }) };
}

export function stampMessage({ customer, settings }) {
  const lang = langOf(customer); const t = T[lang]; const need = settings.stamps_required;
  const reward = rewardFor(settings, lang); const name = firstName(customer.name); const left = need - customer.stamps;
  const image = cardImage('stamp', { lang, s: customer.stamps, n: need, r: reward, nm: name });
  return {
    lang,
    body: [t.thanks(bizFor(settings, lang)), t.card(customer.stamps, need), t.left(left, reward)].join('\n'),
    image,
    // Template variables: {{1}} name, {{2}} stamps, {{3}} stamps needed, {{4}} washes left, {{5}} image file
    template: { key: 'STAMP', variables: { 1: name || (lang === 'ar' ? 'عميلنا' : 'there'), 2: String(customer.stamps), 3: String(need), 4: String(left), 5: image.path.split('/').pop() } },
  };
}

export function rewardMessage({ customer, settings, reward: r }) {
  const lang = langOf(customer); const t = T[lang]; const need = settings.stamps_required;
  const reward = rewardFor(settings, lang); const name = firstName(customer.name);
  const image = cardImage('stamp', { lang, s: need, n: need, r: reward, c: r.code, k: 'reward' });
  return {
    lang,
    body: [t.full, t.onUs(reward), t.code(r.code), t.showIt].join('\n'),
    image,
    // {{1}} name, {{2}} reward name, {{3}} code, {{4}} image file
    template: { key: 'REWARD', variables: { 1: name || (lang === 'ar' ? 'عميلنا' : 'there'), 2: reward, 3: r.code, 4: image.path.split('/').pop() } },
  };
}

export function helpMessage({ customer }) { return { lang: langOf(customer), body: T[langOf(customer)].help }; }
export function stopMessage({ customer, settings }) { const lang = langOf(customer); return { lang, body: T[lang].stop(bizFor(settings, lang)) }; }

export function formatUntil(date, lang) {
  if (!date) return '';
  const d = new Date(`${String(date).slice(0, 10)}T12:00:00Z`);
  return d.toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

export function offerImageParams(campaign, lang) {
  return {
    lang,
    h: lang === 'ar' ? campaign.headline_ar || campaign.headline_en : campaign.headline_en || campaign.headline_ar,
    d: lang === 'ar' ? campaign.details_ar || campaign.details_en : campaign.details_en || campaign.details_ar,
    c: campaign.code,
    u: formatUntil(campaign.valid_until, lang),
  };
}

export function offerMessage({ customer, settings, campaign }) {
  const lang = langOf(customer); const t = T[lang]; const name = firstName(customer.name);
  const p = offerImageParams(campaign, lang);
  const image = cardImage('offer', p);
  const lines = [t.offerIntro(name, bizFor(settings, lang)), '', `*${p.h}*`];
  if (p.d) lines.push(p.d);
  lines.push('', t.offerCode(campaign.code));
  if (p.u) lines.push(t.until(p.u));
  lines.push('', t.optOut);
  return {
    lang,
    body: lines.join('\n'),
    image,
    // {{1}} name, {{2}} headline, {{3}} code, {{4}} valid until, {{5}} image file
    template: { key: 'OFFER', variables: { 1: name || (lang === 'ar' ? 'عميلنا' : 'there'), 2: p.h, 3: campaign.code, 4: p.u || '-', 5: image.path.split('/').pop() } },
  };
}
