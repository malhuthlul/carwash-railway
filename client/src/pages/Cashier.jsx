import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Gift, History, LayoutDashboard, LogOut, X, Minus, Plus, UserPlus, Users, CheckCircle2, MessageCircle, Trash2, Tag,
} from 'lucide-react';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useSession } from '@/App.jsx';
import { useI18n, svcName } from '@/i18n.jsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Segmented } from '@/components/ui/segmented';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import LangSwitch from '@/components/LangSwitch.jsx';
import Brand from '@/components/Brand.jsx';
import { cn } from '@/lib/utils';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const Ltr = ({ children }) => <span className="ltr">{children}</span>;
function loadSticky() {
  try { return JSON.parse(localStorage.getItem('lastWorkers') || '[]'); } catch { return []; }
}

export default function Cashier() {
  const { me, logout } = useSession();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const settings = me.settings;

  const [services, setServices] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [picked, setPicked] = useState(loadSticky);
  const [cart, setCart] = useState([]);
  const [phone, setPhone] = useState('');
  const [lookup, setLookup] = useState(null);
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [consent, setConsent] = useState(true);
  const [reward, setReward] = useState(null);
  const [offer, setOffer] = useState(null);
  const [payment, setPayment] = useState('cash');
  const [checkinId, setCheckinId] = useState(null);
  const [checkins, setCheckins] = useState([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const idemKey = useRef(newKey());

  useEffect(() => {
    api('/api/services').then(setServices);
    api('/api/workers').then((w) => {
      setWorkers(w);
      setPicked((p) => p.filter((id) => w.some((x) => x.id === id)));
    });
  }, []);
  useEffect(() => { try { localStorage.setItem('lastWorkers', JSON.stringify(picked)); } catch { /* ignore */ } }, [picked]);

  const loadCheckins = useCallback(() => api('/api/checkins').then(setCheckins).catch(() => {}), []);
  useEffect(() => {
    loadCheckins();
    const id = setInterval(loadCheckins, 5000);
    return () => clearInterval(id);
  }, [loadCheckins]);

  const subtotal = useMemo(() => cart.reduce((s, l) => s + l.service.price * l.qty, 0), [cart]);
  const discount = reward ? Math.min(settings.reward_value, subtotal)
    : offer ? Math.min(subtotal, offer.discount_type === 'percent' ? Math.round(subtotal * offer.discount_value) / 100 : offer.discount_value)
    : 0;
  const total = subtotal - discount;
  const needWorkers = workers.length > 0 && picked.length === 0;
  const qtyOf = (id) => cart.find((l) => l.service.id === id)?.qty || 0;

  const add = (service) =>
    setCart((c) => {
      const found = c.find((l) => l.service.id === service.id);
      return found ? c.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l)) : [...c, { service, qty: 1 }];
    });
  const setQty = (line, qty) => setCart((c) => (qty <= 0 ? c.filter((x) => x !== line) : c.map((x) => (x === line ? { ...x, qty } : x))));
  const toggleWorker = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const doLookup = async (p = phone) => {
    if (!p.trim()) return;
    try {
      const r = await api(`/api/customers/lookup?phone=${encodeURIComponent(p)}`);
      setLookup(r);
      setPhone(r.phone);
      setName(r.customer?.name || '');
    } catch (e) { toast.error(e.message); }
  };
  const pickCheckin = (k) => { setCheckinId(k.id); setPhone(k.phone); doLookup(k.phone); };
  const dismissCheckin = async (id) => { await api(`/api/checkins/${id}/dismiss`, { method: 'POST' }); loadCheckins(); };

  const applyCode = async (raw) => {
    const code = raw.trim().toUpperCase();
    try {
      if (/^\d{6}$/.test(code)) {
        // 6 digits = a loyalty reward
        const r = await api(`/api/rewards/${encodeURIComponent(code)}`);
        if (r.status !== 'open') return toast.error(t('This code was already used'));
        setReward(r); setOffer(null);
        if (!lookup?.customer) { setPhone(r.phone); doLookup(r.phone); }
        toast.success(t('Reward applied'));
      } else {
        // Anything else = a campaign offer code
        const o = await api(`/api/offers/${encodeURIComponent(code)}`);
        setOffer(o); setReward(null);
        toast.success(t('Offer applied'));
      }
      setCodeOpen(false);
    } catch (e) { toast.error(e.message); }
  };

  const reset = () => {
    setCart([]); setPhone(''); setLookup(null); setName(''); setPlate(''); setReward(null); setOffer(null);
    setPayment('cash'); setCheckinId(null); setConsent(true); idemKey.current = newKey();
  };

  const charge = async () => {
    if (needWorkers) return toast.warning(t('Choose who washed the car'));
    setBusy(true);
    try {
      const r = await api('/api/sales', {
        method: 'POST',
        body: {
          items: cart.map((l) => ({ service_id: l.service.id, qty: l.qty })),
          phone: phone || undefined, name: name || undefined, plate: plate || undefined,
          payment_method: payment, reward_code: reward?.code, offer_code: offer?.code, checkin_id: checkinId,
          consent, idempotency_key: idemKey.current, workers: picked,
        },
      });
      setDone(r);
      reset();
      loadCheckins();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const customer = lookup?.customer;
  const need = settings.stamps_required;

  return (
    <div className="flex h-screen flex-col overflow-hidden lg:flex-row">
      {/* ------------------------------------------------ work area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b bg-card/80 px-5 backdrop-blur">
          <Brand className="h-5 text-ink" />
          <span className="hidden h-5 w-px bg-border sm:block" />
          <span className="hidden text-sm text-muted-foreground sm:block">{me.name}</span>
          {!me.whatsapp && (
            <Tooltip>
              <TooltipTrigger asChild><Badge variant="warning">{t('WhatsApp: test mode')}</Badge></TooltipTrigger>
              <TooltipContent>{t("Twilio isn't configured. Messages are logged, not sent.")}</TooltipContent>
            </Tooltip>
          )}
          <div className="flex-1" />
          <LangSwitch />
          <Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)}><History />{t('Today')}</Button>
          {me.role === 'owner' && <Button variant="outline" size="sm" onClick={() => navigate('/owner')}><LayoutDashboard />{t('Dashboard')}</Button>}
          <Tooltip>
            <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" onClick={logout} aria-label={t('Sign out')}><LogOut className="flip-rtl" /></Button></TooltipTrigger>
            <TooltipContent>{t('Sign out')}</TooltipContent>
          </Tooltip>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {checkins.length > 0 && (
            <section>
              <div className="mb-2.5 flex items-center gap-2 text-sm font-medium">
                <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#25D366] opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-[#25D366]" /></span>
                {t('Checked in on WhatsApp')}
                <span className="rounded-full bg-[#25D366]/15 px-2 text-xs font-semibold text-[#128C4B]">{checkins.length}</span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {checkins.map((k) => (
                  <button key={k.id} onClick={() => pickCheckin(k)}
                    className={cn(
                      'group relative flex min-w-56 items-center gap-3 rounded-2xl border bg-card p-3 pe-9 text-start shadow-raised transition-all hover:-translate-y-px hover:shadow-lifted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
                      checkinId === k.id && 'border-[#25D366] ring-2 ring-[#25D366]/30'
                    )}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#25D366]/12 text-[#128C4B]"><MessageCircle className="size-5" /></span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{k.name || t('Customer')}</span>
                      <span className="block text-xs text-muted-foreground"><Ltr>{k.phone}</Ltr></span>
                      <span className="block text-xs text-muted-foreground">{dayjs(k.created_at).format('h:mm A')} · {k.stamps}/{need}</span>
                    </span>
                    <span role="button" tabIndex={0} aria-label="Dismiss"
                      onClick={(e) => { e.stopPropagation(); dismissCheckin(k.id); }}
                      className="absolute top-2 end-2 rounded-md p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted">
                      <X className="size-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {services.map((s) => {
              const q = qtyOf(s.id);
              const alt = svcName(s) === s.name ? s.name_ar : s.name;
              return (
                <button key={s.id} onClick={() => add(s)}
                  className={cn(
                    'group relative flex h-36 flex-col justify-between rounded-2xl border bg-card p-4 text-start shadow-raised outline-none transition-all select-none',
                    'hover:-translate-y-0.5 hover:shadow-lifted active:translate-y-0 active:shadow-raised focus-visible:ring-[3px] focus-visible:ring-ring/40',
                    q > 0 && 'border-brand/60 bg-gradient-to-b from-brand-soft to-card ring-1 ring-brand/30'
                  )}>
                  <span>
                    <span className="block text-[17px] leading-snug font-semibold">{svcName(s)}</span>
                    {alt && <span className="mt-0.5 block text-sm text-muted-foreground">{alt}</span>}
                  </span>
                  <span className="num display text-lg font-bold text-brand-ink">{sar(s.price)}</span>
                  {q > 0 && (
                    <span className="absolute -top-2.5 -end-2.5 grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-white shadow-[0_0_0_3px_var(--background),0_4px_10px_rgb(196_80_28/0.4)]">{q}</span>
                  )}
                </button>
              );
            })}
          </section>

          <section className={cn('rounded-2xl border bg-card p-4 shadow-raised transition-colors', needWorkers && cart.length && 'border-wax ring-2 ring-wax/25')}>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="display flex items-center gap-2 font-bold"><Users className="size-4 text-muted-foreground" />{t('Who washed it?')}</h2>
              <span className="text-xs text-muted-foreground">{t('Stays selected for the next car.')}</span>
            </div>
            {workers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('No workers yet. Add them under Staff.')}</p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {workers.map((w) => {
                  const on = picked.includes(w.id);
                  return (
                    <button key={w.id} onClick={() => toggleWorker(w.id)} aria-pressed={on}
                      className={cn(
                        'flex h-12 min-w-28 items-center justify-center gap-2 rounded-full border px-5 font-medium transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
                        on ? 'border-transparent bg-ink text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_4px_10px_-2px_rgb(23_22_20/0.4)]'
                          : 'bg-card text-foreground shadow-[0_1px_0_#fff_inset,0_1px_2px_rgb(23_22_20/0.08)] hover:bg-muted'
                      )}>
                      {on && <CheckCircle2 className="size-4 text-[#f08a55]" />}{w.name}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ------------------------------------------------ the counter: ink surface holding the receipt slip */}
      <aside className="grain relative flex w-full shrink-0 flex-col overflow-hidden bg-ink p-4 text-white lg:w-[420px]">
        {/* Glow rising behind the charge button */}
        <div className="pointer-events-none absolute -bottom-40 left-1/2 h-96 w-[140%] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(226_89_25/0.55),rgb(110_54_25/0.25)_55%,transparent_75%)] blur-2xl" />
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="receipt-edge flex min-h-0 flex-col bg-card text-foreground shadow-[0_2px_0_rgb(0_0_0/0.05),0_24px_40px_-12px_rgb(0_0_0/0.55)] rounded-t-2xl">
            <div className="space-y-3 border-b border-dashed border-border p-4">
              <div className="relative">
                <Input value={phone} placeholder="05XXXXXXXX" inputMode="tel" dir="ltr"
                  className="h-11 ps-10 pe-11 text-base text-start rtl:text-right"
                  onChange={(e) => { setPhone(e.target.value); setLookup(null); setReward(null); setCheckinId(null); }}
                  onKeyDown={(e) => e.key === 'Enter' && doLookup()} />
                <MessageCircle className="pointer-events-none absolute top-1/2 start-3 size-4.5 -translate-y-1/2 text-[#25D366]" />
                <Button size="icon-sm" variant="ghost" className="absolute top-1/2 end-1.5 -translate-y-1/2" onClick={() => doLookup()} aria-label="Search"><Search /></Button>
              </div>

              {lookup && (customer ? (
                <div className="rounded-xl bg-muted/70 p-3 shadow-well">
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold">{customer.name || t('Member')}</span>
                    <span className="text-xs text-muted-foreground">{t('{n} visits', { n: customer.visits })}</span>
                  </div>
                  <StampRow stamps={customer.stamps} need={need} />
                  {lookup.rewards.length > 0 && !reward && (
                    <button onClick={() => { setReward({ ...lookup.rewards[0] }); setOffer(null); }}
                      className="mt-3 flex w-full items-center gap-2 rounded-lg bg-wax-soft px-3 py-2 text-start text-sm font-medium text-[#9a3d15] ring-1 ring-wax/40 transition hover:bg-[#f9dccd]">
                      <Gift className="size-4" />{t('Use reward: {r}', { r: settings.reward_name })}
                    </button>
                  )}
                  {!customer.opted_in && (
                    <label className="mt-3 flex items-center gap-2 text-sm"><Checkbox checked={consent} onCheckedChange={(v) => setConsent(Boolean(v))} />{t('Customer agrees to WhatsApp updates')}</label>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl bg-muted/70 p-3 shadow-well">
                  <p className="flex items-center gap-2 text-sm"><UserPlus className="size-4 text-primary" />{t('New member. Their first stamp comes with this sale.')}</p>
                  <Input placeholder={t('Name (optional)')} value={name} onChange={(e) => setName(e.target.value)} />
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={consent} onCheckedChange={(v) => setConsent(Boolean(v))} />{t('Customer agrees to WhatsApp updates')}</label>
                </div>
              ))}

              <Input placeholder={t('Plate number (optional)')} value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} />
            </div>

            <div className="min-h-24 flex-1 overflow-y-auto px-4 py-2">
              {cart.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">{t('Tap a service to add it')}</p>
              ) : cart.map((l) => (
                <div key={l.service.id} className="flex items-center gap-3 border-b border-dotted py-2.5 last:border-0">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{svcName(l.service)}</div>
                    <div className="num text-xs text-muted-foreground">{l.qty} × {sar(l.service.price)}</div>
                  </div>
                  <div className="flex items-center rounded-lg bg-muted shadow-well" dir="ltr">
                    <button className="grid size-8 place-items-center rounded-lg hover:bg-card" onClick={() => setQty(l, l.qty - 1)} aria-label="Less">
                      {l.qty === 1 ? <Trash2 className="size-3.5 text-destructive" /> : <Minus className="size-3.5" />}
                    </button>
                    <span className="num w-6 text-center text-sm font-semibold">{l.qty}</span>
                    <button className="grid size-8 place-items-center rounded-lg hover:bg-card" onClick={() => setQty(l, l.qty + 1)} aria-label="More"><Plus className="size-3.5" /></button>
                  </div>
                  <div className="num w-24 text-end font-medium">{sar(l.service.price * l.qty)}</div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 border-t border-dashed px-4 pt-3 pb-5">
              <Row label={t('Subtotal')} value={sar(subtotal)} />
              {offer && (
                <div className="flex items-center justify-between text-sm text-brand-ink">
                  <span className="flex items-center gap-1.5"><Tag className="size-3.5" /><span className="font-mono font-semibold">{offer.code}</span>
                    <span className="text-xs opacity-80">{offer.discount_type === 'percent' ? `${offer.discount_value}%` : sar(offer.discount_value)}</span>
                    <button className="text-xs underline opacity-70 hover:opacity-100" onClick={() => setOffer(null)}>{t('remove')}</button></span>
                  <span className="num">−{sar(discount)}</span>
                </div>
              )}
              {reward && (
                <div className="flex items-center justify-between text-sm text-[#9a3d15]">
                  <span className="flex items-center gap-1.5"><Gift className="size-3.5" />{settings.reward_name}
                    <button className="text-xs underline opacity-70 hover:opacity-100" onClick={() => setReward(null)}>{t('remove')}</button></span>
                  <span className="num">−{sar(discount)}</span>
                </div>
              )}
              <div className="flex items-end justify-between pt-1">
                <span className="text-sm font-medium text-muted-foreground">{t('Total')}</span>
                <span className="num display text-[30px] leading-none font-bold">{sar(total)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative mt-4 space-y-3">
          {(total > 0 || !cart.length) && (
            <Segmented tone="dark" size="lg" className="flex w-full" value={payment} onChange={setPayment}
              options={[{ label: t('Cash'), value: 'cash' }, { label: t('Card'), value: 'card' }]} />
          )}
          <button disabled={!cart.length || busy} onClick={charge}
            className="flex h-16 w-full items-center justify-center rounded-2xl bg-gradient-to-b from-[#e5692f] to-[#c4501c] text-lg font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_2px_0_#8f3a12,0_12px_24px_-8px_rgb(220_95_38/0.7)] transition-all outline-none hover:brightness-110 active:translate-y-[2px] active:shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_0_0_#8f3a12] focus-visible:ring-[3px] focus-visible:ring-white/50 disabled:from-white/10 disabled:to-white/10 disabled:text-white/40 disabled:shadow-none">
            {cart.length && total === 0 ? t('Complete free wash') : t('Charge {amount}', { amount: sar(total) })}
          </button>
          {needWorkers && cart.length > 0 && <p className="text-center text-sm text-wax">{t('Choose who washed the car')}</p>}
          <div className="flex justify-between text-sm">
            <button className="flex items-center gap-1.5 text-white/70 hover:text-white" onClick={() => setCodeOpen(true)}><Gift className="size-4" />{t('Reward or offer code')}</button>
            <button className="text-white/50 hover:text-white disabled:opacity-30" onClick={reset} disabled={!cart.length && !phone}>{t('Clear')}</button>
          </div>
        </div>
      </aside>

      <RewardCodeDialog open={codeOpen} onOpenChange={setCodeOpen} onApply={applyCode} />

      <Dialog open={Boolean(done)} onOpenChange={(o) => !o && setDone(null)}>
        <DialogContent className="sm:max-w-md text-center" showCloseButton={false}>
          {done && (
            <>
              <div className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft shadow-[0_0_0_8px_var(--success-soft)]">
                <CheckCircle2 className="size-9 text-success" />
              </div>
              <DialogHeader className="items-center text-center">
                <DialogTitle className="num display text-2xl">{sar(done.sale.total)}</DialogTitle>
                <DialogDescription>#{done.sale.id}</DialogDescription>
              </DialogHeader>
              <DoneText done={done} need={need} whatsapp={me.whatsapp} />
              <Button size="xl" className="w-full" autoFocus onClick={() => setDone(null)}>{t('Next customer')}</Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      <TodaySheet open={historyOpen} onOpenChange={setHistoryOpen} lang={lang} />
    </div>
  );
}

function Row({ label, value }) {
  return <div className="flex justify-between text-sm"><span className="text-muted-foreground">{label}</span><span className="num">{value}</span></div>;
}

function StampRow({ stamps, need }) {
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {Array.from({ length: need }).map((_, i) => (
        <span key={i} className={cn(
          'grid size-7 place-items-center rounded-full text-xs font-semibold',
          i < stamps ? 'bg-primary text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3),0_1px_3px_rgb(196_80_28/0.5)]' : 'bg-card text-muted-foreground/60 ring-1 ring-border'
        )}>{i < stamps ? '✓' : i + 1}</span>
      ))}
      <span className="grid size-7 place-items-center rounded-full bg-wax-soft ring-1 ring-wax/50"><Gift className="size-3.5 text-[#c4501c]" /></span>
    </div>
  );
}

function DoneText({ done, need, whatsapp }) {
  const { t } = useI18n();
  if (!done.customer) return <p className="text-sm text-muted-foreground">{t('No customer attached')}</p>;
  if (done.newReward) {
    return (
      <div className="rounded-xl bg-wax-soft p-4 ring-1 ring-wax/40">
        <Gift className="mx-auto mb-1 size-6 text-[#c4501c]" />
        <p className="text-sm text-[#9a3d15]">
          {done.whatsappSent && whatsapp
            ? t('Card complete. Reward code {code} was sent on WhatsApp.', { code: done.newReward.code })
            : t('Card complete. Reward code {code}. Tell the customer.', { code: done.newReward.code })}
        </p>
        <p className="num mt-2 text-2xl font-bold tracking-[0.2em] text-[#9a3d15]" dir="ltr">{done.newReward.code}</p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex justify-center"><StampRow stamps={done.customer.stamps} need={need} /></div>
      <p className="text-sm text-muted-foreground">
        {t('Stamps now {n}/{m}', { n: done.customer.stamps, m: need })}
        {done.whatsappSent && ` · ${whatsapp ? t('WhatsApp sent') : t('WhatsApp logged (test mode)')}`}
      </p>
    </div>
  );
}

function RewardCodeDialog({ open, onOpenChange, onApply }) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  useEffect(() => { if (open) setCode(''); }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('Reward or offer code')}</DialogTitle>
          <DialogDescription>{t('6-digit reward codes, or an offer code like GLOW20.')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); if (code.length >= 3) onApply(code); }} className="space-y-4">
          <Input autoFocus dir="ltr" value={code} maxLength={16}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            className="display h-14 text-center font-mono text-2xl font-bold tracking-[0.3em]" placeholder="482915" />
          <Button type="submit" size="lg" className="w-full" disabled={code.length < 3}>{t('Apply')}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TodaySheet({ open, onOpenChange, lang }) {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  useEffect(() => { if (open) api('/api/sales/today').then(setRows); }, [open]);
  const live = rows.filter((r) => !r.voided_at);
  const cash = live.filter((r) => r.payment_method === 'cash').reduce((s, r) => s + r.total, 0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-2xl">
        <SheetHeader><SheetTitle>{t("Today's sales")}</SheetTitle></SheetHeader>
        <div className="grid grid-cols-3 divide-x divide-border border-b rtl:divide-x-reverse">
          {[[t('Sales'), live.length], [t('Total'), sar(live.reduce((s, r) => s + r.total, 0))], [t('Cash'), sar(cash)]].map(([k, v]) => (
            <div key={k} className="px-5 py-3"><div className="text-xs text-muted-foreground">{k}</div><div className="num text-lg font-semibold">{v}</div></div>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto">
          <Table>
            <TableHeader><TableRow><TableHead>{t('Time')}</TableHead><TableHead>{t('Items')}</TableHead><TableHead>{t('Workers')}</TableHead><TableHead className="text-end">{t('Total')}</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className={cn(r.voided_at && 'text-muted-foreground line-through')}>
                  <TableCell className="num">{dayjs(r.created_at).format('h:mm A')}</TableCell>
                  <TableCell className="max-w-48 truncate">{(lang === 'ar' && r.items_ar) || r.items}</TableCell>
                  <TableCell>{r.workers || '—'}</TableCell>
                  <TableCell className="num text-end">{sar(r.total)} <Badge variant="secondary" className="ms-1">{t(r.payment_method[0].toUpperCase() + r.payment_method.slice(1))}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </SheetContent>
    </Sheet>
  );
}
