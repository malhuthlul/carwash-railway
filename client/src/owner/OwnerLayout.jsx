import { useState } from 'react';
import { Routes, Route, useNavigate, useLocation, Navigate, NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Trophy, Receipt, Users, Sparkles, IdCard, MessageCircle, Settings as SettingsIcon, LogOut, MonitorSmartphone, Menu, Megaphone,
} from 'lucide-react';
import { useSession } from '@/App.jsx';
import { useI18n } from '@/i18n.jsx';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import LangSwitch from '@/components/LangSwitch.jsx';
import Brand from '@/components/Brand.jsx';
import { cn } from '@/lib/utils';
import Dashboard from './Dashboard.jsx';
import Performance from './Performance.jsx';
import Sales from './Sales.jsx';
import Customers from './Customers.jsx';
import Services from './Services.jsx';
import Staff from './Staff.jsx';
import Messages from './Messages.jsx';
import Campaigns from './Campaigns.jsx';
import Settings from './Settings.jsx';

const NAV = [
  { to: '/owner', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/owner/performance', icon: Trophy, label: 'Staff performance' },
  { to: '/owner/sales', icon: Receipt, label: 'Sales' },
  { to: '/owner/customers', icon: Users, label: 'Customers' },
  { to: '/owner/services', icon: Sparkles, label: 'Services' },
  { to: '/owner/staff', icon: IdCard, label: 'Staff' },
  { to: '/owner/campaigns', icon: Megaphone, label: 'Campaigns' },
  { to: '/owner/whatsapp', icon: MessageCircle, label: 'WhatsApp' },
  { to: '/owner/settings', icon: SettingsIcon, label: 'Settings' },
];

function SideNav({ onNavigate }) {
  const { me, logout } = useSession();
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <div className="grain relative flex h-full flex-col overflow-hidden bg-ink text-white">
      <div className="pointer-events-none absolute -bottom-32 -start-24 size-80 rounded-full bg-[radial-gradient(closest-side,rgb(226_89_25/0.45),transparent_75%)] blur-2xl" />
      <div className="relative px-5 pt-6 pb-5"><Brand className="h-[18px] text-ash" /></div>
      <nav className="relative flex-1 space-y-0.5 px-3">
        {NAV.map(({ to, icon: Icon, label, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate}
            className={({ isActive }) => cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/40',
              isActive ? 'bg-white/[0.08] font-medium text-white shadow-[inset_2px_0_0_var(--brand)] rtl:shadow-[inset_-2px_0_0_var(--brand)]' : 'text-white/60 hover:bg-white/5 hover:text-white'
            )}>
            {({ isActive }) => (<><Icon className={cn('size-[18px]', isActive && 'text-[#f08a55]')} />{t(label)}</>)}
          </NavLink>
        ))}
      </nav>
      <div className="relative space-y-3 p-3">
        <button onClick={() => { onNavigate?.(); navigate('/cashier'); }}
          className="flex w-full items-center gap-3 rounded-xl bg-gradient-to-b from-[#e5692f] to-[#c4501c] px-3 py-2.5 text-sm font-medium shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_16px_-6px_rgb(220_95_38/0.8)] hover:brightness-110">
          <MonitorSmartphone className="size-[18px]" />{t('Open cashier')}
        </button>
        <div className="flex items-center gap-3 rounded-xl px-3 py-2">
          <div className="grid size-8 place-items-center rounded-full bg-white/10 text-xs font-semibold">{me.name.slice(0, 2).toUpperCase()}</div>
          <div className="min-w-0 flex-1"><div className="truncate text-sm">{me.name}</div><div className="text-xs text-white/50">{t('owner')}</div></div>
          <button onClick={logout} className="rounded-md p-1.5 text-white/60 hover:bg-white/10 hover:text-white" aria-label={t('Sign out')}><LogOut className="flip-rtl size-4" /></button>
        </div>
      </div>
    </div>
  );
}

export default function OwnerLayout() {
  const { me } = useSession();
  const { t, dir } = useI18n();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const current = NAV.find((n) => (n.end ? pathname.replace(/\/$/, '') === n.to : pathname.startsWith(n.to)));

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block"><SideNav /></aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="start" className="w-72 border-0 p-0 sm:max-w-72" dir={dir}><SideNav onNavigate={() => setOpen(false)} /></SheetContent>
      </Sheet>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/85 px-5 backdrop-blur lg:px-8">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Menu"><Menu /></Button>
          <h1 className="display text-lg font-bold">{current ? t(current.label) : ''}</h1>
          <div className="flex-1" />
          {!me.whatsapp && <Badge variant="warning" className="hidden sm:inline-flex">{t('WhatsApp: test mode')}</Badge>}
          <LangSwitch />
        </header>
        <main className="mx-auto max-w-[1400px] p-5 lg:p-8">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="performance" element={<Performance />} />
            <Route path="sales" element={<Sales />} />
            <Route path="customers" element={<Customers />} />
            <Route path="services" element={<Services />} />
            <Route path="staff" element={<Staff />} />
            <Route path="campaigns" element={<Campaigns />} />
            <Route path="whatsapp" element={<Messages />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/owner" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
