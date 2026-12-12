import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, Copy, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { useSession } from '@/App.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Field } from './Services.jsx';

export default function Settings() {
  const { t } = useI18n();
  const { refresh } = useSession();
  const [s, setS] = useState(null);
  const qrRef = useRef(null);

  useEffect(() => { api('/api/owner/settings').then(setS); }, []);
  const set = (k) => (v) => setS((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));

  const save = async (e) => {
    e.preventDefault();
    await api('/api/owner/settings', { method: 'PUT', body: s });
    toast.success(t('Settings saved'));
    refresh();
  };

  const link = s?.whatsapp_number ? `https://wa.me/${s.whatsapp_number}?text=${encodeURIComponent(s.checkin_text)}` : null;
  const downloadQr = () => {
    const canvas = qrRef.current?.querySelector('canvas');
    if (canvas) Object.assign(document.createElement('a'), { href: canvas.toDataURL(), download: 'whatsapp-checkin-qr.png' }).click();
  };

  if (!s) return null;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHeader><CardTitle>{t('Business & loyalty')}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-5">
            <Field label={t('Business name')}><Input value={s.business_name} onChange={set('business_name')} required /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t('Washes to earn a reward')} hint={t('e.g. 6 means the 7th visit can be free.')}>
                <Input type="number" min={2} max={20} className="w-28" value={s.stamps_required} onChange={set('stamps_required')} />
              </Field>
              <Field label={t('Reward value (SAR)')} hint={t('The most a reward takes off a bill. Set it to your cheapest wash price.')}>
                <Input type="number" min={0} step={5} className="w-28" value={s.reward_value} onChange={set('reward_value')} />
              </Field>
            </div>
            <Field label={t('Reward name')}><Input value={s.reward_name} onChange={set('reward_name')} required /></Field>
            <Field label={t('When 2 or more workers wash one car')}>
              <RadioGroup value={s.commission_split} onValueChange={set('commission_split')} className="mt-1">
                <label className="flex items-center gap-2.5 text-sm"><RadioGroupItem value="split" />{t('Split the commission between them')}</label>
                <label className="flex items-center gap-2.5 text-sm"><RadioGroupItem value="full" />{t('Each worker gets the full commission')}</label>
              </RadioGroup>
            </Field>
            <Button type="submit">{t('Save')}</Button>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader><CardTitle>{t('WhatsApp check-in QR')}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {!s.whatsapp_enabled && (
            <div className="flex gap-3 rounded-xl bg-[#fff4e0] p-3 text-sm text-[#7a4a08] ring-1 ring-wax/40">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <div><div className="font-medium">{t("Twilio isn't connected")}</div><div className="opacity-80">{t('Messages are saved in the WhatsApp log but not sent. Add the Twilio variables in Railway to go live.')}</div></div>
            </div>
          )}
          {link ? (
            <>
              {/* The printed card, previewed as a lifted sheet */}
              <div className="mx-auto w-fit rounded-2xl bg-white p-5 shadow-lifted ring-1 ring-border" ref={qrRef}>
                <QRCodeCanvas value={link} size={200} level="M" marginSize={0} fgColor="#102A43" />
                <div className="mt-3 text-center text-sm font-semibold">{s.business_name}</div>
              </div>
              <p className="text-center text-sm text-muted-foreground">{t('Print this at the counter. Customers scan it, press send, and they show up on the cashier screen.')}</p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => { navigator.clipboard.writeText(link); toast.success(t('Link copied')); }}><Copy />{t('Copy link')}</Button>
                <Button className="flex-1" onClick={downloadQr}><Download />{t('Download QR')}</Button>
              </div>
            </>
          ) : <p className="text-sm text-muted-foreground">{t('Set TWILIO_WHATSAPP_FROM to generate the QR code.')}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
