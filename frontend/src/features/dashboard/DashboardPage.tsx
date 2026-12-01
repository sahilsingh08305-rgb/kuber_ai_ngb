import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  HandCoins,
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  Users2,
  FileSpreadsheet,
  Bot,
  Calendar,
  PiggyBank,
  ChevronRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import { EmptyState } from '@/components/common/EmptyState';
import { useDashboardQuery, useCurrentUserQuery } from '@/hooks/useFinanceQueries';
import { formatCurrency, formatDate } from '@/lib/utils';
import { CreateTransactionModal } from '@/features/transactions/CreateTransactionModal';

export const DashboardPage: React.FC = () => {
  const { data: currentUser } = useCurrentUserQuery();
  const { data, isLoading, isError, error } = useDashboardQuery();
  const [transactionModalOpen, setTransactionModalOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  const summary = data?.summary;
  const recentTransactions = data?.recent_transactions || [];
  const monthlyOverview = data?.monthly_overview || [];
  const upcomingDues = data?.upcoming_dues || [];
  const activeBudgets = data?.active_budgets || [];

  // Dynamic Month-over-Month calculation
  const currentMonthPoint = monthlyOverview.length >= 1 ? monthlyOverview[monthlyOverview.length - 1] : null;
  const prevMonthPoint = monthlyOverview.length >= 2 ? monthlyOverview[monthlyOverview.length - 2] : null;

  const prevHasActivity =
    prevMonthPoint != null &&
    (Number(prevMonthPoint.income) > 0 ||
      Number(prevMonthPoint.expenses) > 0 ||
      Number(prevMonthPoint.lent) > 0 ||
      Number(prevMonthPoint.borrowed) > 0);
  const currHasActivity =
    currentMonthPoint != null &&
    (Number(currentMonthPoint.income) > 0 ||
      Number(currentMonthPoint.expenses) > 0 ||
      Number(currentMonthPoint.lent) > 0 ||
      Number(currentMonthPoint.borrowed) > 0);

  let growthPct: number | null = null;
  if (prevHasActivity && currHasActivity && prevMonthPoint && currentMonthPoint) {
    const prevSavings = Number(prevMonthPoint.savings);
    const currSavings = Number(currentMonthPoint.savings);
    if (prevSavings !== 0) {
      growthPct = ((currSavings - prevSavings) / Math.abs(prevSavings)) * 100;
    } else if (Number(prevMonthPoint.income) !== 0) {
      growthPct = ((Number(currentMonthPoint.income) - Number(prevMonthPoint.income)) / Number(prevMonthPoint.income)) * 100;
    }
  }

  const hasChartData = monthlyOverview.some(
    (m) => Number(m.income) > 0 || Number(m.expenses) > 0 || Number(m.lent) > 0 || Number(m.borrowed) > 0
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Backend / Preview Mode Status Notice */}
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {currentUser?.full_name ? `Welcome back, ${currentUser.full_name}` : 'Financial Dashboard'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Real-time financial status, social ledgers, and cash flow intelligence
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            onClick={() => setTransactionModalOpen(true)}
            size="sm"
            className="rounded-xl shadow-soft font-semibold text-xs h-10 px-4"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Add Transaction
          </Button>
        </div>
      </div>

      {/* Top Key Metrics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Balance */}
        <Card hoverEffect className="relative overflow-hidden border-blue-100/80 bg-gradient-to-br from-white to-blue-50/30">
          <div className="p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Total Balance
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Wallet className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                {summary ? formatCurrency(summary.total_balance, summary.currency) : '—'}
              </h3>
              {growthPct !== null ? (
                <p
                  className={`mt-1 text-xs font-semibold flex items-center gap-1 ${
                    growthPct >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {growthPct >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                  <span>{growthPct >= 0 ? `+${growthPct.toFixed(1)}%` : `${growthPct.toFixed(1)}%`} from last month</span>
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-400 font-medium">
                  No previous month data
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Total Income */}
        <Card hoverEffect>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Total Inflow
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ArrowDownLeft className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-emerald-600">
                {summary ? formatCurrency(summary.total_income, summary.currency) : '—'}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Savings Rate:{' '}
                <span className="font-bold text-slate-700">
                  {summary ? `${summary.savings_rate}%` : '—'}
                </span>
              </p>
            </div>
          </div>
        </Card>

        {/* Money Lent (Receivables) */}
        <Card hoverEffect>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Money Lent (Receivables)
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <HandCoins className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-blue-600">
                {summary ? formatCurrency(summary.money_lent, summary.currency) : '—'}
              </h3>
              <p className="mt-1 text-xs text-blue-600/80 font-medium">
                Pending repayment from contacts
              </p>
            </div>
          </div>
        </Card>

        {/* Money Borrowed (Payables) */}
        <Card hoverEffect>
          <div className="p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Money Borrowed (Payables)
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <ArrowUpRight className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-amber-600">
                {summary ? formatCurrency(summary.money_borrowed, summary.currency) : '—'}
              </h3>
              <p className="mt-1 text-xs text-amber-700/80 font-medium">
                Due to friends / family
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Actions Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-soft-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Quick Actions
          </span>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTransactionModalOpen(true)}
              className="rounded-xl text-xs h-9 flex-1 sm:flex-initial"
            >
              <Plus className="h-3.5 w-3.5 mr-1 text-blue-600" />
              Add Expense
            </Button>
            <Link to="/app/ledger" className="flex-1 sm:flex-initial">
              <Button variant="outline" size="sm" className="rounded-xl text-xs h-9 w-full">
                <Users2 className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                Settle Contact
              </Button>
            </Link>
            <Link to="/app/lend-borrow" className="flex-1 sm:flex-initial">
              <Button variant="outline" size="sm" className="rounded-xl text-xs h-9 w-full">
                <HandCoins className="h-3.5 w-3.5 mr-1 text-amber-600" />
                Record Loan
              </Button>
            </Link>
            <Link to="/app/bank-statements" className="flex-1 sm:flex-initial">
              <Button variant="outline" size="sm" className="rounded-xl text-xs h-9 w-full">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-purple-600" />
                Upload PDF
              </Button>
            </Link>
            <Link to="/app/money-buddy" className="flex-1 sm:flex-initial">
              <Button variant="navy" size="sm" className="rounded-xl text-xs h-9 w-full font-bold">
                <Bot className="h-3.5 w-3.5 mr-1 text-blue-400" />
                Ask Buddy
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Main Charts & Overview Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Monthly Cash Flow Overview Chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base sm:text-lg">Monthly Cash Flow Overview</CardTitle>
              <CardDescription className="text-xs">
                Inflow vs Outflow trajectory over recent months
              </CardDescription>
            </div>
            <Link to="/app/analytics" className="text-xs font-semibold text-blue-600 hover:underline">
              Detailed Analytics &rarr;
            </Link>
          </CardHeader>
          <CardContent>
            {hasChartData ? (
              <div className="h-72 w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyOverview} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#EF4444" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#EF4444" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 12, fill: '#64748B' }}
                      tickFormatter={(val) => {
                        if (val === 0) return '₹0';
                        if (Math.abs(val) >= 1000) return `₹${Math.round(val / 1000)}k`;
                        return `₹${val}`;
                      }}
                    />
                    <Tooltip
                      formatter={(value: any) => [formatCurrency(Number(value)), '']}
                      contentStyle={{ backgroundColor: '#0F172A', borderRadius: '12px', color: '#fff', border: 'none', fontSize: '12px' }}
                    />
                    <Area type="monotone" dataKey="income" stroke="#3B82F6" strokeWidth={2.5} fillOpacity={1} fill="url(#colorIncome)" name="Income" />
                    <Area type="monotone" dataKey="expenses" stroke="#EF4444" strokeWidth={2} fillOpacity={1} fill="url(#colorExpense)" name="Expenses" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={TrendingUp}
                title="No financial history yet"
                description="Connect your bank statement or add your first transaction to plot cash flow trends."
                actionLabel="Add Transaction"
                onAction={() => setTransactionModalOpen(true)}
              />
            )}
          </CardContent>
        </Card>

        {/* Active Budgets & Health Mini Widget */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Active Budgets</CardTitle>
                <Link to="/app/budgets" className="text-xs text-blue-600 font-semibold hover:underline">
                  Manage
                </Link>
              </div>
              <CardDescription className="text-xs">
                Monthly limits and consumption
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {activeBudgets.length > 0 ? (
                activeBudgets.map((budget) => {
                  const percent = Math.min(Math.round((budget.spent_amount / budget.limit_amount) * 100), 100);
                  const isWarning = percent >= budget.alert_threshold;
                  return (
                    <div key={budget.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{budget.name}</span>
                        <span className="text-slate-500 font-medium">
                          {formatCurrency(budget.spent_amount)} / {formatCurrency(budget.limit_amount)}
                        </span>
                      </div>
                      <Progress
                        value={budget.spent_amount}
                        max={budget.limit_amount}
                        indicatorClassName={isWarning ? 'bg-amber-500' : 'bg-blue-600'}
                      />
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>{percent}% consumed</span>
                        <span>{formatCurrency(budget.remaining_amount)} remaining</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center text-xs text-slate-400">
                  <PiggyBank className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                  No active budgets defined yet.
                </div>
              )}
            </CardContent>
          </div>

          <div className="p-6 pt-0 border-t border-slate-100 mt-4">
            <div className="rounded-xl bg-blue-50/70 p-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-blue-600" />
                <span className="text-xs font-semibold text-blue-900">AI Money Buddy</span>
              </div>
              <Link to="/app/money-buddy" className="text-xs font-bold text-blue-600 hover:underline flex items-center">
                Chat <ChevronRight className="h-3 w-3 ml-0.5" />
              </Link>
            </div>
          </div>
        </Card>
      </div>

      {/* Second Row: Recent Transactions & Upcoming Dues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Transactions List */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base sm:text-lg">Recent Transactions</CardTitle>
              <CardDescription className="text-xs">
                Latest verified expenses, incomes, and social ledger entries
              </CardDescription>
            </div>
            <Link to="/app/transactions" className="text-xs font-semibold text-blue-600 hover:underline">
              View all ({recentTransactions.length}) &rarr;
            </Link>
          </CardHeader>
          <CardContent>
            {recentTransactions.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {recentTransactions.slice(0, 5).map((t) => (
                  <div key={t.id} className="py-3.5 flex items-center justify-between hover:bg-slate-50/50 transition-colors rounded-xl px-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl font-bold text-xs ${
                          t.type === 'income'
                            ? 'bg-emerald-50 text-emerald-600'
                            : t.type === 'expense'
                            ? 'bg-rose-50 text-rose-600'
                            : 'bg-blue-50 text-blue-600'
                        }`}
                      >
                        {t.type === 'income' ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : t.type === 'expense' ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <HandCoins className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs sm:text-sm font-bold text-slate-800 leading-tight">
                          {t.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                          <span>{formatDate(t.date)}</span>
                          <span>•</span>
                          <span className="capitalize">{t.category.replace('_', ' ')}</span>
                          {t.contact_name && (
                            <>
                              <span>•</span>
                              <span className="text-blue-600 font-semibold">{t.contact_name}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <p
                        className={`text-xs sm:text-sm font-extrabold ${
                          t.type === 'income'
                            ? 'text-emerald-600'
                            : t.type === 'expense'
                            ? 'text-slate-900'
                            : 'text-blue-600'
                        }`}
                      >
                        {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}
                        {formatCurrency(t.amount)}
                      </p>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">
                        {t.payment_method.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Wallet}
                title="No transactions found"
                description="Your transaction list is empty. Record your first expense or upload a bank statement."
                actionLabel="Add Transaction"
                onAction={() => setTransactionModalOpen(true)}
              />
            )}
          </CardContent>
        </Card>

        {/* Upcoming Dues / Lend & Borrow Widget */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">Upcoming Repayments</CardTitle>
              <CardDescription className="text-xs">
                Receivables & payables due soon
              </CardDescription>
            </div>
            <Link to="/app/lend-borrow" className="text-xs text-blue-600 font-semibold hover:underline">
              View all &rarr;
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingDues.length > 0 ? (
              upcomingDues.map((due) => (
                <div
                  key={due.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{due.contact_name}</span>
                    <Badge variant={due.type === 'lend' ? 'default' : 'warning'} className="text-[10px]">
                      {due.type === 'lend' ? 'You will receive' : 'You must pay'}
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Remaining:</span>
                    <span className="font-bold text-slate-900">
                      {formatCurrency(due.remaining_amount)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" /> Due {formatDate(due.due_date)}
                    </span>
                    <span className="font-semibold text-blue-600 capitalize">
                      {due.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                <HandCoins className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                No active loans or repayments due.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <CreateTransactionModal
        open={transactionModalOpen}
        onOpenChange={setTransactionModalOpen}
      />
    </div>
  );
};
