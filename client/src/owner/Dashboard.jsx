import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { Gift, Users, Car, ReceiptText } from 'lucide-react';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import DateRange, { toQuery, useRange } from './DateRange.jsx';
import BarChartCard from './BarChartCard.jsx';

export default function Dashboard() {
  const { t, lang } = useI18n();
  const rs = useRange('7d');
  const [data, setData] = useState(null);

  useEffect(() => {
    setData(null);
    api(`/api/owner/summary?${toQuery(rs.range)}`).then(setData);
  }, [rs.range]);

  const tt = data?.totals || {};
  const days = [];
  for (let d = rs.range[0].startOf('day'); !d.isAfter(rs.range[1], 'day'); d = d.add(1, 'day')) {
    const key = d.format('YYYY-MM-DD');
    const row = data?.daily.find((x) => x.day === key);
    days.push({ day: key, revenue: row?.revenue || 0, sales: row?.sales || 0 });
  }
  const memberShare = tt.sales ? Math.round((tt.member_sales / tt.sales) * 100) : 0;

  return (
    <div className="space-y-6">
      <DateRange state={rs} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Hero: the money, and how it fell across the days */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b bg-gradient-to-b from-brand-soft/60 to-card px-6 pt-6 pb-5">
            <div>
              <div className="text-sm text-muted-foreground">{t('Revenue')}</div>
              {data ? <div className="num display mt-1 text-4xl font-bold">{sar(tt.revenue)}</div> : <Skeleton className="mt-2 h-10 w-48" />}
            </div>
            <div className="flex gap-8">
              <Metric icon={Car} label={t('Cars washed')} value={data ? tt.sales : null} />
              <Metric icon={ReceiptText} label={t('Average ticket')} value={data ? sar(tt.avg_ticket) : null} />
            </div>
          </div>
          <CardContent className="pt-5">
            <div className="mb-3 text-sm font-medium">{t('Revenue by day')}</div>
            {data ? (
              <BarChartCard data={days} xKey="day" yKey="revenue"
                xFormat={(v) => dayjs(v).format(days.length > 14 ? 'D/M' : 'ddd D')}
                yFormat={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : v)}
                tooltip={(p) => (<><div className="text-xs text-muted-foreground">{dayjs(p.day).format('dddd D MMMM')}</div><div className="num font-semibold">{sar(p.revenue)}</div><div className="text-xs text-muted-foreground">{p.sales} {t('Cars')}</div></>)} />
            ) : <Skeleton className="h-60 w-full" />}
          </CardContent>
        </Card>

        {/* Loyalty column */}
        <div className="flex flex-col gap-6">
          <Card className="glow grain border-ink bg-ink text-white" style={{ '--glow-inset': '-40% -30% auto auto', '--glow-size': '80%' }}>
            <CardContent className="py-5">
              <div className="flex items-center gap-2 text-sm text-white/70"><Users className="size-4" />{t('Sales with a loyalty member attached')}</div>
              <div className="num display mt-2 text-4xl font-bold">{data ? `${memberShare}%` : '—'}</div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10 shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)]">
                <div className="h-full rounded-full bg-gradient-to-r from-[#c4501c] to-[#f08a55] transition-all" style={{ width: `${memberShare}%` }} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/60">{t('Higher is better: every member sale is a WhatsApp contact you own.')}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="grid grid-cols-2 gap-y-5 py-5">
              <Small label={t('New members')} value={tt.new_customers} loading={!data} />
              <Small label={t('Total members')} value={tt.members} loading={!data} />
              <div className="col-span-2 flex items-center gap-3 rounded-xl bg-wax-soft p-3 ring-1 ring-wax/30">
                <Gift className="size-5 text-[#c4501c]" />
                <div>
                  <div className="text-xs text-[#9a3d15]">{t('Rewards redeemed')}</div>
                  <div className="num font-semibold text-[#9a3d15]">{data ? <>{tt.redeemed} <span className="font-normal opacity-70">{t('/ {n} issued', { n: tt.issued })}</span></> : '—'}</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <MiniTable title={t('Services')} loading={!data} rows={data?.services} cols={[
          [t('Service'), (r) => (lang === 'ar' && r.name_ar) || r.name],
          [t('Qty'), (r) => r.qty, true],
          [t('Revenue'), (r) => sar(r.revenue), true],
        ]} />
        <MiniTable title={t('Payment methods')} loading={!data} rows={data?.payments} cols={[
          [t('Method'), (r) => t(r.payment_method[0].toUpperCase() + r.payment_method.slice(1))],
          [t('Sales'), (r) => r.sales, true],
          [t('Revenue'), (r) => sar(r.revenue), true],
        ]} />
        <MiniTable title={t('By cashier')} loading={!data} rows={data?.staff} cols={[
          [t('Staff'), (r) => r.name],
          [t('Sales'), (r) => r.sales, true],
          [t('Revenue'), (r) => sar(r.revenue), true],
        ]} />
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="size-3.5" />{label}</div>
      {value === null ? <Skeleton className="mt-1.5 h-6 w-16" /> : <div className="num display mt-0.5 text-xl font-bold">{value}</div>}
    </div>
  );
}

function Small({ label, value, loading }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      {loading ? <Skeleton className="mt-1 h-7 w-10" /> : <div className="num display text-2xl font-bold">{value}</div>}
    </div>
  );
}

function MiniTable({ title, rows, cols, loading }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3"><CardTitle>{title}</CardTitle></CardHeader>
      {loading ? <div className="space-y-2 p-5 pt-0"><Skeleton className="h-8" /><Skeleton className="h-8" /></div> : (
        <Table>
          <TableHeader><TableRow>{cols.map(([h, , end]) => <TableHead key={h} className={end ? 'text-end' : ''}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {rows?.length ? rows.map((r, i) => (
              <TableRow key={i}>{cols.map(([h, f, end]) => <TableCell key={h} className={end ? 'num text-end' : ''}>{f(r)}</TableCell>)}</TableRow>
            )) : <TableRow><TableCell colSpan={cols.length} className="py-8 text-center text-muted-foreground">—</TableCell></TableRow>}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
