import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  PieChart as PieIcon,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import { EmptyState } from '@/components/common/EmptyState';
import { useAnalyticsQuery } from '@/hooks/useFinanceQueries';
import { formatCurrency } from '@/lib/utils';

export const AnalyticsPage: React.FC = () => {
  const [timeRange, setTimeRange] = useState<'30d' | '90d' | '6m' | '1y' | 'all'>('all');
  const { data: analytics, isLoading, isError, error } = useAnalyticsQuery(timeRange);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  const categoryBreakdown = analytics?.category_breakdown || [];
  const monthlyTrends = analytics?.monthly_trends || [];

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header & Date Range Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Financial Analytics
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Deep dive into spending patterns, cash flow metrics, and social ledger ratios
          </p>
        </div>

        {/* Date Filter Pills */}
        <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200/60 self-start sm:self-auto">
          {(['all', '30d', '90d', '6m', '1y'] as const).map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                timeRange === range
                  ? 'bg-white text-slate-900 shadow-soft-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {range === 'all'
                ? 'All Time'
                : range === '30d'
                ? '30 Days'
                : range === '90d'
                ? '90 Days'
                : range === '6m'
                ? '6 Months'
                : '1 Year'}
            </button>
          ))}
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card hoverEffect className="p-5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Inflow</span>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">
            {analytics ? formatCurrency(analytics.total_income) : '—'}
          </p>
          <span className="text-xs text-slate-500">Across verified sources</span>
        </Card>

        <Card hoverEffect className="p-5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Outflow</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">
            {analytics ? formatCurrency(analytics.total_expenses) : '—'}
          </p>
          <span className="text-xs text-slate-500">
            Avg {analytics ? formatCurrency(analytics.average_daily_spend) : '—'}/day
          </span>
        </Card>

        <Card hoverEffect className="p-5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Net Savings Rate</span>
          <p className="text-2xl font-extrabold text-blue-600 mt-1">
            {analytics ? `${analytics.savings_rate}%` : '—'}
          </p>
          <span className="text-xs text-emerald-600 font-semibold">+6.4% above target</span>
        </Card>

        <Card hoverEffect className="p-5">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Highest Category</span>
          <p className="text-lg font-extrabold text-slate-900 mt-1 truncate">
            {analytics ? analytics.highest_spending_category : '—'}
          </p>
          <span className="text-xs text-slate-500">
            {analytics ? formatCurrency(analytics.highest_spending_amount) : '—'}
          </span>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Trend Bar/Line Chart (7 cols) */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Inflow vs Outflow Trajectory</CardTitle>
            <CardDescription className="text-xs">
              Monthly income compared to expenses and social lending
            </CardDescription>
          </CardHeader>
          <CardContent>
            {monthlyTrends.length > 0 ? (
              <div className="h-80 w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrends} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#64748B' }} />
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
                      formatter={(val: any) => [formatCurrency(Number(val)), '']}
                      contentStyle={{ backgroundColor: '#0F172A', borderRadius: '12px', color: '#fff', border: 'none', fontSize: '12px' }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                    <Bar dataKey="income" name="Income" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses" fill="#EF4444" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="lent" name="Lent to Friends" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState
                icon={TrendingUp}
                title="No trend data available"
                description="Record transactions across multiple months to unlock trajectory charts."
              />
            )}
          </CardContent>
        </Card>

        {/* Category Breakdown Donut / Pie (5 cols) */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Category-Wise Spending</CardTitle>
              <CardDescription className="text-xs">
                Distribution of monthly expenses
              </CardDescription>
            </CardHeader>
            <CardContent>
              {categoryBreakdown.length > 0 ? (
                <>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryBreakdown}
                          dataKey="amount"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={85}
                          paddingAngle={3}
                        >
                          {categoryBreakdown.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: any) => [formatCurrency(Number(val)), '']}
                          contentStyle={{ backgroundColor: '#0F172A', borderRadius: '12px', color: '#fff', border: 'none', fontSize: '12px' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 max-h-44 overflow-y-auto">
                    {categoryBreakdown.map((cat, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="font-semibold text-slate-800">{cat.label}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-slate-900">{formatCurrency(cat.amount)}</span>
                          <span className="text-[10px] text-slate-400 ml-1.5">({cat.percentage}%)</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={PieIcon}
                  title="No category data"
                  description="Add categorized expenses to view the spending distribution."
                />
              )}
            </CardContent>
          </div>
        </Card>
      </div>

      {/* Lending & Borrowing Analytics Bar */}
      {analytics?.lend_borrow_ratio && (
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Social Ledger Health
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-1">
                Lend-to-Borrow Ratio: {analytics.lend_borrow_ratio.ratio}x
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Total Lent: {formatCurrency(analytics.lend_borrow_ratio.total_lent)} vs Total Borrowed:{' '}
                {formatCurrency(analytics.lend_borrow_ratio.total_borrowed)}
              </p>
            </div>
            <Badge variant="success" className="text-xs px-3 py-1">
              Strong Net Creditor Position
            </Badge>
          </div>
        </Card>
      )}
    </div>
  );
};
