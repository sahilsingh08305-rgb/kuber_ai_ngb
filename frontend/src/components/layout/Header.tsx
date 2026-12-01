import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  Plus,
  Bell,
  Sparkles,
  Search,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDesignMode } from '@/context/DesignModeContext';
import { useNotificationsQuery, useCurrentUserQuery } from '@/hooks/useFinanceQueries';
import { CreateTransactionModal } from '@/features/transactions/CreateTransactionModal';

interface HeaderProps {
  onToggleMobileSidebar: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleMobileSidebar }) => {
  const navigate = useNavigate();
  const { isDesignMode, toggleDesignMode } = useDesignMode();
  const { data: currentUser } = useCurrentUserQuery();
  const { data: notifications } = useNotificationsQuery();
  const unreadCount = notifications?.filter((n) => !n.read).length || 0;
  const [transactionModalOpen, setTransactionModalOpen] = useState(false);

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

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 sm:px-6 backdrop-blur-md">
        {/* Left: Mobile Toggle & Search */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleMobileSidebar}
            className="md:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
            aria-label="Toggle Navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden sm:flex items-center relative w-64 md:w-80">
            <Search className="absolute left-3 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search transactions, friends, ledger..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>
        </div>

        {/* Right: Design Preview Toggle, Quick Action, Notifications, User */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Design Preview Switch Pill */}
          <button
            onClick={toggleDesignMode}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
              isDesignMode
                ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100/70 shadow-soft-sm'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
            title="Toggle between live FastAPI backend mode and isolated design fixtures"
          >
            <Sparkles className={`h-3.5 w-3.5 ${isDesignMode ? 'text-blue-600 fill-blue-500/20' : 'text-slate-400'}`} />
            <span className="hidden sm:inline">Design Preview:</span>
            <span className={isDesignMode ? 'font-bold text-blue-700' : 'text-slate-500'}>
              {isDesignMode ? 'ON' : 'OFF'}
            </span>
          </button>

          {/* Quick Action Button */}
          <Button
            size="sm"
            onClick={() => setTransactionModalOpen(true)}
            className="rounded-xl font-semibold shadow-soft-sm text-xs h-9 px-3.5 hidden sm:flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            <span>Add Transaction</span>
          </Button>

          {/* Notifications Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white shadow-sm ring-2 ring-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-2">
              <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-800">Notifications</span>
                <Link to="/app/notifications" className="text-[11px] font-semibold text-blue-600 hover:underline">
                  View all
                </Link>
              </div>
              <div className="py-2 space-y-1">
                {notifications && notifications.length > 0 ? (
                  notifications.slice(0, 3).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-lg p-2 hover:bg-slate-50 transition-colors text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>{item.title}</span>
                        {!item.read && <span className="h-1.5 w-1.5 rounded-full bg-blue-600"></span>}
                      </div>
                      <p className="text-slate-500 text-[11px] line-clamp-2">{item.message}</p>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center text-xs text-slate-400">No new notifications</div>
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* User Profile Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-xl p-1 hover:bg-slate-100 transition-colors focus:outline-none">
                <Avatar className="h-8 w-8">
                  {currentUser?.avatar_url && <AvatarImage src={currentUser.avatar_url} alt={currentUser.full_name} />}
                  <AvatarFallback className="bg-slate-900 text-white font-bold text-xs">{userInitials}</AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1.5">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-xs font-bold text-slate-900">{currentUser?.full_name || 'Authenticated User'}</p>
                  <p className="text-[11px] text-slate-500 truncate max-w-[200px]">{currentUser?.email || 'user@kuber.ai'}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/app/settings" className="cursor-pointer">
                  Account Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/app/budgets" className="cursor-pointer">
                  Budget Controls
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a
                  href="http://localhost:8000/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="cursor-pointer flex items-center justify-between"
                >
                  <span>FastAPI Swagger</span>
                  <ExternalLink className="h-3 w-3 text-slate-400" />
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleLogout}
                className="cursor-pointer text-rose-600 font-medium focus:text-rose-600 focus:bg-rose-50"
              >
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Quick Add Transaction Modal */}
      <CreateTransactionModal
        open={transactionModalOpen}
        onOpenChange={setTransactionModalOpen}
      />
    </>
  );
};
