import React from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Receipt,
  Users2,
  HandCoins,
  FileSpreadsheet,
  Bot,
  LineChart,
  PiggyBank,
  Sparkles,
  Bell,
  Settings,
  ChevronRight,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useNotificationsQuery, useCurrentUserQuery } from '@/hooks/useFinanceQueries';

interface SidebarProps {
  onItemClick?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onItemClick }) => {
  const navigate = useNavigate();
  const { data: currentUser } = useCurrentUserQuery();
  const { data: notifications } = useNotificationsQuery();
  const unreadCount = notifications?.filter((n) => !n.read).length || 0;

  const handleLogout = () => {
    localStorage.removeItem('kuber_access_token');
    navigate('/login');
  };

  const userInitials = currentUser?.full_name
    ? currentUser.full_name
        .split(' ')
        .map((n) => n[0])
        .filter(Boolean)
        .join('')
        .substring(0, 2)
        .toUpperCase()
    : 'U';

  const navItems = [
    { label: 'Dashboard', path: '/app/dashboard', icon: LayoutDashboard },
    { label: 'Transactions', path: '/app/transactions', icon: Receipt },
    { label: 'Social Ledger', path: '/app/ledger', icon: Users2 },
    { label: 'Lend & Borrow', path: '/app/lend-borrow', icon: HandCoins },
    { label: 'Bank Statements', path: '/app/bank-statements', icon: FileSpreadsheet },
    {
      label: 'AI Money Buddy',
      path: '/app/money-buddy',
      icon: Bot,
      badge: 'AI',
      badgeVariant: 'purple' as const,
    },
    { label: 'Analytics', path: '/app/analytics', icon: LineChart },
    { label: 'Budgets', path: '/app/budgets', icon: PiggyBank },
    { label: 'Smart Insights', path: '/app/insights', icon: Sparkles },
    {
      label: 'Notifications',
      path: '/app/notifications',
      icon: Bell,
      counter: unreadCount > 0 ? unreadCount : undefined,
    },
    { label: 'Settings', path: '/app/settings', icon: Settings },
  ];

  return (
    <aside className="flex h-full w-64 flex-col border-r border-slate-200/80 bg-white select-none">
      {/* Brand Header */}
      <div className="flex h-16 items-center px-6 border-b border-slate-100">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-blue-400 shadow-soft-sm transition-transform duration-200 group-hover:scale-105">
            <Sparkles className="h-4 w-4 text-blue-400" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-extrabold tracking-tight text-slate-900 leading-none">
              Kuber <span className="text-blue-600">AI</span>
            </span>
            <span className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 mt-0.5">
              Financial Suite
            </span>
          </div>
        </Link>
      </div>

      {/* Navigation Menu */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Main Navigation
        </div>
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onItemClick}
            className={({ isActive }) =>
              cn(
                'group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-all duration-150',
                isActive
                  ? 'bg-blue-50 text-blue-700 shadow-soft-sm font-bold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              )
            }
          >
            {({ isActive }) => (
              <>
                <div className="flex items-center gap-3">
                  <item.icon
                    className={cn(
                      'h-4 w-4 transition-colors',
                      isActive ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-600'
                    )}
                  />
                  <span>{item.label}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {item.badge && (
                    <Badge variant={item.badgeVariant || 'default'} className="text-[10px] py-0 px-1.5 h-4 font-bold">
                      {item.badge}
                    </Badge>
                  )}
                  {item.counter !== undefined && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                      {item.counter}
                    </span>
                  )}
                  {isActive && <ChevronRight className="h-3 w-3 text-blue-500" />}
                </div>
              </>
            )}
          </NavLink>
        ))}
      </div>

      {/* Security badge & User info footer */}
      <div className="border-t border-slate-100 p-3 space-y-2">
        <div className="rounded-xl bg-slate-50 p-2.5 flex items-center gap-2 border border-slate-100">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <div className="text-[10px] text-slate-500 leading-tight">
            <span className="font-semibold text-slate-700">Bank-Grade Session</span>
            <div className="text-slate-400 font-mono">TLS 1.3 • AES-256</div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl p-2 hover:bg-slate-50 transition-colors">
          <div className="flex items-center gap-2.5">
            <Avatar className="h-8 w-8">
              {currentUser?.avatar_url && <AvatarImage src={currentUser.avatar_url} alt={currentUser.full_name} />}
              <AvatarFallback className="bg-blue-600 text-white font-bold text-xs">{userInitials}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-800 leading-none">{currentUser?.full_name || 'Authenticated User'}</span>
              <span className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[100px]" title={currentUser?.email}>{currentUser?.email || 'user@kuber.ai'}</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};

