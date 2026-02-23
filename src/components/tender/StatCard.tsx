import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: string;
  variant?: 'default' | 'gold' | 'success' | 'info';
}

const variantStyles = {
  default: 'border-border',
  gold: 'border-accent/40 bg-accent/5',
  success: 'border-success/40 bg-success/5',
  info: 'border-info/40 bg-info/5',
};

const iconStyles = {
  default: 'bg-muted text-muted-foreground',
  gold: 'bg-gradient-gold text-accent-foreground shadow-glow-gold',
  success: 'bg-success/15 text-success',
  info: 'bg-info/15 text-info',
};

export function StatCard({ title, value, icon: Icon, trend, variant = 'default' }: StatCardProps) {
  return (
    <div className={cn(
      'glass-card rounded-2xl p-5 transition-all duration-300 hover:shadow-card-hover hover:-translate-y-0.5 animate-fade-in border',
      variantStyles[variant]
    )}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
          <p className="mt-2 font-display text-3xl font-bold tracking-tight text-card-foreground">{value}</p>
          {trend && (
            <p className="mt-1.5 text-xs font-semibold text-success">{trend}</p>
          )}
        </div>
        <div className={cn('rounded-xl p-3', iconStyles[variant])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
