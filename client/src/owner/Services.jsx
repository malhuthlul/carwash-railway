import { useEffect, useState } from 'react';
import { Plus, Star } from 'lucide-react';
import { toast } from 'sonner';
import { api, sar } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export default function Services() {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = () => api('/api/services?all=1').then(setRows);
  useEffect(() => { load(); }, []);

  const save = async () => {
    const body = { ...editing, price: Number(editing.price), commission: Number(editing.commission || 0), sort: Number(editing.sort || 0) };
    if (!body.name || Number.isNaN(body.price)) return toast.error(t('Name and price are required'));
    if (editing.id) await api(`/api/owner/services/${editing.id}`, { method: 'PUT', body });
    else await api('/api/owner/services', { method: 'POST', body });
    toast.success(t('Saved'));
    setEditing(null);
    load();
  };
  const set = (k) => (v) => setEditing((e) => ({ ...e, [k]: v?.target ? v.target.value : v }));

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button onClick={() => setEditing({ name: '', name_ar: '', price: '', commission: 0, earns_stamp: true, active: true, sort: rows.length + 1 })}><Plus />{t('Add service')}</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((s) => (
          <button key={s.id} onClick={() => setEditing({ ...s })}
            className={cn('group rounded-2xl border bg-card p-5 text-start shadow-raised transition-all hover:-translate-y-0.5 hover:shadow-lifted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40', !s.active && 'opacity-60')}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[17px] font-semibold">{s.name}</div>
                {s.name_ar && <div className="text-sm text-muted-foreground" dir="rtl">{s.name_ar}</div>}
              </div>
              <span className="num display text-lg font-bold text-brand-ink">{sar(s.price)}</span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed pt-3 text-xs">
              <Badge variant="info">{t('Commission')}: {sar(s.commission)}</Badge>
              {s.earns_stamp && <Badge variant="wax"><Star />{t('Earns stamp')}</Badge>}
              {!s.active && <Badge variant="secondary">{t('Hidden')}</Badge>}
              <span className="ms-auto text-muted-foreground">#{s.sort}</span>
            </div>
          </button>
        ))}
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? t('Edit service') : t('New service')}</DialogTitle></DialogHeader>
          {editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Name')}><Input value={editing.name} onChange={set('name')} /></Field>
              <Field label={t('Arabic name')}><Input dir="rtl" value={editing.name_ar || ''} onChange={set('name_ar')} /></Field>
              <Field label={t('Price (SAR)')}><Input type="number" min={0} step={5} value={editing.price} onChange={set('price')} /></Field>
              <Field label={t('Worker commission per car (SAR)')} hint={t('Paid to the worker(s) who washed the car.')}>
                <Input type="number" min={0} step={1} value={editing.commission} onChange={set('commission')} />
              </Field>
              <Field label={t('Order on cashier screen')}><Input type="number" min={0} className="w-24" value={editing.sort} onChange={set('sort')} /></Field>
              <div className="space-y-3 sm:pt-6">
                <label className="flex items-center justify-between gap-3 text-sm">{t('Earns a loyalty stamp')}<Switch checked={editing.earns_stamp} onCheckedChange={set('earns_stamp')} /></label>
                {editing.id && <label className="flex items-center justify-between gap-3 text-sm">{t('Show on menu')}<Switch checked={editing.active} onCheckedChange={set('active')} /></label>}
              </div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEditing(null)}>{t('Cancel')}</Button><Button onClick={save}>{t('Save')}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return <div className="space-y-2"><Label>{label}</Label>{children}{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>;
}
