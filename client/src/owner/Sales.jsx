import { useEffect, useState, useCallback } from 'react';
import dayjs from 'dayjs';
import { Download, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { downloadCsv } from '@/csv.js';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import DateRange, { toQuery, useRange } from './DateRange.jsx';

const PAY = { cash: 'secondary', card: 'info', free: 'success' };

export default function Sales() {
  const { t, lang } = useI18n();
  const rs = useRange('today');
  const [rows, setRows] = useState(null);
  const [voiding, setVoiding] = useState(null);

  const load = useCallback(() => { setRows(null); api(`/api/owner/sales?${toQuery(rs.range)}`).then(setRows); }, [rs.range]);
  useEffect(() => { load(); }, [load]);

  const voidSale = async () => {
    try { await api(`/api/owner/sales/${voiding.id}/void`, { method: 'POST' }); toast.success(t('Sale voided')); setVoiding(null); load(); }
    catch (e) { toast.error(e.message); }
  };

  const exportCsv = () => downloadCsv(`sales_${rs.range[0].format('YYYY-MM-DD')}_to_${rs.range[1].format('YYYY-MM-DD')}.csv`,
    ['id', 'date', 'items', 'workers', 'customer', 'phone', 'plate', 'cashier', 'payment', 'subtotal', 'discount', 'total', 'voided'],
    rows.map((r) => [r.id, dayjs(r.created_at).locale('en').format('YYYY-MM-DD HH:mm'), r.items, r.workers, r.customer_name, r.phone, r.plate,
      r.staff_name, r.payment_method, r.subtotal, r.discount, r.total, r.voided_at ? 'yes' : '']));

  const live = (rows || []).filter((r) => !r.voided_at);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateRange state={rs} />
        <div className="flex items-center gap-3">
          {rows && <span className="num text-sm text-muted-foreground">{t('{n} sales · {amount}', { n: live.length, amount: sar(live.reduce((s, r) => s + r.total, 0)) })}</span>}
          <Button variant="outline" onClick={exportCsv} disabled={!rows?.length}><Download />{t('Export CSV')}</Button>
        </div>
      </div>
      <Card className="overflow-hidden">
        {!rows ? <div className="space-y-2 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}</div> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead><TableHead>{t('Time')}</TableHead><TableHead>{t('Items')}</TableHead><TableHead>{t('Workers')}</TableHead>
                <TableHead>{t('Customer')}</TableHead><TableHead>{t('Plate')}</TableHead><TableHead>{t('Cashier')}</TableHead>
                <TableHead>{t('Payment')}</TableHead><TableHead className="text-end">{t('Total')}</TableHead><TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={10} className="py-12 text-center text-muted-foreground">—</TableCell></TableRow>}
              {rows.map((r) => (
                <TableRow key={r.id} className={cn(r.voided_at && 'text-muted-foreground [&_td]:line-through [&_td:last-child]:no-underline')}>
                  <TableCell className="num text-muted-foreground">{r.id}</TableCell>
                  <TableCell className="num">{dayjs(r.created_at).format('D MMM, h:mm A')}</TableCell>
                  <TableCell className="max-w-56 truncate">{(lang === 'ar' && r.items_ar) || r.items}</TableCell>
                  <TableCell>{r.workers || '—'}</TableCell>
                  <TableCell>{r.phone ? <div className="leading-tight"><div>{r.customer_name || '—'}</div><div className="text-xs text-muted-foreground"><span className="ltr">{r.phone}</span></div></div> : '—'}</TableCell>
                  <TableCell>{r.plate || '—'}</TableCell>
                  <TableCell>{r.staff_name}</TableCell>
                  <TableCell><Badge variant={PAY[r.payment_method]}>{t(r.payment_method[0].toUpperCase() + r.payment_method.slice(1))}</Badge></TableCell>
                  <TableCell className="num text-end font-medium">
                    {sar(r.total)}
                    {r.discount > 0 && <div className="text-xs font-normal text-success">{t('reward −{amount}', { amount: sar(r.discount) })}</div>}
                  </TableCell>
                  <TableCell className="text-end">
                    {r.voided_at ? <Badge variant="secondary">{t('voided')}</Badge>
                      : <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setVoiding(r)}>{t('Void')}</Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={Boolean(voiding)} onOpenChange={(o) => !o && setVoiding(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mb-2 grid size-11 place-items-center rounded-full bg-destructive/10"><Ban className="size-5 text-destructive" /></div>
            <DialogTitle>{t('Void this sale?')} <span className="num text-muted-foreground">#{voiding?.id}</span></DialogTitle>
            <DialogDescription>{t("It's removed from reports. Any stamp it earned is taken back, and a reward it used becomes usable again.")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoiding(null)}>{t('Cancel')}</Button>
            <Button variant="destructive" onClick={voidSale}>{t('Void sale')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
