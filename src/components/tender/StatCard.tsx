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
  gold: 'border-l-4 border-l-accent',
  success: 'border-l-4 border-l-success',
  info: 'border-l-4 border-l-info',
};

export function StatCard({ title, value, icon: Icon, trend, variant = 'default' }: StatCardProps) {
  return (
    <div className={cn(
      'bg-card rounded-lg p-5 shadow-card transition-shadow hover:shadow-card-hover',
      variantStyles[variant]
    )}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight text-card-foreground">{value}</p>
          {trend && (
            <p className="mt-1 text-xs font-medium text-success">{trend}</p>
          )}
        </div>
        <div className="rounded-lg bg-muted p-2.5">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </div>
      </div>
    </div>
  );
}
