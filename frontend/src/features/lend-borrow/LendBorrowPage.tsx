import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  HandCoins,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  MessageSquare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/common/EmptyState';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { WhatsAppReminderModal } from './components/WhatsAppReminderModal';
import {
  useLendBorrowQuery,
  useCreateLendBorrowMutation,
  useRecordRepaymentMutation,
} from '@/hooks/useFinanceQueries';

import { LendBorrowRecord } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils';

const loanSchema = z.object({
  contact_name: z.string().min(2, 'Contact name is required'),
  type: z.enum(['lend', 'borrow']),
  principal_amount: z.coerce.number().positive('Principal amount must be positive'),
  start_date: z.string().min(1, 'Start date is required'),
  due_date: z.string().min(1, 'Due date is required'),
  interest_rate: z.coerce.number().min(0).default(0),
  notes: z.string().optional(),
});
type LoanFormValues = z.infer<typeof loanSchema>;

const repaymentSchema = z.object({
  amount: z.coerce.number().positive('Repayment amount must be positive'),
  date: z.string().min(1, 'Date is required'),
  payment_method: z.string().min(1, 'Payment method is required'),
  notes: z.string().optional(),
});
type RepaymentFormValues = z.infer<typeof repaymentSchema>;

export const LendBorrowPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'all' | 'lend' | 'borrow'>('all');
  const [createLoanOpen, setCreateLoanOpen] = useState(false);
  const [selectedLoanForRepayment, setSelectedLoanForRepayment] = useState<LendBorrowRecord | null>(null);
  const [selectedLoanForReminder, setSelectedLoanForReminder] = useState<LendBorrowRecord | null>(null);

  const { data: records, isLoading, isError, error } = useLendBorrowQuery(activeTab);
  const createMutation = useCreateLendBorrowMutation();
  const repaymentMutation = useRecordRepaymentMutation();


  const {
    register: registerLoan,
    handleSubmit: handleSubmitLoan,
    reset: resetLoan,
    formState: { errors: loanErrors },
  } = useForm<LoanFormValues>({
    resolver: zodResolver(loanSchema),
    defaultValues: {
      type: 'lend',
      principal_amount: undefined,
      start_date: new Date().toISOString().split('T')[0],
      due_date: '',
      interest_rate: 0,
      notes: '',
    },
  });

  const {
    register: registerRepay,
    handleSubmit: handleSubmitRepay,
    reset: resetRepay,
    formState: { errors: repayErrors },
  } = useForm<RepaymentFormValues>({
    resolver: zodResolver(repaymentSchema),
    defaultValues: {
      amount: undefined,
      date: new Date().toISOString().split('T')[0],
      payment_method: 'upi',
      notes: '',
    },
  });

  const onSubmitLoan = async (values: LoanFormValues) => {
    try {
      await createMutation.mutateAsync(values);
      resetLoan();
      setCreateLoanOpen(false);
    } catch (e) {
      console.error(e);
    }
  };

  const onSubmitRepayment = async (values: RepaymentFormValues) => {
    if (!selectedLoanForRepayment) return;
    try {
      await repaymentMutation.mutateAsync({
        loan_id: selectedLoanForRepayment.id,
        ...values,
      });
      resetRepay();
      setSelectedLoanForRepayment(null);
    } catch (e) {
      console.error(e);
    }
  };

  const parseAmount = (val: unknown): number => {
    if (val === null || val === undefined || val === '') return 0;
    const num = Number(val);
    return isFinite(num) ? num : NaN;
  };

  const allRecords = records || [];
  const totalLent = allRecords
    .filter((r) => r.type === 'lend' && r.status !== 'paid')
    .reduce((s, r) => {
      const rem = parseAmount(r.remaining_amount);
      if (isNaN(rem)) {
        console.warn(`Invalid remaining_amount on lending record ${r.id}:`, r.remaining_amount);
        return s;
      }
      return s + Math.max(0, rem);
    }, 0);

  const totalBorrowed = allRecords
    .filter((r) => r.type === 'borrow' && r.status !== 'paid')
    .reduce((s, r) => {
      const rem = parseAmount(r.remaining_amount);
      if (isNaN(rem)) {
        console.warn(`Invalid remaining_amount on borrowing record ${r.id}:`, r.remaining_amount);
        return s;
      }
      return s + Math.max(0, rem);
    }, 0);


  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Lend & Borrow Tracker
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Formal loans, repayment schedules, partial settlements and due dates
          </p>
        </div>
        <Button
          onClick={() => setCreateLoanOpen(true)}
          className="rounded-xl shadow-soft font-semibold text-xs h-10 px-4"
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Create Loan Record
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 border-blue-100 bg-blue-50/20">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Outstanding Lent</span>
          <p className="text-2xl font-extrabold text-blue-600 mt-1">+{formatCurrency(totalLent)}</p>
          <span className="text-xs text-slate-500">To be collected from borrowers</span>
        </Card>
        <Card className="p-5 border-amber-100 bg-amber-50/20">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Outstanding Borrowed</span>
          <p className="text-2xl font-extrabold text-amber-600">-{formatCurrency(totalBorrowed)}</p>
          <span className="text-xs text-slate-500">To be repaid by you to lenders</span>
        </Card>
        <Card className="p-5 border-slate-200 bg-white">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Active Records</span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{allRecords.length}</p>
          <span className="text-xs text-slate-500">Contracts tracked in ledger</span>
        </Card>
      </div>

      {/* Tab Filter */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        {(['all', 'lend', 'borrow'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              activeTab === tab
                ? 'bg-slate-900 text-white shadow-soft-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab === 'all' ? 'All Loans' : tab === 'lend' ? 'Money Lent (Receivables)' : 'Money Borrowed (Payables)'}
          </button>
        ))}
      </div>

      {/* Records Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : allRecords.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {allRecords.map((loan) => {
            const isLend = loan.type === 'lend';
            const remAmount = parseAmount(loan.remaining_amount);
            const principal = parseAmount(loan.principal_amount);
            const paid = parseAmount(loan.amount_paid);
            const isFullyPaid = loan.status === 'paid' || remAmount <= 0;
            const percentPaid = principal > 0 ? Math.min(100, Math.round((paid / principal) * 100)) : 0;

            return (
              <Card key={loan.id} className="p-6 space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-11 w-11 rounded-2xl flex items-center justify-center font-bold text-sm ${
                        isLend ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      {isLend ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownLeft className="h-5 w-5" />}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-base">{loan.contact_name}</h3>
                      <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                        <span>{isLend ? 'You lent' : 'You borrowed'}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> Due {formatDate(loan.due_date)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Badge
                    variant={isFullyPaid ? 'success' : isLend ? 'default' : 'warning'}
                    className="capitalize text-xs"
                  >
                    {isFullyPaid ? 'Fully Paid' : loan.status.replace('_', ' ')}
                  </Badge>
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-500">Repayment Progress ({percentPaid}%)</span>
                    <span className="text-slate-800">
                      {formatCurrency(paid)} / {formatCurrency(principal)}
                    </span>
                  </div>
                  <Progress
                    value={paid}
                    max={principal}
                    indicatorClassName={isLend ? 'bg-blue-600' : 'bg-amber-500'}
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                    <span>Started: {formatDate(loan.start_date)}</span>
                    <span className="font-bold text-slate-700">
                      Remaining: {formatCurrency(remAmount)}
                    </span>
                  </div>
                </div>

                {loan.notes && (
                  <p className="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    &ldquo;{loan.notes}&rdquo;
                  </p>
                )}

                {/* Repayments History */}
                {loan.repayments.length > 0 && (
                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Installment History ({loan.repayments.length})
                    </span>
                    <div className="space-y-1 text-xs">
                      {loan.repayments.map((rep) => (
                        <div key={rep.id} className="flex items-center justify-between text-slate-600 py-0.5">
                          <span>{formatDate(rep.date)} ({rep.payment_method?.toUpperCase()})</span>
                          <span className="font-bold text-emerald-600">+{formatCurrency(parseAmount(rep.amount))}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* WhatsApp Reminder History */}
                {loan.reminders && loan.reminders.length > 0 && (
                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <MessageSquare className="h-3 w-3 text-emerald-500" />
                      WhatsApp Reminder History ({loan.reminders.length})
                    </span>
                    <div className="space-y-1 text-xs">
                      {loan.reminders.slice(0, 3).map((rem) => (
                        <div key={rem.id} className="flex items-center justify-between text-slate-600 py-0.5">
                          <span>{formatDate(rem.created_at, true)}</span>
                          <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 py-0">
                            Sent ({formatCurrency(parseAmount(rem.amount))})
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                  {isLend && !isFullyPaid && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedLoanForReminder(loan)}
                      className="rounded-xl text-xs h-9 text-emerald-700 border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 font-semibold flex items-center gap-1.5"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                      Send WhatsApp Reminder
                    </Button>
                  )}
                  {!isFullyPaid && (
                    <Button
                      size="sm"
                      onClick={() => setSelectedLoanForRepayment(loan)}
                      className="rounded-xl text-xs h-9"
                    >
                      Log Repayment
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={HandCoins}
          title="No loan records found"
          description="Track formal loans, repayment dates, and installments with zero confusion."
          actionLabel="Create Loan Record"
          onAction={() => setCreateLoanOpen(true)}
        />
      )}

      {/* Create Loan Record Modal */}
      <Dialog open={createLoanOpen} onOpenChange={setCreateLoanOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Create Loan Contract</DialogTitle>
            <DialogDescription>
              Record a lending or borrowing commitment with due dates.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitLoan(onSubmitLoan)} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="l_type">Transaction Type</Label>
                <select
                  id="l_type"
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  {...registerLoan('type')}
                >
                  <option value="lend">I Lent Money (Receivable)</option>
                  <option value="borrow">I Borrowed Money (Payable)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="l_contact">Contact Name</Label>
                <Input id="l_contact" placeholder="e.g. Vikram Mehta" {...registerLoan('contact_name')} error={loanErrors.contact_name?.message} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="l_principal">Principal Amount (₹)</Label>
                <Input id="l_principal" type="number" step="any" placeholder="0.00" {...registerLoan('principal_amount')} error={loanErrors.principal_amount?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l_interest">Annual Interest % (Optional)</Label>
                <Input id="l_interest" type="number" step="any" placeholder="0" {...registerLoan('interest_rate')} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="l_start">Start Date</Label>
                <Input id="l_start" type="date" {...registerLoan('start_date')} error={loanErrors.start_date?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l_due">Due Date</Label>
                <Input id="l_due" type="date" {...registerLoan('due_date')} error={loanErrors.due_date?.message} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="l_notes">Notes / Purpose</Label>
              <Input id="l_notes" placeholder="e.g. Laptop repair advance" {...registerLoan('notes')} />
            </div>

            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateLoanOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={createMutation.isPending}>
                Create Loan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Repayment Modal */}
      {selectedLoanForRepayment && (
        <Dialog open={Boolean(selectedLoanForRepayment)} onOpenChange={() => setSelectedLoanForRepayment(null)}>
          <DialogContent className="sm:max-w-[420px]">
            <DialogHeader>
              <DialogTitle>Log Installment Repayment</DialogTitle>
              <DialogDescription>
                Record repayment for {selectedLoanForRepayment.contact_name}. Remaining: {formatCurrency(selectedLoanForRepayment.remaining_amount)}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmitRepay(onSubmitRepayment)} className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <Label htmlFor="r_amt">Repayment Amount (₹)</Label>
                <Input
                  id="r_amt"
                  type="number"
                  step="any"
                  placeholder="0.00"
                  max={selectedLoanForRepayment.remaining_amount}
                  {...registerRepay('amount')}
                  error={repayErrors.amount?.message}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="r_date">Date</Label>
                  <Input id="r_date" type="date" {...registerRepay('date')} error={repayErrors.date?.message} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="r_mode">Mode</Label>
                  <select
                    id="r_mode"
                    className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    {...registerRepay('payment_method')}
                  >
                    <option value="upi">UPI (GPay/PhonePe)</option>
                    <option value="bank_transfer">Net Banking</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="r_notes">Notes (Optional)</Label>
                <Input id="r_notes" placeholder="e.g. 1st installment" {...registerRepay('notes')} />
              </div>

              <DialogFooter className="pt-3">
                <Button type="button" variant="outline" onClick={() => setSelectedLoanForRepayment(null)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={repaymentMutation.isPending}>
                  Confirm Repayment
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* WhatsApp Reminder Modal */}
      {selectedLoanForReminder && (
        <WhatsAppReminderModal
          loan={selectedLoanForReminder}
          open={Boolean(selectedLoanForReminder)}
          onOpenChange={(isOpen) => !isOpen && setSelectedLoanForReminder(null)}
        />
      )}
    </div>
  );

};
