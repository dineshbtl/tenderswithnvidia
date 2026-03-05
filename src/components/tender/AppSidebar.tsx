import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Globe, Settings, Shield, Zap, FileSliders, Building2, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';

const links = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/sources', icon: Globe, label: 'Sources' },
  { to: '/keywords', icon: Settings, label: 'Keywords' },
  { to: '/tenders', icon: FileSliders, label: 'Tenders' },
  { to: '/create', icon: Settings, label: 'Create Tender' },
  { to: '/import', icon: Upload, label: 'Import from PDF' },
  { to: '/company', icon: Building2, label: 'Company Profile' },
];

export function AppSidebar() {
  return (
    <aside className="hidden w-[270px] flex-shrink-0 bg-gradient-navy lg:flex lg:flex-col">
      <div className="flex h-[72px] items-center gap-3 px-6 border-b border-sidebar-border">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-gold shadow-glow-gold">
          <Shield className="h-5 w-5 text-accent-foreground" />
        </div>
        <div>
          <h1 className="font-display text-sm font-bold text-sidebar-foreground tracking-wide">BTL Tenders</h1>
          <p className="text-[10px] font-mono text-sidebar-foreground/50 uppercase tracking-[0.2em]">Aggregator</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-5">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => cn(
              'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-200',
              isActive
                ? 'bg-sidebar-accent text-sidebar-primary shadow-sm'
                : 'text-sidebar-foreground/60 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground'
            )}
          >
            <Icon className="h-[18px] w-[18px]" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-sidebar-border px-5 py-5">
        <div className="flex items-center gap-2.5 rounded-xl bg-sidebar-accent/60 px-4 py-3">
          <Zap className="h-4 w-4 text-accent" />
          <div>
            <p className="text-xs font-semibold text-sidebar-foreground/80">30 Sources Live</p>
            <p className="text-[10px] font-mono text-sidebar-foreground/40">Last sync 2m ago</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
