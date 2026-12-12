import { useEffect, useState } from 'react';
import { Plus, Crown, Droplets, MonitorSmartphone } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { Field } from './Services.jsx';

const ROLE_ICON = { owner: Crown, cashier: MonitorSmartphone, worker: Droplets };
const GROUPS = [['worker', 'Workers'], ['cashier', 'Cashier'], ['owner', 'owner']];

export default function Staff() {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = () => api('/api/owner/staff').then(setRows);
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing.name) return toast.error(t('Name'));
    if (editing.role !== 'worker' && editing.pin && !/^\d{4,8}$/.test(editing.pin)) return toast.error(t('PIN must be 4–8 digits'));
    try {
      if (editing.id) await api(`/api/owner/staff/${editing.id}`, { method: 'PUT', body: editing });
      else await api('/api/owner/staff', { method: 'POST', body: editing });
      toast.success(t('Saved'));
      setEditing(null);
      load();
    } catch (e) { toast.error(e.message); }
  };
  const set = (k) => (v) => setEditing((e) => ({ ...e, [k]: v?.target ? v.target.value : v }));

  return (
    <div className="space-y-6">
      <div className="flex justify-end"><Button onClick={() => setEditing({ name: '', role: 'worker', pin: '', active: true })}><Plus />{t('Add staff')}</Button></div>
      {GROUPS.map(([role, label]) => {
        const list = rows.filter((r) => r.role === role);
        if (!list.length) return null;
        const Icon = ROLE_ICON[role];
        return (
          <section key={role}>
            <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-muted-foreground"><Icon className="size-4" />{t(label)} <span className="num">({list.length})</span></h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.map((s) => (
                <button key={s.id} onClick={() => setEditing({ ...s, pin: '' })}
                  className={cn('flex items-center gap-3 rounded-2xl border bg-card p-4 text-start shadow-raised transition-all hover:-translate-y-0.5 hover:shadow-lifted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40', !s.active && 'opacity-55')}>
                  <span className={cn('grid size-11 place-items-center rounded-xl text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]',
                    role === 'owner' ? 'bg-gradient-to-b from-[#3a3632] to-[#171614]' : role === 'cashier' ? 'bg-gradient-to-b from-[#e5692f] to-[#c4501c]' : 'bg-gradient-to-b from-[#8a8480] to-[#5e5955]')}>
                    {s.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground">{t(s.role)}</span>
                  </span>
                  {!s.active && <Badge variant="secondary">{t('Disabled')}</Badge>}
                </button>
              ))}
            </div>
          </section>
        );
      })}

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editing?.id ? t('Edit staff') : t('New staff')}</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-4">
              <Field label={t('Name')}><Input value={editing.name} onChange={set('name')} autoFocus /></Field>
              <Field label={t('Role')}>
                <Select value={editing.role} onValueChange={set('role')}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="worker">{t('Worker (washer, no sign-in)')}</SelectItem>
                    <SelectItem value="cashier">{t('Cashier (till only)')}</SelectItem>
                    <SelectItem value="owner">{t('Owner (till + dashboard)')}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {editing.role !== 'worker' && (
                <Field label={editing.id ? t('New PIN (leave empty to keep)') : t('PIN')} hint={t('4–8 digits')}>
                  <Input type="password" inputMode="numeric" maxLength={8} dir="ltr" value={editing.pin} onChange={set('pin')} />
                </Field>
              )}
              {editing.id && <label className="flex items-center justify-between text-sm">{t('Active')}<Switch checked={editing.active} onCheckedChange={set('active')} /></label>}
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEditing(null)}>{t('Cancel')}</Button><Button onClick={save}>{t('Save')}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
