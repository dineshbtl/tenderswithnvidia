import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Globe, Settings, FileText, Shield } from 'lucide-react';
import { cn } from '@/lib/utils';

const links = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/sources', icon: Globe, label: 'Sources' },
  { to: '/keywords', icon: Settings, label: 'Keywords' },
];

export function AppSidebar() {
  return (
    <aside className="hidden w-64 flex-shrink-0 bg-gradient-navy lg:flex lg:flex-col">
      <div className="flex h-16 items-center gap-3 px-6 border-b border-sidebar-border">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-gold">
          <Shield className="h-5 w-5 text-navy" />
        </div>
        <div>
          <h1 className="text-sm font-bold text-sidebar-foreground">BTL Tenders</h1>
          <p className="text-[10px] font-mono text-sidebar-foreground/60 uppercase tracking-widest">Aggregator</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              isActive
                ? 'bg-sidebar-accent text-sidebar-primary'
                : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-sidebar-border px-4 py-4">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-success animate-pulse" />
          <span className="text-xs text-sidebar-foreground/60 font-mono">30 sources active</span>
        </div>
      </div>
    </aside>
  );
}
