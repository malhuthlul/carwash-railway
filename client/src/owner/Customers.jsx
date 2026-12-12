import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { Search, Gift, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { useSession } from '@/App.jsx';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function Customers() {
  const { t } = useI18n();
  const { me } = useSession();
  const need = me.settings.stamps_required;
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);

  const load = (s = search) => api(`/api/owner/customers?search=${encodeURIComponent(s)}`).then(setRows);
  useEffect(() => { load(''); }, []); // eslint-disable-line
  useEffect(() => { const id = setTimeout(() => load(search), 250); return () => clearTimeout(id); }, [search]); // eslint-disable-line

  const save = async () => {
    await api(`/api/owner/customers/${editing.id}`, { method: 'PUT', body: { name: editing.name, stamps: editing.stamps } });
    toast.success(t('Saved'));
    setEditing(null);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-10 ps-9" placeholder={t('Search phone or name')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <Card className="overflow-hidden">
        {!rows ? <div className="space-y-2 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-11" />)}</div> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Name')}</TableHead><TableHead>{t('Phone')}</TableHead><TableHead>{t('Stamps')}</TableHead>
                <TableHead className="text-end">{t('Visits')}</TableHead><TableHead className="text-end">{t('Spent')}</TableHead>
                <TableHead>{t('Last visit')}</TableHead><TableHead>{t('WhatsApp')}</TableHead><TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name || '—'}</TableCell>
                  <TableCell><span className="ltr num">{r.phone}</span></TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted shadow-well">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(r.stamps / need) * 100}%` }} />
                      </div>
                      <span className="num text-xs text-muted-foreground">{r.stamps}/{need}</span>
                      {r.open_rewards > 0 && <Badge variant="wax"><Gift />{t('{n} reward ready', { n: r.open_rewards })}</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="num text-end">{r.visits}</TableCell>
                  <TableCell className="num text-end">{sar(r.spent)}</TableCell>
                  <TableCell className="num">{r.last_visit ? dayjs(r.last_visit).format('D MMM YYYY') : '—'}</TableCell>
                  <TableCell>{r.opted_in ? <Badge variant="success">{t('opted in')}</Badge> : <Badge variant="secondary">{t('No')}</Badge>}</TableCell>
                  <TableCell className="text-end"><Button size="icon-sm" variant="ghost" onClick={() => setEditing({ ...r })} aria-label={t('Edit')}><Pencil /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle><span className="ltr">{editing?.phone}</span></DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-2"><Label>{t('Name')}</Label><Input value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
              <div className="space-y-2">
                <Label>{t('Stamps')}</Label>
                <Input type="number" min={0} max={need - 1} className="w-28" value={editing.stamps} onChange={(e) => setEditing({ ...editing, stamps: e.target.value })} />
                <DialogDescription>{t('Use this to fix mistakes, e.g. a wash where the cashier forgot the phone number.')}</DialogDescription>
              </div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEditing(null)}>{t('Cancel')}</Button><Button onClick={save}>{t('Save')}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
