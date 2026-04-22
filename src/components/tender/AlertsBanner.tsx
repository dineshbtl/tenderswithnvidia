import { AlertTriangle, Clock, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';

/** Min fields for library-based alerts (no mock portal tenders). */
export interface LibraryAlertTender {
  id: string;
  title: string;
  bid_end_date: string | null;
  created_at?: string | null;
  status: string | null;
}

interface AlertsBannerProps {
  tenders: LibraryAlertTender[];
}

export function AlertsBanner({ tenders }: AlertsBannerProps) {
  const [dismissed, setDismissed] = useState<string[]>([]);

  const urgentTenders = tenders.filter((t) => {
    if (!t.bid_end_date || (t.status ?? "").toLowerCase() === "junk") return false;
    const closing = new Date(t.bid_end_date);
    const daysLeft = Math.ceil((closing.getTime() - Date.now()) / 86400000);
    return daysLeft >= 0 && daysLeft <= 3;
  });

  const newToday = tenders.filter((t) => {
    const raw = t.created_at;
    if (!raw) return false;
    const pub = new Date(raw);
    const today = new Date();
    return pub.toDateString() === today.toDateString();
  });

  const alerts = [
    ...(urgentTenders.length > 0 && !dismissed.includes('urgent')
      ? [{
          id: 'urgent',
          icon: AlertTriangle,
          title: `${urgentTenders.length} tender${urgentTenders.length > 1 ? 's' : ''} closing within 3 days!`,
          description: urgentTenders.slice(0, 2).map(t => t.title.slice(0, 50)).join(' · '),
          variant: 'destructive' as const,
        }]
      : []),
    ...(newToday.length > 0 && !dismissed.includes('new')
      ? [{
          id: 'new',
          icon: TrendingUp,
          title: `${newToday.length} new tender${newToday.length > 1 ? 's' : ''} published today`,
          description: 'Check the latest opportunities from your tracked sources',
          variant: 'info' as const,
        }]
      : []),
  ];

  if (alerts.length === 0) return null;

  const variantStyles = {
    destructive: 'bg-destructive/8 border-destructive/20 text-destructive',
    info: 'bg-info/8 border-info/20 text-info',
  };

  return (
    <div className="space-y-3 animate-fade-in">
      {alerts.map(alert => (
        <div
          key={alert.id}
          className={`flex items-start gap-3 rounded-2xl border p-4 ${variantStyles[alert.variant]}`}
        >
          <alert.icon className="h-5 w-5 mt-0.5 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">{alert.title}</p>
            <p className="text-xs opacity-70 mt-0.5 truncate">{alert.description}</p>
          </div>
          <button
            onClick={() => setDismissed(prev => [...prev, alert.id])}
            className="rounded-lg p-1 opacity-50 hover:opacity-100 transition-opacity"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
