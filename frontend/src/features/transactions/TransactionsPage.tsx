import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Search,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  HandCoins,
  Trash2,
  Pencil,
  X,
  QrCode,
  FileImage,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Calendar,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  useTransactionsQuery,
  useDeleteTransactionMutation,
} from '@/hooks/useFinanceQueries';
import { Transaction, TransactionType, TransactionCategory, PaymentMethod } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import { CreateTransactionModal, TransactionFormValues } from './CreateTransactionModal';
import { UpiQrScannerModal } from './UpiQrScannerModal';
import { PaymentScreenshotScannerModal } from './PaymentScreenshotScannerModal';
import { ParsedUpiData } from '@/lib/upiQrParser';
import { PaymentScreenshotExtraction } from '@/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

export const TransactionsPage: React.FC = () => {
  // Search & Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Sorting State
  const [sortOption, setSortOption] = useState<string>('date_desc');

  // Pagination State
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Modal & Selection States
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [screenshotScannerOpen, setScreenshotScannerOpen] = useState(false);
  const [qrPrefillValues, setQrPrefillValues] = useState<Partial<TransactionFormValues> | undefined>(undefined);

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Derived sorting
  const [sortBy, sortOrder] = sortOption.split('_') as [
    'date' | 'amount' | 'title',
    'asc' | 'desc'
  ];

  const queryFilters = {
    search: debouncedSearch || undefined,
    type: typeFilter !== 'all' ? (typeFilter as TransactionType) : undefined,
    category: categoryFilter !== 'all' ? (categoryFilter as TransactionCategory) : undefined,
    payment_method: paymentMethodFilter !== 'all' ? (paymentMethodFilter as PaymentMethod) : undefined,
    start_date: startDate ? `${startDate}T00:00:00Z` : undefined,
    end_date: endDate ? `${endDate}T23:59:59Z` : undefined,
    sort_by: sortBy,
    sort_order: sortOrder,
    page,
    limit: pageSize,
  };

  const { data, isLoading, isError, error } = useTransactionsQuery(queryFilters);
  const deleteMutation = useDeleteTransactionMutation();

  const transactions = data?.transactions || [];
  const total = data?.total || 0;
  const totalPages = data?.total_pages || Math.ceil(total / pageSize) || 1;

  // Handlers for filter resets
  const handleResetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setPaymentMethodFilter('all');
    setStartDate('');
    setEndDate('');
    setSortOption('date_desc');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(searchTerm) ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    paymentMethodFilter !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    sortOption !== 'date_desc';

  const handleDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await deleteMutation.mutateAsync(deleteTargetId);
      setDeleteTargetId(null);
      if (selectedTransaction?.id === deleteTargetId) {
        setSelectedTransaction(null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleQrParsed = (qrData: ParsedUpiData) => {
    const formattedNotes = [
      qrData.payeeVpa ? `UPI: ${qrData.payeeVpa}` : null,
      qrData.note ? `Note: ${qrData.note}` : null,
      qrData.refId ? `Ref: ${qrData.refId}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    setEditingTransaction(null);
    setQrPrefillValues({
      title: qrData.payeeName || qrData.payeeVpa,
      amount: qrData.amount,
      type: 'expense',
      category: qrData.suggestedCategory || 'food_dining',
      payment_method: 'upi',
      date: new Date().toISOString().split('T')[0],
      notes: formattedNotes,
    });
    setScannerOpen(false);
    setCreateModalOpen(true);
  };

  const handleScreenshotExtracted = (data: PaymentScreenshotExtraction) => {
    const formattedNotes = [
      data.payee_vpa ? `UPI: ${data.payee_vpa}` : null,
      data.utr_number ? `UTR: ${data.utr_number}` : null,
      data.payment_app ? `App: ${data.payment_app}` : null,
      data.note ? `Note: ${data.note}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    setEditingTransaction(null);
    setQrPrefillValues({
      title: data.merchant_name || 'UPI Payment',
      amount: data.amount ?? undefined,
      type: (data.transaction_type as any) || 'expense',
      category: data.suggested_category || 'food_dining',
      payment_method: 'upi',
      date: data.transaction_date || new Date().toISOString().split('T')[0],
      notes: formattedNotes,
    });
    setScreenshotScannerOpen(false);
    setCreateModalOpen(true);
  };

  const handleEditClick = (t: Transaction, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setQrPrefillValues(undefined);
    setEditingTransaction(t);
    setSelectedTransaction(null);
    setCreateModalOpen(true);
  };

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Transactions
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Search, filter, categorize and manage all financial movements with full auditability
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => setScannerOpen(true)}
            className="rounded-xl shadow-soft font-semibold text-xs h-10 px-3.5 border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-100"
          >
            <QrCode className="h-4 w-4 mr-1.5 text-blue-600" />
            Scan UPI QR
          </Button>
          <Button
            variant="outline"
            onClick={() => setScreenshotScannerOpen(true)}
            className="rounded-xl shadow-soft font-semibold text-xs h-10 px-3.5 border-violet-200 text-violet-700 bg-violet-50/50 hover:bg-violet-100"
          >
            <FileImage className="h-4 w-4 mr-1.5 text-violet-600" />
            Upload Screenshot
          </Button>
          <Button
            onClick={() => {
              setEditingTransaction(null);
              setQrPrefillValues(undefined);
              setCreateModalOpen(true);
            }}
            className="rounded-xl shadow-soft font-semibold text-xs h-10 px-4"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Add Transaction
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 space-y-3 shadow-soft border-slate-200">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Keyword Search (Debounced) */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search description, tags, notes..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Type Filter */}
          <div>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Types</option>
              <option value="expense">Expenses Only</option>
              <option value="income">Income Only</option>
              <option value="lent">Money Lent</option>
              <option value="borrowed">Money Borrowed</option>
              <option value="settlement">Settlements</option>
            </select>
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Categories</option>
              <option value="food_dining">Food & Dining</option>
              <option value="groceries">Groceries</option>
              <option value="salary">Salary</option>
              <option value="freelance">Freelance</option>
              <option value="investment">Investments & SIP</option>
              <option value="rent_housing">Rent & Housing</option>
              <option value="utilities">Utilities & Bills</option>
              <option value="transport">Transport & Travel</option>
              <option value="shopping">Shopping</option>
              <option value="entertainment">Entertainment</option>
              <option value="health_medical">Healthcare</option>
              <option value="social_settlement">Social Settlement</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Payment Method Filter */}
          <div>
            <select
              value={paymentMethodFilter}
              onChange={(e) => {
                setPaymentMethodFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Payment Modes</option>
              <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
              <option value="bank_transfer">Net Banking / NEFT</option>
              <option value="credit_card">Credit Card</option>
              <option value="debit_card">Debit Card</option>
              <option value="cash">Cash</option>
            </select>
          </div>
        </div>

        {/* Date Range & Sorting Controls Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t border-slate-100">
          {/* Start Date */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* End Date */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Sorting Control */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">Sort:</span>
            <select
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="date_desc">Date: Newest First</option>
              <option value="date_asc">Date: Oldest First</option>
              <option value="amount_desc">Amount: Highest First</option>
              <option value="amount_asc">Amount: Lowest First</option>
              <option value="title_asc">Title: A &rarr; Z</option>
              <option value="title_desc">Title: Z &rarr; A</option>
            </select>
          </div>

          {/* Reset Filters Action */}
          <div className="flex items-center justify-end">
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 h-9 font-semibold"
              >
                Clear All Filters
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Transactions Table / List */}
      <Card className="shadow-soft border-slate-200 overflow-hidden">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : transactions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3.5 px-4 sm:px-6">Description</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Mode</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {transactions.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedTransaction(t)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                    >
                      {/* Description + Type icon */}
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-bold text-xs ${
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
                            <p className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                              {t.title}
                            </p>
                            {t.contact_name && (
                              <span className="text-[10px] text-blue-600 font-medium">
                                With {t.contact_name}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-4 text-slate-600 capitalize">
                        <Badge variant="outline" className="text-[10px] py-0.5">
                          {t.category.replace('_', ' ')}
                        </Badge>
                      </td>

                      {/* Payment Method */}
                      <td className="py-3.5 px-4 text-slate-500 uppercase font-mono text-[11px]">
                        {t.payment_method.replace('_', ' ')}
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {formatDate(t.date)}
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-4 text-right font-extrabold whitespace-nowrap">
                        <span
                          className={
                            t.type === 'income'
                              ? 'text-emerald-600'
                              : t.type === 'expense'
                              ? 'text-slate-900'
                              : 'text-blue-600'
                          }
                        >
                          {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}
                          {formatCurrency(t.amount)}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => handleEditClick(t, e)}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            title="Edit transaction"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTargetId(t.id);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Delete transaction"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8">
              <EmptyState
                icon={Receipt}
                title="No transactions match your search"
                description="Try clearing your filters or add a new transaction to this ledger."
                actionLabel="Add Transaction"
                onAction={() => {
                  setEditingTransaction(null);
                  setQrPrefillValues(undefined);
                  setCreateModalOpen(true);
                }}
              />
            </div>
          )}

          {/* Pagination Controls Footer */}
          {total > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <span className="text-slate-400">|</span>
                <span>
                  Showing {Math.min((page - 1) * pageSize + 1, total)} to {Math.min(page * pageSize, total)} of {total} records
                </span>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 rounded-lg text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  Previous
                </Button>
                <span className="text-xs font-semibold px-2 text-slate-700">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-2.5 rounded-lg text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Transaction Detail Modal */}
      {selectedTransaction && (
        <Dialog open={Boolean(selectedTransaction)} onOpenChange={() => setSelectedTransaction(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <Badge
                  variant={
                    selectedTransaction.type === 'income'
                      ? 'success'
                      : selectedTransaction.type === 'expense'
                      ? 'destructive'
                      : 'default'
                  }
                  className="uppercase text-[10px]"
                >
                  {selectedTransaction.type}
                </Badge>
                <span className="text-xs text-slate-400 capitalize">
                  {selectedTransaction.category.replace('_', ' ')}
                </span>
              </div>
              <DialogTitle className="text-lg">{selectedTransaction.title}</DialogTitle>
              <DialogDescription className="text-xs">
                Transaction ID: {selectedTransaction.id}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50">
                <span className="text-slate-500 font-medium">Amount</span>
                <span className="text-base font-extrabold text-slate-900">
                  {formatCurrency(selectedTransaction.amount)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-slate-600">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Date</span>
                  <span className="font-medium">{formatDate(selectedTransaction.date)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Payment Method</span>
                  <span className="font-medium uppercase">{selectedTransaction.payment_method.replace('_', ' ')}</span>
                </div>
                {selectedTransaction.contact_name && (
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Contact</span>
                    <span className="font-medium text-blue-600">{selectedTransaction.contact_name}</span>
                  </div>
                )}
                {selectedTransaction.is_verified !== undefined && (
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Verification</span>
                    <span className="font-medium text-emerald-600">Verified</span>
                  </div>
                )}
              </div>

              {selectedTransaction.notes && (
                <div className="p-3 rounded-xl border border-slate-100 bg-slate-50/50">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Notes</span>
                  <p className="text-slate-700 leading-relaxed font-mono text-[11px]">{selectedTransaction.notes}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleEditClick(selectedTransaction)}
                  className="text-xs text-blue-600 hover:text-blue-700 border-blue-200 hover:bg-blue-50"
                >
                  <Pencil className="h-3.5 w-3.5 mr-1.5" />
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs"
                  onClick={() => {
                    setDeleteTargetId(selectedTransaction.id);
                    setSelectedTransaction(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  Delete
                </Button>
              </div>
              <Button variant="outline" size="sm" onClick={() => setSelectedTransaction(null)}>
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
        title="Delete Transaction?"
        description="Are you sure you want to delete this transaction record? This action cannot be undone."
        confirmLabel="Yes, Delete"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />

      {/* Create / Edit Transaction Modal */}
      <CreateTransactionModal
        open={createModalOpen}
        onOpenChange={(open) => {
          setCreateModalOpen(open);
          if (!open) {
            setEditingTransaction(null);
            setQrPrefillValues(undefined);
          }
        }}
        initialValues={qrPrefillValues}
        transactionToEdit={editingTransaction}
      />

      {/* UPI QR Scanner Modal */}
      <UpiQrScannerModal
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onQrParsed={handleQrParsed}
        onManualFallback={() => {
          setEditingTransaction(null);
          setQrPrefillValues(undefined);
          setCreateModalOpen(true);
        }}
      />

      {/* Payment Screenshot Scanner Modal */}
      <PaymentScreenshotScannerModal
        open={screenshotScannerOpen}
        onOpenChange={setScreenshotScannerOpen}
        onExtracted={handleScreenshotExtracted}
      />
    </div>
  );
};
