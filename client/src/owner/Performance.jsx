import { useEffect, useState } from 'react';
import { Trophy, Download, ChevronDown, FileSpreadsheet, Rows3 } from 'lucide-react';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { downloadCsv } from '@/csv.js';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import DateRange, { toQuery, useRange } from './DateRange.jsx';
import BarChartCard from './BarChartCard.jsx';

const pct = (x) => Math.round(x * 100);
const r2 = (n) => Math.round(n * 100) / 100;

export default function Performance() {
  const { t } = useI18n();
  const rs = useRange('7d');
  const [data, setData] = useState(null);

  useEffect(() => {
    setData(null);
    api(`/api/owner/performance?${toQuery(rs.range)}`).then(setData);
  }, [rs.range]);

  const rows = data?.workers || [];
  const working = rows.filter((w) => w.cars > 0);
  const top = working[0];
  const totalCommission = rows.reduce((s, w) => s + w.commission, 0);
  const distinctCars = Math.round(working.reduce((s, w) => s + w.car_share, 0)); // a shared car counts once
  const period = `${rs.range[0].format('YYYY-MM-DD')}_to_${rs.range[1].format('YYYY-MM-DD')}`;
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, cars: data?.byHour.find((x) => x.hour === h)?.cars || 0 }));

  const exportSummary = () => downloadCsv(`commission-summary_${period}.csv`,
    ['Worker', 'From', 'To', 'Cars', 'Days worked', 'Revenue credited (SAR)', 'Commission (SAR)'],
    [
      ...working.map((w) => [w.name, data.from, data.to, w.cars, w.days, w.revenue.toFixed(2), w.commission.toFixed(2)]),
      ['TOTAL (each car counted once)', data.from, data.to, distinctCars, '', r2(working.reduce((s, w) => s + w.revenue, 0)).toFixed(2), r2(totalCommission).toFixed(2)],
    ]);

  const exportDetail = async () => {
    try {
      const lines = await api(`/api/owner/performance/lines?${toQuery(rs.range)}`);
      downloadCsv(`commission-detail_${period}.csv`,
        ['Worker', 'Date', 'Time', 'Sale #', 'Services', 'Plate', 'Workers on car', 'Sale total (SAR)', 'Revenue share (SAR)', 'Commission (SAR)'],
        lines.map((l) => [l.worker, l.day, l.time, l.sale_id, l.items, l.plate, l.workers, Number(l.total).toFixed(2), l.revenue.toFixed(2), l.commission.toFixed(2)]));
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRange state={rs} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button disabled={!working.length}><Download />{t('Export CSV')}<ChevronDown className="opacity-70" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuItem onSelect={exportSummary}><FileSpreadsheet />{t('Commission summary (one row per worker)')}</DropdownMenuItem>
            <DropdownMenuItem onSelect={exportDetail}><Rows3 />{t('Detailed (one row per car)')}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="grain relative overflow-hidden border-ink bg-ink text-white">
          <div className="pointer-events-none absolute -end-16 -top-20 size-64 rounded-full bg-[radial-gradient(closest-side,rgb(226_89_25/0.6),rgb(110_54_25/0.25)_55%,transparent_75%)] blur-xl" />
          <CardContent className="relative py-5">
            <div className="flex items-center gap-2 text-sm text-white/70"><Trophy className="size-4 text-wax" />{t('Top performer')}</div>
            {data ? <div className="display mt-2 text-3xl font-bold">{top ? top.name : '—'}</div> : <Skeleton className="mt-2 h-9 w-32 bg-white/10" />}
            {top && <div className="num mt-1 text-sm text-white/60">{sar(top.revenue)} · {top.cars} {t('Cars')}</div>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-5">
            <div className="text-sm text-muted-foreground">{t('Total commission')}</div>
            {data ? <div className="num display mt-2 text-3xl font-bold">{sar(totalCommission)}</div> : <Skeleton className="mt-2 h-9 w-36" />}
            <div className="mt-1 text-sm text-muted-foreground">
              {data?.commission_split === 'full' ? t('Each worker gets the full commission') : t('Split between workers on the car')}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-5">
            <div className="text-sm text-muted-foreground">{t('Cars washed')}</div>
            {data ? <div className="num display mt-2 text-3xl font-bold">{distinctCars}</div> : <Skeleton className="mt-2 h-9 w-16" />}
            <div className="mt-1 text-sm text-muted-foreground">{t('{n} workers active', { n: working.length })}</div>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        {!data ? <div className="space-y-2 p-5"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          : rows.length === 0 ? <p className="p-10 text-center text-muted-foreground">{t('No worker data for these dates')}</p> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Worker')}</TableHead>
                <TableHead className="text-end">{t('Cars')}</TableHead>
                <TableHead className="text-end">{t('Revenue credited')}</TableHead>
                <TableHead className="text-end">{t('Commission')}</TableHead>
                <TableHead className="text-end">{t('Avg per car')}</TableHead>
                <TableHead className="text-end">{t('Days worked')}</TableHead>
                <TableHead className="text-end">{t('Cars / day')}</TableHead>
                <TableHead className="text-end">{t('Member cars')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((w, i) => (
                <TableRow key={w.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <span className={`grid size-8 place-items-center rounded-full text-xs font-semibold ${i === 0 && w.cars ? 'bg-wax-soft text-[#9a3d15] ring-1 ring-wax/50' : 'bg-muted text-muted-foreground'}`}>{w.name.slice(0, 2).toUpperCase()}</span>
                      <span className="font-medium">{w.name}</span>
                      {!w.active && <Badge variant="secondary">{t('Disabled')}</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="num text-end">{w.cars}</TableCell>
                  <TableCell className="num text-end">{sar(w.revenue)}</TableCell>
                  <TableCell className="num text-end font-semibold text-brand-ink">{sar(w.commission)}</TableCell>
                  <TableCell className="num text-end">{w.car_share ? sar(w.revenue / w.car_share) : '—'}</TableCell>
                  <TableCell className="num text-end">{w.days}</TableCell>
                  <TableCell className="num text-end">{w.cars_per_day.toFixed(1)}</TableCell>
                  <TableCell className="num text-end">{w.cars ? `${pct(w.member_cars / w.cars)}%` : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            {working.length > 1 && (
              <TableFooter>
                <TableRow>
                  <TableCell>{t('Total')}</TableCell>
                  <TableCell className="num text-end">{distinctCars}</TableCell>
                  <TableCell className="num text-end">{sar(working.reduce((s, w) => s + w.revenue, 0))}</TableCell>
                  <TableCell className="num text-end text-brand-ink">{sar(totalCommission)}</TableCell>
                  <TableCell colSpan={4} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        )}
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">
          {t('When several workers wash one car, its revenue is split equally between them. Commission per car is set on each service.')}
        </p>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t('Busiest hours')}</CardTitle></CardHeader>
        <CardContent>
          {data ? (
            <BarChartCard data={hours} xKey="hour" yKey="cars" height={200} xInterval={2}
              xFormat={(h) => `${h}:00`}
              tooltip={(p) => (<><div className="num text-xs text-muted-foreground">{p.hour}:00 – {p.hour + 1}:00</div><div className="num font-semibold">{p.cars} {t('Cars')}</div></>)} />
          ) : <Skeleton className="h-48" />}
        </CardContent>
      </Card>
    </div>
  );
}
