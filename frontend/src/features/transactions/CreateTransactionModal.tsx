import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QrCode, Sparkles, AlertCircle, FileImage } from 'lucide-react';
import { useCreateTransactionMutation, useUpdateTransactionMutation } from '@/hooks/useFinanceQueries';
import { UpiQrScannerModal } from './UpiQrScannerModal';
import { PaymentScreenshotScannerModal } from './PaymentScreenshotScannerModal';
import { ParsedUpiData } from '@/lib/upiQrParser';
import { Transaction, TransactionType, PaymentScreenshotExtraction } from '@/types';

const transactionSchema = z.object({
  title: z.string().min(2, 'Description must be at least 2 characters'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  type: z.enum(['expense', 'income', 'transfer', 'lent', 'borrowed', 'settlement']),
  category: z.string().min(1, 'Category is required'),
  payment_method: z.string().min(1, 'Payment method is required'),
  date: z.string().min(1, 'Date is required'),
  notes: z.string().optional(),
});

export type TransactionFormValues = z.infer<typeof transactionSchema>;

interface CreateTransactionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultType?: TransactionType;
  initialValues?: Partial<TransactionFormValues>;
  transactionToEdit?: Transaction | null;
}

export const CreateTransactionModal: React.FC<CreateTransactionModalProps> = ({
  open,
  onOpenChange,
  defaultType = 'expense',
  initialValues,
  transactionToEdit,
}) => {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [screenshotModalOpen, setScreenshotModalOpen] = useState(false);
  const [isPrefilled, setIsPrefilled] = useState(false);
  const [prefillSource, setPrefillSource] = useState<'qr' | 'screenshot' | null>(null);
  const [screenshotMeta, setScreenshotMeta] = useState<{
    utr?: string | null;
    app?: string | null;
    isDuplicate?: boolean;
    status?: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isEditing = Boolean(transactionToEdit);
  const createMutation = useCreateTransactionMutation();
  const updateMutation = useUpdateTransactionMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      title: '',
      amount: undefined,
      type: defaultType,
      category: 'food_dining',
      payment_method: 'upi',
      date: new Date().toISOString().split('T')[0],
      notes: '',
    },
  });

  // Sync values on open or when transactionToEdit / initialValues change
  useEffect(() => {
    if (open) {
      setSubmitError(null);
      if (transactionToEdit) {
        // Edit mode: prefill exact values from the selected transaction
        const formattedDate = transactionToEdit.date
          ? transactionToEdit.date.slice(0, 10)
          : new Date().toISOString().slice(0, 10);

        reset({
          title: transactionToEdit.title,
          amount: Number(transactionToEdit.amount),
          type: transactionToEdit.type,
          category: transactionToEdit.category,
          payment_method: transactionToEdit.payment_method || 'upi',
          date: formattedDate,
          notes: transactionToEdit.notes || '',
        });
        setIsPrefilled(false);
        setPrefillSource(null);
        setScreenshotMeta(null);
      } else if (initialValues) {
        // Prefilled via QR scan, screenshot, or caller defaults
        reset({
          title: initialValues.title || '',
          amount: initialValues.amount,
          type: initialValues.type || defaultType,
          category: initialValues.category || 'food_dining',
          payment_method: initialValues.payment_method || 'upi',
          date: initialValues.date || new Date().toISOString().split('T')[0],
          notes: initialValues.notes || '',
        });
        const hasUtr = Boolean(initialValues.notes?.includes('UTR:'));
        const hasUpi = Boolean(initialValues.notes?.includes('UPI:'));
        setIsPrefilled(hasUtr || hasUpi);
        if (hasUtr) {
          setPrefillSource('screenshot');
        } else if (hasUpi) {
          setPrefillSource('qr');
        }
      } else {
        // Standard blank create
        reset({
          title: '',
          amount: undefined,
          type: defaultType,
          category: 'food_dining',
          payment_method: 'upi',
          date: new Date().toISOString().split('T')[0],
          notes: '',
        });
        setIsPrefilled(false);
        setPrefillSource(null);
        setScreenshotMeta(null);
      }
    } else {
      setIsPrefilled(false);
      setPrefillSource(null);
      setScreenshotMeta(null);
      setSubmitError(null);
    }
  }, [open, transactionToEdit, initialValues, reset, defaultType]);

  const onSubmit = async (values: TransactionFormValues) => {
    setSubmitError(null);
    try {
      if (isEditing && transactionToEdit) {
        await updateMutation.mutateAsync({
          id: transactionToEdit.id,
          ...values,
        });
      } else {
        await createMutation.mutateAsync({
          ...values,
        });
      }
      reset();
      setIsPrefilled(false);
      setPrefillSource(null);
      setScreenshotMeta(null);
      onOpenChange(false);
    } catch (err: any) {
      setSubmitError(err?.detail || err?.message || 'Failed to save transaction. Please check your inputs.');
    }
  };

  /**
   * Handle QR Code scan completion inside modal
   */
  const handleQrParsed = (data: ParsedUpiData) => {
    const formattedNotes = [
      data.payeeVpa ? `UPI: ${data.payeeVpa}` : null,
      data.note ? `Note: ${data.note}` : null,
      data.refId ? `Ref: ${data.refId}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    reset({
      title: data.payeeName || data.payeeVpa,
      amount: data.amount, // undefined if static QR without amount
      type: 'expense',
      category: data.suggestedCategory || 'food_dining',
      payment_method: 'upi',
      date: new Date().toISOString().split('T')[0],
      notes: formattedNotes,
    });
    setIsPrefilled(true);
    setPrefillSource('qr');
    setScreenshotMeta(null);
    setScannerOpen(false);
  };

  /**
   * Handle Payment Screenshot scan completion inside modal
   */
  const handleScreenshotExtracted = (data: PaymentScreenshotExtraction) => {
    const formattedNotes = [
      data.payee_vpa ? `UPI: ${data.payee_vpa}` : null,
      data.utr_number ? `UTR: ${data.utr_number}` : null,
      data.payment_app ? `App: ${data.payment_app}` : null,
      data.note ? `Note: ${data.note}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    reset({
      title: data.merchant_name || 'UPI Payment',
      amount: data.amount ?? undefined,
      type: (data.transaction_type as any) || 'expense',
      category: data.suggested_category || 'food_dining',
      payment_method: 'upi',
      date: data.transaction_date || new Date().toISOString().split('T')[0],
      notes: formattedNotes,
    });
    setIsPrefilled(true);
    setPrefillSource('screenshot');
    setScreenshotMeta({
      utr: data.utr_number,
      app: data.payment_app,
      isDuplicate: data.is_duplicate,
      status: data.payment_status,
    });
    setScreenshotModalOpen(false);
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <div className="flex items-start justify-between gap-3">
              <div>
                <DialogTitle>{isEditing ? 'Edit Transaction' : 'Add Transaction'}</DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  {isEditing
                    ? 'Update transaction details. Metrics and ledger balances will be synchronized.'
                    : 'Record a new expense, income, or ledger transfer to keep your finances synchronized.'}
                </DialogDescription>
              </div>
              {!isEditing && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setScannerOpen(true)}
                    className="rounded-xl h-8 px-2 text-xs font-semibold border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-100"
                  >
                    <QrCode className="h-3.5 w-3.5 mr-1 text-blue-600" />
                    Scan QR
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setScreenshotModalOpen(true)}
                    className="rounded-xl h-8 px-2 text-xs font-semibold border-violet-200 text-violet-700 bg-violet-50/50 hover:bg-violet-100"
                  >
                    <FileImage className="h-3.5 w-3.5 mr-1 text-violet-600" />
                    Screenshot
                  </Button>
                </div>
              )}
            </div>
          </DialogHeader>

          {/* Error Banner */}
          {submitError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Prefilled alert banner */}
          {isPrefilled && !isEditing && (
            <div
              className={`flex items-start justify-between rounded-xl border p-2.5 text-xs ${
                prefillSource === 'screenshot'
                  ? 'border-violet-200 bg-violet-50/90 text-violet-900'
                  : 'border-blue-200 bg-blue-50/90 text-blue-800'
              }`}
            >
              <div className="flex items-start gap-2">
                <Sparkles
                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                    prefillSource === 'screenshot' ? 'text-violet-600' : 'text-blue-600'
                  }`}
                />
                <div>
                  <p className="font-semibold">
                    {prefillSource === 'screenshot'
                      ? `Prefilled from ${screenshotMeta?.app || 'payment'} screenshot`
                      : 'Prefilled from UPI QR code'}
                  </p>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    {prefillSource === 'screenshot' && screenshotMeta?.utr
                      ? `Ref/UTR: ${screenshotMeta.utr}. Please review all fields before saving.`
                      : 'Review and edit fields before saving.'}
                  </p>
                  {prefillSource === 'screenshot' && screenshotMeta?.status === 'failed' && (
                    <p className="text-[11px] font-bold text-rose-700 mt-1">
                      Notice: Screenshot indicated payment was FAILED. Verify your bank account before saving.
                    </p>
                  )}
                  {prefillSource === 'screenshot' && screenshotMeta?.isDuplicate && (
                    <p className="text-[11px] font-bold text-amber-700 mt-1">
                      Warning: Potential duplicate transaction with matching reference was detected.
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPrefilled(false);
                  setPrefillSource(null);
                  setScreenshotMeta(null);
                }}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold ml-2"
              >
                &times;
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1">
            {/* Title */}
            <div className="space-y-1.5">
              <Label htmlFor="title">Transaction Description</Label>
              <Input
                id="title"
                placeholder="e.g. Grocery Store, Salary Credit, Dinner"
                {...register('title')}
                error={errors.title?.message}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Amount */}
              <div className="space-y-1.5">
                <Label htmlFor="amount">Amount (₹)</Label>
                <Input
                  id="amount"
                  type="number"
                  step="any"
                  placeholder="0.00"
                  {...register('amount')}
                  error={errors.amount?.message}
                />
              </div>

              {/* Type */}
              <div className="space-y-1.5">
                <Label htmlFor="type">Type</Label>
                <select
                  id="type"
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  {...register('type')}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                  <option value="transfer">Transfer</option>
                  <option value="lent">Money Lent</option>
                  <option value="borrowed">Money Borrowed</option>
                  <option value="settlement">Settlement</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Category */}
              <div className="space-y-1.5">
                <Label htmlFor="category">Category</Label>
                <select
                  id="category"
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  {...register('category')}
                >
                  <option value="food_dining">Food & Dining</option>
                  <option value="groceries">Groceries</option>
                  <option value="salary">Salary</option>
                  <option value="freelance">Freelance</option>
                  <option value="investment">Investments & SIP</option>
                  <option value="rent_housing">Rent & Housing</option>
                  <option value="utilities">Utilities & Bills</option>
                  <option value="transport">Transport & Fuel</option>
                  <option value="shopping">Shopping</option>
                  <option value="entertainment">Entertainment</option>
                  <option value="health_medical">Healthcare</option>
                  <option value="social_settlement">Social Settlement</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {/* Payment Method */}
              <div className="space-y-1.5">
                <Label htmlFor="payment_method">Payment Mode</Label>
                <select
                  id="payment_method"
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  {...register('payment_method')}
                >
                  <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="bank_transfer">Net Banking / NEFT</option>
                  <option value="credit_card">Credit Card</option>
                  <option value="debit_card">Debit Card</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
            </div>

            {/* Date */}
            <div className="space-y-1.5">
              <Label htmlFor="date">Transaction Date</Label>
              <Input id="date" type="date" {...register('date')} error={errors.date?.message} />
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label htmlFor="notes">Notes / Remarks (Optional)</Label>
              <Input id="notes" placeholder="Any additional context..." {...register('notes')} />
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={isPending}>
                {isEditing ? 'Save Changes' : 'Save Transaction'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Internal QR Scanner Modal (only available during create mode) */}
      {!isEditing && (
        <>
          <UpiQrScannerModal
            open={scannerOpen}
            onOpenChange={setScannerOpen}
            onQrParsed={handleQrParsed}
          />
          <PaymentScreenshotScannerModal
            open={screenshotModalOpen}
            onOpenChange={setScreenshotModalOpen}
            onExtracted={handleScreenshotExtracted}
          />
        </>
      )}
    </>
  );
};
