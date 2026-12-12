import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Megaphone, Receipt, MessageCircle, Server, Calculator, ExternalLink, Save } from 'lucide-react';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/App.jsx';

const LINE = {
  marketing: { icon: Megaphone, label: 'Offers (marketing)', hint: 'Campaign messages to customers outside the 24-hour window' },
  utility: { icon: Receipt, label: 'Stamp and reward updates (templates)', hint: "Sent when the customer hasn't messaged in 24 hours" },
  service: { icon: MessageCircle, label: 'Replies inside the 24-hour window', hint: 'First {n} each month are free' },
  twilio: { icon: Server, label: 'Twilio fee', hint: 'Every message in and out' },
};

export default function WhatsAppCosts() {
  const { t } = useI18n();
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'));
  const [data, setData] = useState(null);
  const load = () => api(`/api/owner/whatsapp/costs?month=${month}`).then(setData);
  useEffect(() => { setData(null); load(); }, [month]); // eslint-disable-line

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* This month so far */}
        <Card className="overflow-hidden">
          <div className="glow grain flex flex-wrap items-end justify-between gap-6 bg-ink px-6 pt-6 pb-5 text-white" style={{ '--glow-inset': '-80% -20% auto auto', '--glow-size': '60%' }}>
            <div>
              <div className="flex items-center gap-3 text-sm text-white/70">
                {t('WhatsApp spend')}
                <Input type="month" dir="ltr" value={month} max={dayjs().format('YYYY-MM')} onChange={(e) => e.target.value && setMonth(e.target.value)}
                  className="h-8 w-40 border-white/15 bg-white/10 text-white shadow-none [color-scheme:dark]" />
              </div>
              {data ? <div className="num display mt-2 text-4xl font-bold">{sar(data.total_sar)}</div> : <Skeleton className="mt-2 h-10 w-40 bg-white/10" />}
              {data && <div className="num mt-1 text-xs text-white/50">≈ ${data.total_usd.toFixed(2)}</div>}
            </div>
            {data && data.days_elapsed < data.days_in_month && data.days_elapsed > 0 && (
              <div className="text-end">
                <div className="text-xs text-white/60">{t('On track for this month')}</div>
                <div className="num display text-2xl font-bold text-[#f08a55]">{sar(data.projected_sar)}</div>
              </div>
            )}
          </div>
          <CardContent className="divide-y p-0">
            {data ? data.lines.map((l) => {
              const L = LINE[l.key]; const Icon = L.icon;
              return (
                <div key={l.key} className="flex items-center gap-4 px-5 py-3.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground shadow-well"><Icon className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{t(L.label)}</div>
                    <div className="text-xs text-muted-foreground">{t(L.hint, { n: data.rates.service_free })}</div>
                  </div>
                  <div className="num w-24 text-end text-sm text-muted-foreground">
                    {l.count} {t('msgs')}
                    {l.key === 'service' && <div className="text-[11px]">{t('{n} free left', { n: data.free_service_left })}</div>}
                  </div>
                  <div className="num w-28 text-end font-semibold">{sar(l.sar)}</div>
                </div>
              );
            }) : <div className="space-y-2 p-5"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>}
          </CardContent>
        </Card>

        <Rates rates={data?.rates} onSaved={load} />
      </div>

      {data && <Planner rates={data.rates} />}
    </div>
  );
}

function Rates({ rates, onSaved }) {
  const { t } = useI18n();
  const [r, setR] = useState(null);
  useEffect(() => { if (rates) setR({ ...rates }); }, [rates]);
  if (!r) return <Card><CardContent className="py-5"><Skeleton className="h-48" /></CardContent></Card>;
  const set = (k) => (e) => setR((x) => ({ ...x, [k]: e.target.value }));
  const save = async () => {
    await api('/api/owner/settings', { method: 'PUT', body: {
      wa_rate_marketing: r.marketing, wa_rate_utility: r.utility, wa_rate_service: r.service,
      wa_service_free: r.service_free, wa_twilio_fee: r.twilio, usd_to_sar: r.usd_to_sar,
    } });
    toast.success(t('Rates saved'));
    onSaved();
  };
  const fields = [
    ['marketing', 'Marketing message', 'USD'], ['utility', 'Utility message', 'USD'], ['service', 'Reply after the free ones', 'USD'],
    ['service_free', 'Free replies per month', ''], ['twilio', 'Twilio fee per message', 'USD'], ['usd_to_sar', 'USD to SAR', ''],
  ];
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{t('Rates used')}</CardTitle>
          <CardDescription className="mt-1">{t("Meta's rates for Saudi numbers from 1 October 2026. Update them if Meta or Twilio change prices.")}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          {fields.map(([k, label, unit]) => (
            <div key={k} className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t(label)}</Label>
              <div className="relative">
                <Input type="number" step="0.0001" min={0} dir="ltr" value={r[k]} onChange={set(k)} className="num pe-11" />
                {unit && <span className="pointer-events-none absolute top-1/2 end-3 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between pt-1">
          <a href="https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing" target="_blank" rel="noreferrer"
            className="flex items-center gap-1 text-xs text-brand-ink hover:underline"><ExternalLink className="size-3" />{t("Meta's rate card")}</a>
          <Button size="sm" onClick={save}><Save />{t('Save')}</Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** "What would a month cost?" from a few simple numbers about the business. */
function Planner({ rates: r }) {
  const { t } = useI18n();
  const { me } = useSession();
  const [p, setP] = useState({ cars: 40, members: 60, qr: 70, need: me.settings.stamps_required, offers: 2, audience: 300 });
  const set = (k) => (e) => setP((x) => ({ ...x, [k]: Math.max(0, Number(e.target.value) || 0) }));

  const out = useMemo(() => {
    const washes = p.cars * 30;
    const memberWashes = washes * (p.members / 100);
    const checkins = memberWashes * (p.qr / 100); // customer messaged us → inside the 24h window
    const typedIn = memberWashes - checkins; // cashier typed the number → template needed
    const rewards = memberWashes / Math.max(p.need, 1);
    const rewardShareIn = p.qr / 100;
    const service = checkins * 2 + rewards * rewardShareIn; // check-in reply + after-paying + some rewards
    const utility = typedIn + rewards * (1 - rewardShareIn);
    const marketing = p.offers * p.audience;
    const inbound = checkins;
    const paidService = Math.max(0, service - r.service_free);
    const usd = marketing * r.marketing + utility * r.utility + paidService * r.service + (service + utility + marketing + inbound) * r.twilio;
    const toSar = (v) => v * r.usd_to_sar;
    return {
      washes, memberWashes,
      rows: [
        ['Offers (marketing)', marketing, toSar(marketing * r.marketing)],
        ['Stamp and reward updates (templates)', utility, toSar(utility * r.utility)],
        ['Replies inside the 24-hour window', service, toSar(paidService * r.service)],
        ['Twilio fee', service + utility + marketing + inbound, toSar((service + utility + marketing + inbound) * r.twilio)],
      ],
      total: toSar(usd),
      perCar: washes ? toSar(usd) / washes : 0,
      loyaltyOnly: toSar(usd - marketing * (r.marketing + r.twilio)),
    };
  }, [p, r]);

  const inputs = [
    ['cars', 'Cars per day', ''], ['members', 'Customers on WhatsApp', '%'], ['qr', 'Of them, check in by QR', '%'],
    ['offers', 'Offers per month', ''], ['audience', 'People per offer', ''],
  ];

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2"><Calculator className="size-4 text-brand" />{t('Monthly cost planner')}</CardTitle>
          <CardDescription className="mt-1">{t('Change the numbers to see what WhatsApp would cost you in a month.')}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {inputs.map(([k, label, unit]) => (
              <div key={k} className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">{t(label)}</Label>
                <div className="relative">
                  <Input type="number" min={0} max={unit === '%' ? 100 : undefined} dir="ltr" value={p[k]} onChange={set(k)} className="num h-10 pe-8 text-base" />
                  {unit && <span className="pointer-events-none absolute top-1/2 end-3 -translate-y-1/2 text-sm text-muted-foreground">{unit}</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border">
            {out.rows.map(([label, n, v]) => (
              <div key={label} className="flex items-center justify-between border-b px-4 py-2.5 text-sm last:border-0">
                <span>{t(label)}</span>
                <span className="flex gap-6"><span className="num w-20 text-end text-muted-foreground">{Math.round(n).toLocaleString('en-US')}</span><span className="num w-24 text-end font-medium">{sar(v)}</span></span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {t('Assumes 30 days, one stamp message per member wash, and that customers who check in by QR get free-text replies inside the 24-hour window.')}
          </p>
        </div>

        <div className="glow grain flex flex-col justify-between gap-6 rounded-2xl bg-ink p-6 text-white" style={{ '--glow-inset': 'auto -30% -50% auto', '--glow-size': '90%' }}>
          <div>
            <div className="text-sm text-white/60">{t('About per month')}</div>
            <div className="num display mt-1 text-4xl font-bold whitespace-nowrap">{sar(out.total)}</div>
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-4">
            <div>
              <div className="text-xs text-white/55">{t('Per car washed')}</div>
              <div className="num display text-xl font-bold">{sar(out.perCar)}</div>
            </div>
            <div>
              <div className="text-xs text-white/55">{t('Loyalty only, without offers')}</div>
              <div className="num display text-xl font-bold">{sar(out.loyaltyOnly)}</div>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-white/55">
            {t('{n} member washes a month out of {m}.', { n: Math.round(out.memberWashes).toLocaleString('en-US'), m: out.washes.toLocaleString('en-US') })}
            {' '}{t('More QR check-ins means cheaper messages.')}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
