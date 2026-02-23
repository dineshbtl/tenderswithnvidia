import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu, X, Shield, LayoutDashboard, Globe, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

const links = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/sources', icon: Globe, label: 'Sources' },
  { to: '/keywords', icon: Settings, label: 'Keywords' },
];

export function MobileHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="lg:hidden">
      <div className="flex h-16 items-center justify-between bg-gradient-navy px-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-gold shadow-glow-gold">
            <Shield className="h-4 w-4 text-accent-foreground" />
          </div>
          <span className="font-display text-sm font-bold text-primary-foreground">BTL Tenders</span>
        </div>
        <button onClick={() => setOpen(!open)} className="text-primary-foreground rounded-xl p-2 hover:bg-sidebar-accent/40 transition-colors">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav className="border-b border-border bg-card px-4 py-3 space-y-1 animate-fade-in">
          {links.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setOpen(false)}
              className={({ isActive }) => cn(
                'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all',
                isActive ? 'bg-accent/10 text-accent-foreground' : 'text-muted-foreground hover:bg-muted'
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
