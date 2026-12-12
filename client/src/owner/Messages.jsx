import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { RefreshCw } from 'lucide-react';
import { api } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';
import WhatsAppCosts from './WhatsAppCosts.jsx';

function Bubble({ mine, children, image, meta, dir }) {
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div dir={dir} className={cn('max-w-[85%] overflow-hidden rounded-2xl text-sm shadow-[0_1px_1px_rgb(23_22_20/0.15)] sm:max-w-md',
        mine ? 'rounded-se-sm bg-[#d9fdd3]' : 'rounded-ss-sm bg-white')}>
        {image && <img src={image} alt="" loading="lazy" className="aspect-[5/3] w-full bg-ink object-cover" />}
        <div className="px-3.5 py-2.5 whitespace-pre-wrap [unicode-bidi:plaintext]">
          {children}
          {meta && <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-muted-foreground">{meta}</div>}
        </div>
      </div>
    </div>
  );
}

// WhatsApp-style *bold*
const fmt = (s) => String(s || '').split(/(\*[^*\n]+\*)/g).map((p, i) => (p.startsWith('*') && p.endsWith('*') ? <b key={i}>{p.slice(1, -1)}</b> : p));

export default function Messages() {
  const { t } = useI18n();
  const [tab, setTab] = useState('preview');
  return (
    <div className="space-y-5">
      <Segmented value={tab} onChange={setTab} options={[{ label: t('What customers get'), value: 'preview' }, { label: t('Message log'), value: 'log' }, { label: t('Costs'), value: 'costs' }]} className="[&_button]:h-9 [&_button]:px-4 [&_button]:text-sm" />
      {tab === 'preview' ? <Preview /> : tab === 'log' ? <Log /> : <WhatsAppCosts />}
    </div>
  );
}

function Preview() {
  const { t } = useI18n();
  const [lang, setLang] = useState('ar');
  const [list, setList] = useState([]);
  useEffect(() => { api(`/api/owner/whatsapp/preview?lang=${lang}`).then(setList); }, [lang]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">{t('Every automatic message, exactly as a customer receives it. Each customer gets their own language: the one they wrote to you in.')}</p>
        <Segmented value={lang} onChange={setLang} options={[{ label: 'عربي', value: 'ar' }, { label: 'EN', value: 'en' }]} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {list.map((m) => (
          <div key={m.kind} className="overflow-hidden rounded-2xl border bg-card shadow-raised">
            <div className="border-b px-4 py-3 text-sm font-semibold">{t(m.title)}</div>
            <div className="space-y-2.5 bg-[#e9e2d6] p-4">
              {m.incoming && <Bubble dir={lang === 'ar' ? 'rtl' : 'ltr'}>{m.incoming}</Bubble>}
              <Bubble mine image={m.image} dir={lang === 'ar' ? 'rtl' : 'ltr'}>{fmt(m.body)}</Bubble>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Log() {
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const load = () => api('/api/owner/messages').then(setRows);
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t('WhatsApp log (latest 300)')}</p>
        <Button variant="outline" size="sm" onClick={load}><RefreshCw />{t('Refresh')}</Button>
      </div>
      <div className="rounded-2xl bg-[#e9e2d6] p-4 shadow-well sm:p-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          {rows.length === 0 && <p className="py-10 text-center text-muted-foreground">—</p>}
          {rows.map((m) => (
            <div key={m.id}>
              <div className={cn('mb-1 flex items-center gap-2 px-1 text-xs text-muted-foreground', m.direction === 'out' && 'justify-end')}>
                <span className="font-medium text-foreground/80">{m.name || ''}</span><span className="ltr">{m.phone}</span>
                {m.campaign_id && <Badge variant="info">{t('Campaign')}</Badge>}
              </div>
              <Bubble mine={m.direction === 'out'} image={m.media_path}
                meta={<>
                  {m.status === 'failed' && <Badge variant="destructive" title={m.error}>{t('failed')}</Badge>}
                  {m.status === 'simulated' && <Badge variant="warning">{t('test mode')}</Badge>}
                  <span className="num">{dayjs(m.created_at).format('D MMM, h:mm A')}</span>
                </>}>
                {fmt(m.body)}
              </Bubble>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
