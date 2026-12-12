import { translate, getLang } from './i18n.jsx';

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(translate(data.error || 'Something went wrong'));
    err.status = res.status;
    throw err;
  }
  return data;
}

export const sar = (n) => {
  const v = Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return getLang() === 'ar' ? `${v} ر.س` : `${v} SAR`;
};
