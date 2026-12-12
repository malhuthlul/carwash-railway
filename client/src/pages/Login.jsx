import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Delete, Crown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api';
import { useI18n } from '@/i18n.jsx';
import { Button } from '@/components/ui/button';
import LangSwitch from '@/components/LangSwitch.jsx';
import GlowLogo from '@/components/GlowLogo.jsx';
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
    <div className="grain relative min-h-screen overflow-hidden bg-ink text-ash">
      {/* The glow from the car mat: orange light bleeding in from the far edge */}
      <div className="pointer-events-none absolute -end-[25vw] top-[-20vh] h-[140vh] w-[70vw] rounded-full bg-[radial-gradient(closest-side,#e25919_0%,#b74518_38%,#6e3619_62%,transparent_80%)] opacity-90 blur-[60px]" />
      <div className="pointer-events-none absolute -end-[10vw] bottom-[-30vh] h-[70vh] w-[45vw] rounded-full bg-[radial-gradient(closest-side,rgb(226_89_25/0.7),transparent_75%)] blur-[50px]" />

      <div className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-6 py-10 lg:grid-cols-[1fr_400px]">
        <div className="flex flex-col gap-8">
          <div className="flex justify-between lg:justify-start"><LangSwitch tone="dark" /></div>
          <GlowLogo variant="full" className="w-full max-w-[520px] text-ash" />
          <div className="space-y-1">
            <p className="display text-xl font-semibold text-white">Car care and wash</p>
            <p className="w-fit text-lg text-ash/70" dir="rtl" lang="ar" style={{ fontFamily: '"Alexandria Variable"' }}>غسيل وعناية السيارات</p>
          </div>
        </div>

        <div className="w-full rounded-[28px] bg-card p-6 text-foreground shadow-[0_2px_4px_rgb(0_0_0/0.3),0_40px_80px_-24px_rgb(0_0_0/0.8)] ring-1 ring-white/10">
          {!who ? (
            <>
              <h1 className="display text-xl font-bold">{t("Who's working?")}</h1>
              <div className="mt-5 flex flex-col gap-2.5">
                {staff.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setWho(s)}
                    className="group flex items-center gap-3 rounded-2xl border border-border/80 bg-card p-3 text-start shadow-raised transition-all hover:-translate-y-px hover:border-brand/50 hover:shadow-lifted focus-visible:ring-[3px] focus-visible:ring-ring/40 outline-none"
                  >
                    <span className={cn(
                      'grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]',
                      s.role === 'owner' ? 'bg-gradient-to-b from-[#3a3632] to-[#171614]' : 'bg-gradient-to-b from-[#e5692f] to-[#c4501c]'
                    )}>
                      {initials(s.name)}
                    </span>
                    <span className="flex-1">
                      <span className="block font-medium">{s.name}</span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        {s.role === 'owner' && <Crown className="size-3 text-brand" />}{t(s.role)}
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
                <div className="display text-lg font-bold">{who.name}</div>
                <div className="text-sm text-muted-foreground">{t('PIN')}</div>
              </div>

              <div className={cn('my-6 flex justify-center gap-3', shake && 'animate-[shake_0.35s]')} dir="ltr">
                {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
                  <span key={i} className={cn(
                    'size-3.5 rounded-full transition-all',
                    i < pin.length ? 'scale-110 bg-brand shadow-[0_0_0_4px_rgb(220_95_38/0.18)]' : 'bg-muted shadow-well'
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
                    className="h-14 rounded-xl bg-card text-xl font-medium shadow-[0_1px_0_rgb(255_255_255)_inset,0_2px_0_#d6d1cf,0_3px_6px_-2px_rgb(23_22_20/0.2)] transition-all outline-none active:translate-y-[2px] active:shadow-[0_0_0_#d6d1cf] focus-visible:ring-[3px] focus-visible:ring-ring/40"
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
      </div>
      <style>{`@keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}`}</style>
    </div>
  );
}
