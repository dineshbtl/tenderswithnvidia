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
      <div className="flex h-14 items-center justify-between bg-gradient-navy px-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-gold">
            <Shield className="h-4 w-4 text-navy" />
          </div>
          <span className="text-sm font-bold text-primary-foreground">BTL Tenders</span>
        </div>
        <button onClick={() => setOpen(!open)} className="text-primary-foreground">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav className="border-b border-border bg-card px-4 py-2 space-y-1">
          {links.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setOpen(false)}
              className={({ isActive }) => cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                isActive ? 'bg-muted text-foreground' : 'text-muted-foreground'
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
