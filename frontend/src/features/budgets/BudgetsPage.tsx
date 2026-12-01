import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  PiggyBank,
  Plus,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import { EmptyState } from '@/components/common/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useBudgetsQuery, useCreateBudgetMutation } from '@/hooks/useFinanceQueries';
import { formatCurrency } from '@/lib/utils';

const budgetSchema = z.object({
  name: z.string().min(2, 'Budget name is required'),
  category: z.string().min(1, 'Category is required'),
  limit_amount: z.coerce.number().positive('Limit must be greater than 0'),
  period: z.enum(['monthly', 'weekly', 'yearly']),
  alert_threshold: z.coerce.number().min(50).max(100).default(80),
});
type BudgetFormValues = z.infer<typeof budgetSchema>;

export const BudgetsPage: React.FC = () => {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const { data: budgets, isLoading, isError, error } = useBudgetsQuery();
  const createMutation = useCreateBudgetMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BudgetFormValues>({
    resolver: zodResolver(budgetSchema),
    defaultValues: {
      name: '',
      category: 'food_dining',
      limit_amount: undefined,
      period: 'monthly',
      alert_threshold: 80,
    },
  });

  const onSubmit = async (values: BudgetFormValues) => {
    try {
      await createMutation.mutateAsync(values);
      reset();
      setCreateModalOpen(false);
    } catch (e) {
      console.error(e);
    }
  };

  const allBudgets = budgets || [];
  const totalAllocated = allBudgets.reduce((s, b) => s + b.limit_amount, 0);
  const totalSpent = allBudgets.reduce((s, b) => s + b.spent_amount, 0);
  const totalRemaining = totalAllocated - totalSpent;
  const overallPercentage = totalAllocated > 0 ? Math.round((totalSpent / totalAllocated) * 100) : 0;

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Monthly Budgets
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Establish spending caps, avoid lifestyle creep, and receive proactive alerts
          </p>
        </div>
        <Button
          onClick={() => setCreateModalOpen(true)}
          className="rounded-xl shadow-soft font-semibold text-xs h-10 px-4"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Create New Budget
        </Button>
      </div>

      {/* Overall Budget Utilization Banner */}
      <Card className="p-6 border-blue-100/80 bg-gradient-to-r from-white via-blue-50/20 to-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Total Budget Utilization
            </span>
            <div className="flex items-baseline gap-3 mt-1">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                {formatCurrency(totalSpent)}
              </h3>
              <span className="text-sm font-semibold text-slate-400">
                of {formatCurrency(totalAllocated)} allocated
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Remaining across all active budgets: <strong className="text-emerald-600">{formatCurrency(totalRemaining)}</strong>
            </p>
          </div>

          <div className="text-right">
            <span className="text-3xl font-black text-blue-600">{overallPercentage}%</span>
            <span className="block text-[11px] text-slate-400">Overall Month Progress</span>
          </div>
        </div>

        <div className="mt-4">
          <Progress
            value={totalSpent}
            max={totalAllocated || 1}
            indicatorClassName={overallPercentage > 85 ? 'bg-amber-500' : 'bg-blue-600'}
          />
        </div>
      </Card>

      {/* Budgets Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : allBudgets.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {allBudgets.map((budget) => {
            const percent = Math.min(100, Math.round((budget.spent_amount / budget.limit_amount) * 100));
            const isExceeded = budget.spent_amount > budget.limit_amount;
            const isNearThreshold = percent >= budget.alert_threshold && !isExceeded;

            return (
              <Card key={budget.id} hoverEffect className="p-6 space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">{budget.name}</h3>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                      <span className="capitalize">{budget.category.replace('_', ' ')}</span>
                      <span>•</span>
                      <span className="capitalize">{budget.period}</span>
                    </div>
                  </div>

                  <Badge
                    variant={isExceeded ? 'destructive' : isNearThreshold ? 'warning' : 'success'}
                    className="text-xs"
                  >
                    {isExceeded ? 'Limit Exceeded' : isNearThreshold ? 'Near Threshold' : 'On Track'}
                  </Badge>
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-500">{percent}% Spent</span>
                    <span className="text-slate-900">
                      {formatCurrency(budget.spent_amount)} / {formatCurrency(budget.limit_amount)}
                    </span>
                  </div>
                  <Progress
                    value={budget.spent_amount}
                    max={budget.limit_amount}
                    indicatorClassName={isExceeded ? 'bg-rose-500' : isNearThreshold ? 'bg-amber-500' : 'bg-blue-600'}
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                    <span>Alert at {budget.alert_threshold}%</span>
                    <span className="font-bold text-slate-700">
                      {budget.remaining_amount > 0
                        ? `${formatCurrency(budget.remaining_amount)} left`
                        : `${formatCurrency(Math.abs(budget.remaining_amount))} over limit`}
                    </span>
                  </div>
                </div>

                {isNearThreshold && (
                  <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800 border border-amber-200/60">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>You have consumed {percent}% of this budget. Consider slowing discretionary spend.</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={PiggyBank}
          title="No budgets created yet"
          description="Create spending limits for dining, shopping, or groceries to monitor your monthly goals."
          actionLabel="Create Budget"
          onAction={() => setCreateModalOpen(true)}
        />
      )}

      {/* Create Budget Modal */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Create New Budget</DialogTitle>
            <DialogDescription>
              Set spending limits and alert thresholds for any category.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="b_name">Budget Name</Label>
              <Input id="b_name" placeholder="e.g. Dining Out & Delivery" {...register('name')} error={errors.name?.message} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="b_cat">Category</Label>
                <select
                  id="b_cat"
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  {...register('category')}
                >
                  <option value="food_dining">Food & Dining</option>
                  <option value="groceries">Groceries</option>
                  <option value="shopping">Shopping</option>
                  <option value="entertainment">Entertainment</option>
                  <option value="transport">Transport</option>
                  <option value="utilities">Utilities</option>
                  <option value="rent_housing">Rent</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b_period">Period</Label>
                <select
                  id="b_period"
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  {...register('period')}
                >
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="b_limit">Limit Amount (₹)</Label>
                <Input id="b_limit" type="number" step="any" placeholder="15000" {...register('limit_amount')} error={errors.limit_amount?.message} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="b_alert">Alert Threshold (%)</Label>
                <Input id="b_alert" type="number" placeholder="80" {...register('alert_threshold')} />
              </div>
            </div>

            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={createMutation.isPending}>
                Save Budget
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
