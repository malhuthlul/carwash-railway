import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { Megaphone, Plus, Send, Trash2, Users, Clock, Gift, TriangleAlert, Loader2, CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

// Ready-made offers for a slow day; the owner can change everything.
const PRESETS = [
  {
    key: 'slow', label: 'Slow day', name: 'Slow day offer', code: 'SLOW', discount_type: 'percent', discount_value: 20, days: 1, audience: 'all',
    headline_ar: 'خصم 20% على أي غسيل اليوم', headline_en: '20% off any wash today', details_ar: 'العرض لليوم فقط', details_en: 'Today only',
  },
  {
    key: 'back', label: 'We miss you', name: 'Win back', code: 'BACK', discount_type: 'amount', discount_value: 15, days: 7, audience: 'lapsed', audience_days: 30,
    headline_ar: 'اشتقنا لك! 15 ريال خصم', headline_en: 'We miss you! 15 SAR off', details_ar: 'على غسلتك القادمة هذا الأسبوع', details_en: 'On your next wash this week',
  },
  {
    key: 'weekend', label: 'Weekend', name: 'Weekend offer', code: 'WKND', discount_type: 'percent', discount_value: 15, days: 3, audience: 'all',
    headline_ar: 'خصم 15% نهاية الأسبوع', headline_en: '15% off this weekend', details_ar: 'الخميس إلى السبت', details_en: 'Thursday to Saturday',
  },
];

const EMPTY = { name: '', headline_ar: '', headline_en: '', details_ar: '', details_en: '', code: '', discount_type: 'percent', discount_value: 20, valid_until: dayjs().format('YYYY-MM-DD'), audience: 'all', audience_days: 30 };

export default function Campaigns() {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  const [editing, setEditing] = useState(null);
  const [params, setParams] = useSearchParams();

  const load = () => api('/api/owner/campaigns').then(setRows);
  useEffect(() => { load(); }, []);
  // Arriving from Customer insights: "Offer" on a customer group opens a campaign for that group.
  useEffect(() => {
    const audience = params.get('audience');
    if (!audience) return;
    const preset = PRESETS.find((p) => p.key === params.get('preset'));
    start(preset, audience);
    setParams({}, { replace: true });
  }, []); // eslint-disable-line
  // While a campaign is going out, refresh its counters.
  useEffect(() => {
    if (!rows?.some((r) => r.status === 'sending')) return;
    const id = setInterval(load, 2000);
    return () => clearInterval(id);
  }, [rows]);

  const start = (preset, audience) => {
    if (!preset) return setEditing({ ...EMPTY, ...(audience ? { audience } : {}) });
    const { key, label, days, ...rest } = preset;
    if (audience) rest.audience = audience;
    // Code gets today's date so the same preset can be reused another day, e.g. SLOW1412
    setEditing({ ...EMPTY, ...rest, code: rest.code + dayjs().locale('en').format('DDMM'), valid_until: dayjs().add(days - 1, 'day').format('YYYY-MM-DD') });
  };

  return (
    <div className="space-y-6">
      {/* Start here: one tap fills a sensible offer */}
      <Card className="glow grain overflow-hidden border-ink bg-ink text-white" style={{ '--glow-inset': '-60% -10% auto auto', '--glow-size': '55%' }}>
        <CardContent className="flex flex-wrap items-center gap-5 py-6">
          <div className="grid size-12 place-items-center rounded-2xl bg-brand shadow-[0_8px_24px_-6px_rgb(220_95_38/0.8)]"><Megaphone className="size-6" /></div>
          <div className="min-w-56 flex-1">
            <h2 className="display text-xl font-bold">{t('Quiet today? Send an offer')}</h2>
            <p className="text-sm text-white/65">{t('Pick a starting point, adjust it, and send it on WhatsApp with its own image and code.')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button key={p.key} variant="outline" className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white" onClick={() => start(p)}>{t(p.label)}</Button>
            ))}
            <Button onClick={() => start(null)}><Plus />{t('New campaign')}</Button>
          </div>
        </CardContent>
      </Card>

      {rows && rows.length === 0 && <p className="py-10 text-center text-muted-foreground">{t('No campaigns yet. Start with one of the offers above.')}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {rows?.map((c) => {
          const expired = c.valid_until && dayjs(c.valid_until).isBefore(dayjs(), 'day');
          const rate = c.sent ? Math.round((c.redeemed / c.sent) * 100) : 0;
          return (
            <Card key={c.id} className="overflow-hidden">
              <CardContent className="space-y-4 py-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-semibold">{c.name}</h3>
                      <StatusBadge c={c} expired={expired} />
                    </div>
                    <p className="mt-1 truncate text-sm text-muted-foreground">{c.headline_ar || c.headline_en}</p>
                  </div>
                  <div className="text-end">
                    <div className="display rounded-lg bg-ink px-2.5 py-1 font-mono text-sm font-bold tracking-wider text-white">{c.code}</div>
                    <div className="mt-1 text-xs font-medium text-brand-ink">
                      {c.discount_type === 'percent' ? `${c.discount_value}%` : sar(c.discount_value)} {t('off')}
                    </div>
                  </div>
                </div>

                {c.status === 'draft' ? (
                  <div className="flex items-center justify-between rounded-xl bg-muted/70 p-3 text-sm shadow-well">
                    <span className="text-muted-foreground">{t('Not sent yet')}</span>
                    <Button size="sm" variant="outline" onClick={() => setEditing({ ...c })}>{t('Open')}</Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 divide-x divide-border rounded-xl border bg-muted/30 rtl:divide-x-reverse">
                    <Stat label={t('Sent')} value={c.sent} sub={c.failed ? `${c.failed} ${t('failed')}` : null} />
                    <Stat label={t('Used')} value={c.redeemed} sub={c.sent ? `${rate}%` : null} subTone="muted" />
                    <Stat label={t('Revenue')} value={sar(c.revenue)} />
                    <Stat label={t('Cost')} value={sar(c.cost_sar)} sub={c.cost_sar > 0 && c.revenue > 0 ? t('{x}× return', { x: (c.revenue / c.cost_sar).toFixed(1) }) : null} subTone="good" />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Users className="size-3.5" />{audienceLabel(c, t)}</span>
                  {c.valid_until && <span className="flex items-center gap-1"><CalendarClock className="size-3.5" />{t('Valid until {d}', { d: dayjs(c.valid_until).format('D MMM') })}</span>}
                  {c.sent_at && <span className="flex items-center gap-1"><Clock className="size-3.5" />{dayjs(c.sent_at).format('D MMM, h:mm A')}</span>}
                  {c.status !== 'draft' && <button className="ms-auto text-primary hover:underline" onClick={() => setEditing({ ...c })}>{t('Change end date')}</button>}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <CampaignEditor value={editing} onClose={() => setEditing(null)} onChanged={() => { setEditing(null); load(); }} />
    </div>
  );
}

function StatusBadge({ c, expired }) {
  const { t } = useI18n();
  if (c.status === 'draft') return <Badge variant="secondary">{t('Draft')}</Badge>;
  if (c.status === 'sending') return <Badge variant="warning"><Loader2 className="animate-spin" />{t('Sending')}</Badge>;
  if (expired) return <Badge variant="secondary">{t('Ended')}</Badge>;
  return <Badge variant="success">{t('Live')}</Badge>;
}

function Stat({ label, value, sub, subTone = 'bad' }) {
  return (
    <div className="px-3 py-2.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="num display font-bold">{value}</div>
      {sub && <div className={cn('text-[11px]', subTone === 'bad' ? 'text-destructive' : subTone === 'good' ? 'text-success' : 'text-muted-foreground')}>{sub}</div>}
    </div>
  );
}

const GROUP_LABEL = { vip: 'VIP', regular: 'Regular', new: 'New', at_risk: 'At risk', lost: 'Lost', no_visit: 'Not visited yet' };

function audienceLabel(c, t) {
  if (c.audience === 'lapsed') return t("Not seen in {n} days", { n: c.audience_days });
  if (c.audience === 'near_reward') return t('Close to a reward');
  if (GROUP_LABEL[c.audience]) return t('Group: {g}', { g: t(GROUP_LABEL[c.audience]) });
  return t('All WhatsApp members');
}

function useDebounced(value, ms) {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}

function CampaignEditor({ value, onClose, onChanged }) {
  const { t, dir } = useI18n();
  const [c, setC] = useState(value);
  const [previewLang, setPreviewLang] = useState('ar');
  const [count, setCount] = useState(null);
  const [cooldown, setCooldown] = useState(7);
  const [estimate, setEstimate] = useState(null);
  const [avgTicket, setAvgTicket] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setC(value); setConfirm(false); }, [value]);

  const locked = c && c.status && c.status !== 'draft';
  const set = (k) => (v) => setC((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));

  useEffect(() => {
    if (!c || locked) return;
    api(`/api/owner/campaigns/audience?type=${c.audience}&days=${c.audience_days || 30}`).then((r) => { setCount(r.count); setCooldown(r.cooldown_days); setEstimate(r.estimate); setAvgTicket(r.avg_ticket); });
  }, [c?.audience, c?.audience_days, locked]); // eslint-disable-line

  const previewKey = useDebounced(c ? JSON.stringify([c.headline_ar, c.headline_en, c.details_ar, c.details_en, c.code, c.valid_until, previewLang]) : '', 350);
  const previewSrc = useMemo(() => {
    if (!c) return null;
    const p = new URLSearchParams({ lang: previewLang, headline_ar: c.headline_ar || '', headline_en: c.headline_en || '', details_ar: c.details_ar || '',
      details_en: c.details_en || '', code: (c.code || '').toUpperCase(), valid_until: c.valid_until || '' });
    return `/api/owner/campaigns/preview.png?${p}`;
  }, [previewKey]); // eslint-disable-line

  const save = async () => {
    setBusy(true);
    try {
      const body = { ...c, code: (c.code || '').toUpperCase() };
      const saved = c.id ? await api(`/api/owner/campaigns/${c.id}`, { method: 'PUT', body }) : await api('/api/owner/campaigns', { method: 'POST', body });
      toast.success(t('Saved'));
      setC((x) => ({ ...x, ...saved }));
      return saved;
    } catch (e) { toast.error(e.message); return null; } finally { setBusy(false); }
  };

  const send = async () => {
    const saved = await save();
    if (!saved) return;
    setBusy(true);
    try {
      const r = await api(`/api/owner/campaigns/${saved.id}/send`, { method: 'POST' });
      toast.success(t('Sending to {n} customers', { n: r.recipients }));
      onChanged();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); setConfirm(false); }
  };

  const remove = async () => {
    try { await api(`/api/owner/campaigns/${c.id}`, { method: 'DELETE' }); onChanged(); } catch (e) { toast.error(e.message); }
  };

  const headline = previewLang === 'ar' ? c?.headline_ar || c?.headline_en : c?.headline_en || c?.headline_ar;
  const details = previewLang === 'ar' ? c?.details_ar || c?.details_en : c?.details_en || c?.details_ar;

  return (
    <Sheet open={Boolean(value)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-5xl" dir={dir}>
        <SheetHeader>
          <SheetTitle>{c?.id ? c.name || t('Campaign') : t('New campaign')}</SheetTitle>
          <SheetDescription>{locked ? t('This campaign was sent. You can still change its end date.') : t('Customers get it on WhatsApp with the image and code below.')}</SheetDescription>
        </SheetHeader>
        {c && (
          <div className="grid gap-8 p-5 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="space-y-5">
              <F label={t('Campaign name')} hint={t('Only you see this.')}><Input value={c.name} onChange={set('name')} disabled={locked} placeholder={t('Slow day offer')} /></F>
              <div className="grid gap-4 sm:grid-cols-2">
                <F label={t('Offer (Arabic)')}><Input dir="rtl" value={c.headline_ar || ''} onChange={set('headline_ar')} disabled={locked} /></F>
                <F label={t('Offer (English)')}><Input dir="ltr" value={c.headline_en || ''} onChange={set('headline_en')} disabled={locked} /></F>
                <F label={t('Details (Arabic)')}><Input dir="rtl" value={c.details_ar || ''} onChange={set('details_ar')} disabled={locked} /></F>
                <F label={t('Details (English)')}><Input dir="ltr" value={c.details_en || ''} onChange={set('details_en')} disabled={locked} /></F>
              </div>

              <div className="grid gap-4 rounded-2xl border bg-muted/40 p-4 sm:grid-cols-3">
                <F label={t('Discount')}>
                  <div className="flex gap-2">
                    <Input type="number" min={1} className="w-24" value={c.discount_value} onChange={set('discount_value')} disabled={locked} />
                    <Segmented value={c.discount_type} onChange={locked ? () => {} : set('discount_type')} options={[{ label: '%', value: 'percent' }, { label: t('SAR'), value: 'amount' }]} />
                  </div>
                </F>
                <F label={t('Code at the till')}>
                  <Input dir="ltr" className="font-mono uppercase tracking-wider" maxLength={16} value={c.code} onChange={(e) => set('code')(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} disabled={locked} placeholder="GLOW20" />
                </F>
                <F label={t('Valid until')}>
                  <Input type="date" dir="ltr" value={c.valid_until || ''} min={dayjs().format('YYYY-MM-DD')} onChange={set('valid_until')} />
                </F>
              </div>

              <F label={t('Send to')}>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={c.audience} onValueChange={set('audience')} disabled={locked}>
                    <SelectTrigger className="min-w-56"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('All WhatsApp members')}</SelectItem>
                      <SelectItem value="lapsed">{t("Customers I haven't seen lately")}</SelectItem>
                      <SelectItem value="near_reward">{t('Close to a reward')}</SelectItem>
                      {Object.entries(GROUP_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{t('Group: {g}', { g: t(l) })}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {c.audience === 'lapsed' && (
                    <span className="flex items-center gap-2 text-sm">{t('for')}<Input type="number" min={1} className="w-20" value={c.audience_days} onChange={set('audience_days')} disabled={locked} />{t('days')}</span>
                  )}
                </div>
                {!locked && count !== null && (
                  <p className="mt-2 flex items-center gap-1.5 text-sm"><Users className="size-4 text-brand" /><b className="num">{count}</b> {t('customers will get this')}</p>
                )}
                {!locked && <p className="text-xs text-muted-foreground">{t('Only customers who joined on WhatsApp. Anyone who got an offer in the last {n} days is skipped.', { n: cooldown })}</p>}
              </F>

              {!locked && estimate && <CostBox estimate={estimate} count={count} avgTicket={avgTicket} c={c} />}

              <div className="flex flex-wrap gap-2 border-t pt-5">
                {!locked && <Button size="lg" onClick={() => setConfirm(true)} disabled={busy || !count}><Send className="flip-rtl" />{t('Send now')}</Button>}
                <Button size="lg" variant="outline" onClick={async () => { if (await save()) onChanged(); }} disabled={busy}>{locked ? t('Save end date') : t('Save draft')}</Button>
                {c.id && !locked && <Button size="lg" variant="ghost" className="ms-auto text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={remove}><Trash2 />{t('Delete')}</Button>}
              </div>
            </div>

            {/* What the customer sees */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{t('Preview')}</span>
                <Segmented value={previewLang} onChange={setPreviewLang} options={[{ label: 'عربي', value: 'ar' }, { label: 'EN', value: 'en' }]} />
              </div>
              <div className="rounded-2xl bg-[#e9e2d6] p-4 shadow-well">
                <div className="ms-auto max-w-[92%] overflow-hidden rounded-2xl rounded-se-sm bg-[#d9fdd3] shadow-[0_1px_1px_rgb(23_22_20/0.15)]" dir={previewLang === 'ar' ? 'rtl' : 'ltr'}>
                  {previewSrc && <img src={previewSrc} alt="" className="aspect-[5/3] w-full bg-ink object-cover" />}
                  <div className="space-y-1 p-3 text-[13px] leading-relaxed whitespace-pre-wrap">
                    <p>{previewLang === 'ar' ? 'فهد، عرض خاص من جلو إيريا ✨' : 'Fahad, a special offer from Glow Area ✨'}</p>
                    {headline && <p className="font-bold">{headline}</p>}
                    {details && <p>{details}</p>}
                    {c.code && <p>{previewLang === 'ar' ? <>استخدم الرمز <b>{c.code}</b> عند الكاشير</> : <>Use code <b>{c.code}</b> at the counter</>}</p>}
                    <p className="text-[11px] text-muted-foreground">{previewLang === 'ar' ? 'لإيقاف العروض أرسل: إلغاء' : 'To stop offers, reply STOP'}</p>
                  </div>
                </div>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Gift className="size-3.5" />{t('Each customer gets it in their own language. The cashier types the code at the till.')}</p>
            </div>
          </div>
        )}

        <Dialog open={confirm} onOpenChange={setConfirm}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{t('Send to {n} customers?', { n: count ?? 0 })}</DialogTitle>
              <DialogDescription>{t('This goes out right away and can\'t be undone. Each message is charged by WhatsApp.')}</DialogDescription>
              {estimate && <p className="num pt-2 text-sm">{t('Estimated cost')}: <b>{sar(estimate.sar)}</b></p>}
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirm(false)}>{t('Cancel')}</Button>
              <Button onClick={send} disabled={busy}>{busy && <Loader2 className="animate-spin" />}<Send className="flip-rtl" />{t('Send now')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}

/** What this send will cost, and how many customers need to use it to pay for it. */
function CostBox({ estimate, count, avgTicket, c }) {
  const { t } = useI18n();
  const net = c.discount_type === 'percent' ? avgTicket * (1 - Number(c.discount_value || 0) / 100) : avgTicket - Number(c.discount_value || 0);
  const breakEven = net > 0 && estimate.sar > 0 ? Math.max(1, Math.ceil(estimate.sar / net)) : null;
  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-raised">
      <div className="flex items-center justify-between gap-4 bg-ink px-4 py-3 text-white">
        <span className="text-sm text-white/70">{t('Estimated cost to send')}</span>
        <span className="num display text-2xl font-bold">{sar(estimate.sar)}</span>
      </div>
      <div className="space-y-1.5 px-4 py-3 text-sm">
        {estimate.marketing > 0 && (
          <div className="flex justify-between"><span className="text-muted-foreground">{t('{n} offer messages', { n: estimate.marketing })} × {sar(estimate.per_message_sar)}</span><span className="num">{sar(estimate.marketing_sar)}</span></div>
        )}
        {estimate.in_window > 0 && (
          <div className="flex justify-between"><span className="text-muted-foreground">{t(estimate.in_window === 1 ? '1 customer messaged you today: cheaper' : '{n} customers messaged you today: cheaper', { n: estimate.in_window })}</span><span className="num">{sar(estimate.in_window_sar)}</span></div>
        )}
        {breakEven && count > 0 && (
          <p className="flex items-center gap-1.5 pt-1 font-medium text-success">
            {t('Pays for itself if {n} of {m} customers use it', { n: breakEven, m: count })}
          </p>
        )}
        <p className="flex gap-1.5 pt-1 text-xs text-muted-foreground"><TriangleAlert className="mt-px size-3.5 shrink-0" />{t('Meta also limits how many offers one person receives, so keep them occasional.')}</p>
      </div>
    </div>
  );
}

function F({ label, hint, children }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
      {hint && <p className={cn('text-xs text-muted-foreground')}>{hint}</p>}
    </div>
  );
}
