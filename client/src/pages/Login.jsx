import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Delete, Crown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Button } from '@/components/ui/button';
import LangSwitch from '@/components/LangSwitch.jsx';
import Brand from '@/components/Brand.jsx';
import { cn } from '@/lib/utils';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'];
const initials = (n) => n.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

export default function Login({ onSignedIn }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [staff, setStaff] = useState([]);
  const [who, setWho] = useState(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  useEffect(() => { api('/api/staff/list').then(setStaff); }, []);

  const submit = async (value) => {
    setBusy(true);
    try {
      await api('/api/login', { method: 'POST', body: { staffId: who.id, pin: value } });
      navigate('/', { replace: true }); // owners land on the dashboard, cashiers on the till
      onSignedIn();
    } catch (e) {
      toast.error(e.message);
      setPin('');
      setShake(true);
      setTimeout(() => setShake(false), 400);
    } finally {
      setBusy(false);
    }
  };

  const press = (k) => {
    if (k === 'clear') return setPin('');
    if (k === 'back') return setPin((p) => p.slice(0, -1));
    setPin((p) => (p + k).slice(0, 8));
  };

  useEffect(() => {
    if (!who) return;
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('back');
      else if (e.key === 'Enter' && pin.length >= 4) submit(pin);
      else if (e.key === 'Escape') { setWho(null); setPin(''); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="relative min-h-screen overflow-hidden bg-ink text-white">
      {/* Soft light pooling from above, like a lit wash bay */}
      <div className="pointer-events-none absolute -top-1/3 left-1/2 h-[80vh] w-[120vw] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(14_143_168/0.35),transparent)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/30 to-transparent" />

      <header className="relative flex items-center justify-between px-6 py-5">
        <Brand name="Car Wash" className="text-white" />
        <LangSwitch tone="dark" />
      </header>

      <main className="relative grid place-items-center px-4 pb-16 pt-4">
        <div className="w-full max-w-sm rounded-[28px] bg-card p-6 text-foreground shadow-[0_2px_4px_rgb(0_0_0/0.2),0_30px_60px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/10">
          {!who ? (
            <>
              <h1 className="text-xl font-semibold tracking-tight">{t("Who's working?")}</h1>
              <div className="mt-5 flex flex-col gap-2.5">
                {staff.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setWho(s)}
                    className="group flex items-center gap-3 rounded-2xl border border-border/80 bg-card p-3 text-start shadow-raised transition-all hover:-translate-y-px hover:border-primary/40 hover:shadow-lifted focus-visible:ring-[3px] focus-visible:ring-ring/40 outline-none"
                  >
                    <span className={cn(
                      'grid size-11 shrink-0 place-items-center rounded-xl text-sm font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]',
                      s.role === 'owner' ? 'bg-gradient-to-b from-[#f0b552] to-[#d48a1f]' : 'bg-gradient-to-b from-[#16a3bd] to-[#0b7a8f]'
                    )}>
                      {initials(s.name)}
                    </span>
                    <span className="flex-1">
                      <span className="block font-medium">{s.name}</span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {s.role === 'owner' && <Crown className="size-3 text-wax" />}{t(s.role)}
                      </span>
                    </span>
                    <ArrowLeft className="size-4 rotate-180 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:rotate-0 rtl:group-hover:-translate-x-0.5" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <Button variant="ghost" size="sm" className="-ms-2" onClick={() => { setWho(null); setPin(''); }}>
                  <ArrowLeft className="flip-rtl" />{t('Back')}
                </Button>
              </div>
              <div className="mt-2 text-center">
                <div className="text-lg font-semibold">{who.name}</div>
                <div className="text-sm text-muted-foreground">{t('PIN')}</div>
              </div>

              <div className={cn('my-6 flex justify-center gap-3', shake && 'animate-[shake_0.35s]')} dir="ltr">
                {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                  <span key={i} className={cn(
                    'size-3.5 rounded-full transition-all',
                    i < pin.length ? 'scale-110 bg-primary shadow-[0_0_0_4px_rgb(14_143_168/0.15)]' : 'bg-muted shadow-well'
                  )} />
                ))}
              </div>

              {/* Keys sit on a recessed tray; each key has a visible bottom edge so it reads as pressable */}
              <div dir="ltr" className="grid grid-cols-3 gap-2.5 rounded-2xl bg-muted p-2.5 shadow-well">
                {KEYS.map((k) => (
                  <button
                    key={k}
                    onClick={() => press(k)}
                    aria-label={k === 'back' ? 'Delete' : k === 'clear' ? t('Clear') : k}
                    className="h-14 rounded-xl bg-card text-xl font-medium shadow-[0_1px_0_rgb(255_255_255)_inset,0_2px_0_#cbd6e2,0_3px_6px_-2px_rgb(16_42_67/0.2)] transition-all outline-none active:translate-y-[2px] active:shadow-[0_0_0_#cbd6e2] focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  >
                    {k === 'back' ? <Delete className="mx-auto size-5 text-muted-foreground" /> : k === 'clear' ? <span className="text-sm text-muted-foreground">{t('Clear')}</span> : k}
                  </button>
                ))}
              </div>

              <Button size="xl" className="mt-4 w-full" disabled={pin.length < 4 || busy} onClick={() => submit(pin)}>
                {busy && <Loader2 className="animate-spin" />}{t('Sign in')}
              </Button>
            </>
          )}
        </div>
      </main>
      <style>{`@keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}`}</style>
    </div>
  );
}
