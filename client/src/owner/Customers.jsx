import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { Search, Gift, Crown, Repeat, Sparkles, AlertTriangle, Moon, UserPlus, Send, Car, MessageCircle, Pencil, CalendarClock, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { useSession } from '@/App.jsx';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Segmented } from '@/components/ui/segmented';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import BarChartCard from './BarChartCard.jsx';

// Each group has an icon and a label, so colour is never the only signal.
export const SEG = {
  vip: { label: 'VIP', icon: Crown, badge: 'bg-brand text-white', hint: '4+ washes in the last 90 days', offer: 'weekend' },
  regular: { label: 'Regular', icon: Repeat, badge: 'bg-ink text-white', hint: 'Comes back steadily' },
  new: { label: 'New', icon: Sparkles, badge: 'bg-success-soft text-success', hint: 'First visit in the last 30 days', offer: 'slow' },
  at_risk: { label: 'At risk', icon: AlertTriangle, badge: 'bg-[#fdf0e6] text-[#9a3d15] ring-1 ring-brand/30', hint: 'Later than their usual gap', offer: 'back' },
  lost: { label: 'Lost', icon: Moon, badge: 'bg-secondary text-muted-foreground', hint: 'No visit for 90+ days', offer: 'back' },
  no_visit: { label: 'Not visited yet', icon: UserPlus, badge: 'bg-muted text-muted-foreground', hint: 'Joined on WhatsApp, never washed', offer: 'slow' },
};

export function SegmentBadge({ seg, className }) {
  const { t } = useI18n();
  const s = SEG[seg]; if (!s) return null; const Icon = s.icon;
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', s.badge, className)}><Icon className="size-3" />{t(s.label)}</span>;
}

const pct = (x) => (x === null || x === undefined ? '—' : `${Math.round(x * 100)}%`);

export default function Customers() {
  const { t } = useI18n();
  const [tab, setTab] = useState('insights');
  const [segment, setSegment] = useState('all');
  const [profileId, setProfileId] = useState(null);
  const openList = (seg) => { setSegment(seg); setTab('list'); };
  return (
    <div className="space-y-5">
      <Segmented value={tab} onChange={setTab} options={[{ label: t('Insights'), value: 'insights' }, { label: t('All customers'), value: 'list' }]} className="[&_button]:h-9 [&_button]:px-4 [&_button]:text-sm" />
      {tab === 'insights' ? <Insights onSegment={openList} /> : <CustomerList segment={segment} setSegment={setSegment} onOpen={setProfileId} />}
      <Profile id={profileId} onClose={() => setProfileId(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ insights */

function Insights({ onSegment }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  const [costs, setCosts] = useState({});
  useEffect(() => {
    api('/api/owner/insights').then(setD);
    api('/api/owner/campaigns').then((rows) => setCosts(Object.fromEntries(rows.map((r) => [r.id, r.cost_sar]))));
  }, []);
  if (!d) return <div className="space-y-4"><Skeleton className="h-36" /><Skeleton className="h-28" /><Skeleton className="h-72" /></div>;
  const tt = d.totals;
  const totalRev = d.segments.reduce((s, x) => s + x.revenue, 0) || 1;

  const kpis = [
    [t('Customers'), tt.customers, t('{n} on WhatsApp', { n: tt.on_whatsapp })],
    [t('Repeat rate'), pct(tt.repeat_rate), t('came back at least once')],
    [t('Back within 30 days'), pct(tt.return_30), t('of new customers')],
    [t('Typical gap'), tt.median_gap ? t('{n} days', { n: Math.round(tt.median_gap) }) : '—', t('between washes')],
    [t('Average customer value'), sar(tt.avg_value), t('{n} visits on average', { n: tt.avg_visits.toFixed(1) })],
    [t('Due this week'), tt.due_this_week, t('expected back')],
    [t('Rewards redeemed'), pct(tt.rewards_issued ? tt.rewards_redeemed / tt.rewards_issued : null), t('{a} of {b}', { a: tt.rewards_redeemed, b: tt.rewards_issued })],
  ];

  return (
    <div className="space-y-6">
      {/* Customer groups: the heart of the page */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {d.segments.map((s) => {
          const m = SEG[s.key]; const Icon = m.icon;
          const dark = s.key === 'vip';
          return (
            <div key={s.key} className={cn('group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 shadow-raised transition-all hover:-translate-y-0.5 hover:shadow-lifted',
              dark ? 'glow grain border-ink bg-ink text-white' : 'bg-card')} style={dark ? { '--glow-inset': '-50% -50% auto auto', '--glow-size': '120%' } : undefined}>
              <button className="absolute inset-0 z-0" onClick={() => onSegment(s.key)} aria-label={t(m.label)} />
              <div className="pointer-events-none relative">
                <div className="flex items-center gap-2 text-sm font-medium"><Icon className={cn('size-4', dark ? 'text-[#f08a55]' : 'text-muted-foreground')} />{t(m.label)}</div>
                <div className="num display mt-2 text-3xl font-bold">{s.count}</div>
                <div className={cn('text-xs', dark ? 'text-white/60' : 'text-muted-foreground')}>{t(m.hint)}</div>
              </div>
              <div className="relative mt-3 flex items-center justify-between gap-2">
                <span className={cn('num text-xs', dark ? 'text-white/70' : 'text-muted-foreground')}>{s.revenue ? t('{p} of revenue', { p: pct(s.revenue / totalRev) }) : ''}</span>
                {m.offer && s.opted_in > 0 && (
                  <Button size="sm" variant={dark ? 'secondary' : 'outline'} className="relative z-10 h-7 px-2 text-xs"
                    onClick={() => navigate(`/owner/campaigns?audience=${s.key}&preset=${m.offer}`)}>
                    <Send className="flip-rtl size-3" />{t('Offer')}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 divide-border sm:grid-cols-4 xl:grid-cols-7 [&>*]:border-b xl:[&>*]:border-b-0 xl:divide-x rtl:xl:divide-x-reverse">
          {kpis.map(([label, value, sub]) => (
            <div key={label} className="px-5 py-4">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="num display mt-1 text-lg font-bold whitespace-nowrap 2xl:text-xl">{value}</div>
              <div className="text-[11px] text-muted-foreground">{sub}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader><div><CardTitle>{t('New customers per week')}</CardTitle><CardDescription className="mt-1">{t('By first visit, last 12 weeks')}</CardDescription></div></CardHeader>
          <CardContent>
            <BarChartCard data={d.weeks} xKey="week" yKey="new" height={220}
              xFormat={(v) => dayjs(v).format('D MMM')} xInterval={1}
              tooltip={(p) => (<><div className="text-xs text-muted-foreground">{t('Week of {d}', { d: dayjs(p.week).format('D MMM') })}</div><div className="num font-semibold">{p.new} {t('new customers')}</div></>)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div><CardTitle>{t('Do new customers come back?')}</CardTitle><CardDescription className="mt-1">{t('Of the customers who first came in each month, the share who returned in the following months')}</CardDescription></div></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow><TableHead>{t('First visit')}</TableHead><TableHead className="text-end">{t('Customers')}</TableHead>
                  {[1, 2, 3].map((k) => <TableHead key={k} className="text-center">{t('Month {n}', { n: k })}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {d.cohorts.map((c) => (
                  <TableRow key={c.month} className="hover:bg-transparent">
                    <TableCell className="font-medium">{dayjs(`${c.month}-01`).format('MMMM YYYY')}</TableCell>
                    <TableCell className="num text-end">{c.customers}</TableCell>
                    {c.back.map((v, i) => (
                      <TableCell key={i} className="p-1 text-center">
                        {v === null || !c.customers ? <span className="text-muted-foreground/50">·</span> : (
                          // one hue, light to dark: darker = more came back
                          <span className="num block rounded-md py-1.5 text-xs font-semibold"
                            style={{ background: `rgb(220 95 38 / ${0.08 + v * 0.82})`, color: v > 0.45 ? '#fff' : 'var(--foreground)' }}>
                            {pct(v)}
                          </span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="pb-3">
          <div><CardTitle className="flex items-center gap-2"><Megaphone className="size-4 text-brand" />{t('Ad conversion')}</CardTitle>
            <CardDescription className="mt-1">{t('Used the code = paid with the offer. Came back = visited while the offer ran, with or without the code.')}</CardDescription></div>
        </CardHeader>
        {d.campaigns.length === 0 ? <p className="px-5 pb-6 text-sm text-muted-foreground">{t('No campaigns sent yet.')}</p> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Campaign')}</TableHead><TableHead className="text-end">{t('Sent')}</TableHead>
                <TableHead className="text-end">{t('Used the code')}</TableHead><TableHead className="text-end">{t('Came back')}</TableHead>
                <TableHead className="text-end">{t('Revenue')}</TableHead><TableHead className="text-end">{t('Cost')}</TableHead><TableHead className="text-end">{t('Return')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.campaigns.map((c) => {
                const cost = costs[c.id] || 0;
                return (
                  <TableRow key={c.id}>
                    <TableCell><div className="font-medium">{c.name}</div><div className="text-xs text-muted-foreground"><span className="font-mono">{c.code}</span> · {dayjs(c.sent_at).format('D MMM')}</div></TableCell>
                    <TableCell className="num text-end">{c.sent}</TableCell>
                    <TableCell className="text-end"><Rate value={c.conversion} n={c.used} /></TableCell>
                    <TableCell className="text-end"><Rate value={c.visit_rate} n={c.visited} /></TableCell>
                    <TableCell className="num text-end">{sar(c.revenue)}</TableCell>
                    <TableCell className="num text-end text-muted-foreground">{sar(cost)}</TableCell>
                    <TableCell className="num text-end font-semibold text-success">{cost > 0 ? `${(c.revenue / cost).toFixed(0)}×` : '—'}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function Rate({ value, n }) {
  return (
    <div className="ms-auto flex w-32 items-center justify-end gap-2">
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-muted shadow-well"><div className="h-full rounded-full bg-chart-1" style={{ width: `${Math.min(100, value * 100)}%` }} /></div>
      <span className="num w-14 text-end text-sm font-medium">{pct(value)} <span className="text-[11px] font-normal text-muted-foreground">({n})</span></span>
    </div>
  );
}

/* ------------------------------------------------------------------ list */

function CustomerList({ segment, setSegment, onOpen }) {
  const { t } = useI18n();
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  useEffect(() => {
    const id = setTimeout(() => api(`/api/owner/customers?search=${encodeURIComponent(search)}&segment=${segment}`).then(setRows), 200);
    return () => clearTimeout(id);
  }, [search, segment]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-10 ps-9" placeholder={t('Search phone, name or plate')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['all', ...Object.keys(SEG)].map((k) => (
            <button key={k} onClick={() => setSegment(k)}
              className={cn('rounded-full border px-3 py-1.5 text-xs font-medium transition', segment === k ? 'border-ink bg-ink text-white' : 'bg-card hover:bg-muted')}>
              {k === 'all' ? t('All') : t(SEG[k].label)}
            </button>
          ))}
        </div>
        {rows && <span className="num ms-auto text-sm text-muted-foreground">{t('{n} customers', { n: rows.length })}</span>}
      </div>

      <Card className="overflow-hidden">
        {!rows ? <div className="space-y-2 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Customer')}</TableHead><TableHead>{t('Group')}</TableHead><TableHead>{t('Last visit')}</TableHead>
                <TableHead className="text-end">{t('Visits')}</TableHead><TableHead>{t('Comes every')}</TableHead><TableHead>{t('Due back')}</TableHead>
                <TableHead className="text-end">{t('Spent')}</TableHead><TableHead className="text-end">{t('Avg bill')}</TableHead>
                <TableHead className="text-center">{t('Offers used')}</TableHead><TableHead>{t('WhatsApp')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={10} className="py-12 text-center text-muted-foreground">{t('No customers match.')}</TableCell></TableRow>}
              {rows.map((c) => (
                <TableRow key={c.id} className="cursor-pointer" onClick={() => onOpen(c.id)}>
                  <TableCell>
                    <div className="font-medium">{c.name || '—'}</div>
                    <div className="text-xs text-muted-foreground"><span className="ltr num">{c.phone}</span>{c.plates && <> · {c.plates}</>}</div>
                  </TableCell>
                  <TableCell><SegmentBadge seg={c.segment} />{c.open_rewards > 0 && <Gift className="ms-1.5 inline size-3.5 text-brand" />}</TableCell>
                  <TableCell>{c.last_visit ? <><div className="num">{dayjs(c.last_visit).format('D MMM YYYY')}</div><div className="text-xs text-muted-foreground">{t('{n} days ago', { n: c.days_since })}</div></> : '—'}</TableCell>
                  <TableCell className="num text-end">{c.visits}</TableCell>
                  <TableCell className="num">{c.avg_gap ? t('{n} days', { n: Math.round(c.avg_gap) }) : '—'}</TableCell>
                  <TableCell><DueBack c={c} /></TableCell>
                  <TableCell className="num text-end">{sar(c.spent)}</TableCell>
                  <TableCell className="num text-end">{c.visits ? sar(c.avg_ticket) : '—'}</TableCell>
                  <TableCell className="num text-center">{c.offers_received ? `${c.offers_used}/${c.offers_received}` : '—'}</TableCell>
                  <TableCell>{c.opted_in ? <Badge variant="success"><MessageCircle />{c.lang === 'en' ? 'EN' : 'ع'}</Badge> : <Badge variant="secondary">{t('No')}</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function DueBack({ c }) {
  const { t } = useI18n();
  if (!c.next_due || c.segment === 'lost') return <span className="text-muted-foreground">—</span>;
  const days = dayjs(c.next_due).startOf('day').diff(dayjs().startOf('day'), 'day');
  if (days < -3) return <span className="text-xs font-medium text-[#9a3d15]">{t('{n} days late', { n: -days })}</span>;
  if (days <= 0) return <span className="text-xs font-medium text-success">{t('Due now')}</span>;
  return <span className="num text-xs">{t('in {n} days', { n: days })}</span>;
}

/* ------------------------------------------------------------------ profile */

function Profile({ id, onClose }) {
  const { t, lang, dir } = useI18n();
  const { me } = useSession();
  const need = me.settings.stamps_required;
  const [p, setP] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = () => api(`/api/owner/customers/${id}/profile`).then(setP);
  useEffect(() => { setP(null); if (id) load(); }, [id]); // eslint-disable-line
  const c = p?.customer;

  const save = async () => {
    await api(`/api/owner/customers/${id}`, { method: 'PUT', body: { name: edit.name, stamps: edit.stamps } });
    toast.success(t('Saved')); setEdit(null); load();
  };

  const facts = useMemo(() => c ? [
    [t('Visits'), c.visits], [t('Spent'), sar(c.spent)], [t('Avg bill'), c.visits ? sar(c.avg_ticket) : '—'],
    [t('Comes every'), c.avg_gap ? t('{n} days', { n: Math.round(c.avg_gap) }) : '—'],
    [t('Last visit'), c.last_visit ? dayjs(c.last_visit).format('D MMM YYYY') : '—'],
    [t('Customer since'), dayjs(c.first_visit || c.created_at).format('MMM YYYY')],
    [t('Favourite'), (lang === 'ar' && c.fav_service_ar) || c.fav_service || '—'],
    [t('Offers used'), c.offers_received ? `${c.offers_used} / ${c.offers_received}` : '—'],
  ] : [], [c, lang]); // eslint-disable-line

  return (
    <Sheet open={Boolean(id)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl" dir={dir} onOpenAutoFocus={(e) => e.preventDefault()}>
        {!c ? <div className="space-y-3 p-6"><Skeleton className="h-16" /><Skeleton className="h-40" /><Skeleton className="h-64" /></div> : (
          <>
            <SheetHeader className="glow grain border-0 bg-ink text-white" style={{ '--glow-inset': '-60% -20% auto auto', '--glow-size': '70%' }}>
              <div className="flex items-start gap-4 pe-8">
                <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/10 text-lg font-bold">{(c.name || '?').slice(0, 2)}</div>
                <div className="min-w-0 flex-1">
                  <SheetTitle className="display flex items-center gap-2 text-xl text-white">{c.name || t('Customer')}
                    <button onClick={() => setEdit({ name: c.name || '', stamps: c.stamps })} className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white" aria-label={t('Edit')}><Pencil className="size-3.5" /></button>
                  </SheetTitle>
                  <SheetDescription className="text-white/60"><span className="ltr num">{c.phone}</span>{c.plates && <> · <Car className="inline size-3.5" /> {c.plates}</>}</SheetDescription>
                  <div className="mt-2 flex flex-wrap gap-1.5"><SegmentBadge seg={c.segment} />
                    {c.opted_in ? <Badge variant="success"><MessageCircle />{c.lang === 'en' ? 'English' : 'عربي'}</Badge> : <Badge variant="secondary">{t('Not on WhatsApp')}</Badge>}
                    {c.next_due && c.segment !== 'lost' && <Badge variant="secondary" className="bg-white/10 text-white"><CalendarClock />{t('Due back {d}', { d: dayjs(c.next_due).format('D MMM') })}</Badge>}
                  </div>
                </div>
              </div>
            </SheetHeader>

            <div className="space-y-6 p-5">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-4">
                {facts.map(([k, v]) => (
                  <div key={k} className="bg-card px-4 py-3"><div className="text-[11px] text-muted-foreground">{k}</div><div className="num mt-0.5 truncate font-semibold">{v}</div></div>
                ))}
              </div>

              <div>
                <div className="mb-2 text-sm font-medium">{t('Stamp card')}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from({ length: need }).map((_, i) => (
                    <span key={i} className={cn('grid size-8 place-items-center rounded-full text-xs font-semibold', i < c.stamps ? 'bg-brand text-white' : 'bg-card text-muted-foreground/60 ring-1 ring-border')}>{i < c.stamps ? '✓' : i + 1}</span>
                  ))}
                  <span className="grid size-8 place-items-center rounded-full bg-brand-soft ring-1 ring-brand/40"><Gift className="size-4 text-brand" /></span>
                  {p.rewards.filter((r) => r.status === 'open').map((r) => <Badge key={r.code} variant="wax" className="ms-2"><Gift />{r.code}</Badge>)}
                </div>
              </div>

              {p.offers.length > 0 && (
                <div>
                  <div className="mb-2 text-sm font-medium">{t('Offers received')}</div>
                  <div className="space-y-1.5">
                    {p.offers.map((o, i) => (
                      <div key={i} className="flex items-center justify-between rounded-xl border bg-card px-3 py-2 text-sm">
                        <span>{o.name} <span className="font-mono text-xs text-muted-foreground">{o.code}</span></span>
                        <span className="flex items-center gap-3 text-xs text-muted-foreground">{o.sent_at && dayjs(o.sent_at).format('D MMM')}
                          {o.used ? <Badge variant="success">{t('Used')}</Badge> : <Badge variant="secondary">{t('Not used')}</Badge>}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2 text-sm font-medium">{t('Visit history')}</div>
                <div className="overflow-hidden rounded-2xl border">
                  {p.history.length === 0 && <p className="p-4 text-sm text-muted-foreground">{t('No visits yet.')}</p>}
                  {p.history.map((h) => (
                    <div key={h.id} className={cn('flex items-center gap-3 border-b px-4 py-2.5 text-sm last:border-0', h.voided_at && 'text-muted-foreground line-through')}>
                      <div className="num w-24 shrink-0 text-xs text-muted-foreground">{dayjs(h.created_at).format('D MMM YY')}</div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{(lang === 'ar' && h.items_ar) || h.items}</div>
                        <div className="text-xs text-muted-foreground">{h.workers || ''}</div>
                      </div>
                      {h.offer_code && <Badge variant="info" className="font-mono">{h.offer_code}</Badge>}
                      {h.used_reward && <Badge variant="wax"><Gift /></Badge>}
                      <div className="num w-24 text-end font-medium">{sar(h.total)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        <Dialog open={Boolean(edit)} onOpenChange={(o) => !o && setEdit(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle>{t('Edit')}</DialogTitle></DialogHeader>
            {edit && (
              <div className="space-y-4">
                <div className="space-y-2"><Label>{t('Name')}</Label><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
                <div className="space-y-2"><Label>{t('Stamps')}</Label>
                  <Input type="number" min={0} max={need - 1} className="w-28" value={edit.stamps} onChange={(e) => setEdit({ ...edit, stamps: e.target.value })} />
                  <DialogDescription>{t('Use this to fix mistakes, e.g. a wash where the cashier forgot the phone number.')}</DialogDescription></div>
              </div>
            )}
            <DialogFooter><Button variant="outline" onClick={() => setEdit(null)}>{t('Cancel')}</Button><Button onClick={save}>{t('Save')}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}
