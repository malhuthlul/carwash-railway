import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { RefreshCw } from 'lucide-react';
import { api } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/** Messages shown as a conversation log: customer bubbles on one side, ours on the other. */
export default function Messages() {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const load = () => api('/api/owner/messages').then(setRows);
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t('WhatsApp log (latest 300)')}</p>
        <Button variant="outline" size="sm" onClick={load}><RefreshCw />{t('Refresh')}</Button>
      </div>
      <Card className="bg-[#e9efe7] p-4 sm:p-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          {rows.length === 0 && <p className="py-10 text-center text-muted-foreground">—</p>}
          {rows.map((m) => {
            const inbound = m.direction === 'in';
            return (
              <div key={m.id} className={cn('flex flex-col', inbound ? 'items-start' : 'items-end')}>
                <div className="mb-1 flex items-center gap-2 px-1 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground/80">{m.name || ''}</span><span className="ltr">{m.phone}</span>
                </div>
                <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap shadow-[0_1px_1px_rgb(16_42_67/0.12)] [unicode-bidi:plaintext]',
                  inbound ? 'rounded-ss-sm bg-white' : 'rounded-se-sm bg-[#d9fdd3]')}>
                  {m.body}
                  <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-muted-foreground">
                    {m.status === 'failed' && <Badge variant="destructive" title={m.error}>{t('failed')}</Badge>}
                    {m.status === 'simulated' && <Badge variant="warning">{t('test mode')}</Badge>}
                    <span className="num">{dayjs(m.created_at).format('D MMM, h:mm A')}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
