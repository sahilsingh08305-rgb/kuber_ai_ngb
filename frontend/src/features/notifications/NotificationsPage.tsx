import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Calendar,
  AlertTriangle,
  Users2,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import {
  useNotificationsQuery,
  useMarkNotificationAsReadMutation,
} from '@/hooks/useFinanceQueries';
import { NotificationType } from '@/types';
import { formatDate } from '@/lib/utils';

export const NotificationsPage: React.FC = () => {
  const [filterType, setFilterType] = useState<string>('all');
  const { data: notifications, isLoading, isError, error } = useNotificationsQuery();
  const markAsReadMutation = useMarkNotificationAsReadMutation();

  const allNotifications = notifications || [];

  const filtered = allNotifications.filter((n) => {
    if (filterType === 'all') return true;
    if (filterType === 'unread') return !n.read;
    return n.type === filterType;
  });

  const getNotificationIcon = (type: NotificationType) => {
    switch (type) {
      case 'due_date':
        return <Calendar className="h-4 w-4 text-blue-600" />;
      case 'budget_alert':
        return <AlertTriangle className="h-4 w-4 text-amber-600" />;
      case 'ledger_activity':
        return <Users2 className="h-4 w-4 text-purple-600" />;
      default:
        return <Bell className="h-4 w-4 text-slate-600" />;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Notifications & Alerts
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Real-time due-date reminders, budget warnings, and social ledger alerts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              allNotifications.forEach((n) => {
                if (!n.read) markAsReadMutation.mutate(n.id);
              });
            }}
            className="rounded-xl text-xs h-9"
          >
            <CheckCheck className="h-4 w-4 mr-1.5" />
            Mark All as Read
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { label: 'All', value: 'all' },
          { label: 'Unread', value: 'unread' },
          { label: 'Due Dates', value: 'due_date' },
          { label: 'Budget Alerts', value: 'budget_alert' },
          { label: 'System & Security', value: 'system' },
        ].map((tab) => (
          <button
            key={tab.value}
            onClick={() => setFilterType(tab.value)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              filterType === tab.value
                ? 'bg-slate-900 text-white shadow-soft-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notifications List */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  onClick={() => !item.read && markAsReadMutation.mutate(item.id)}
                  className={`p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors cursor-pointer ${
                    !item.read ? 'bg-blue-50/40 hover:bg-blue-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-100 flex items-center justify-center mt-0.5">
                      {getNotificationIcon(item.type)}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-800">{item.title}</h4>
                        {!item.read && (
                          <span className="h-2 w-2 rounded-full bg-blue-600" title="Unread" />
                        )}
                        <Badge variant="outline" className="text-[10px] uppercase font-mono py-0">
                          {item.type.replace('_', ' ')}
                        </Badge>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">{item.message}</p>

                      <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400">
                        <span>{formatDate(item.created_at, true)}</span>
                        {item.action_url && (
                          <Link
                            to={item.action_url}
                            className="font-bold text-blue-600 hover:underline flex items-center gap-0.5"
                          >
                            View details <ArrowRight className="h-3 w-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-10">
              <EmptyState
                icon={Bell}
                title="No notifications in this view"
                description="You're completely caught up. All due dates and budget alerts will appear here."
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
