import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  User,
  Phone,
  Calendar,
  Wallet,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { LendBorrowRecord } from '@/types';
import { useReminderPreviewQuery, useConfirmReminderMutation } from '@/hooks/useFinanceQueries';
import { formatCurrency, formatDate } from '@/lib/utils';

interface WhatsAppReminderModalProps {
  loan: LendBorrowRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const WhatsAppReminderModal: React.FC<WhatsAppReminderModalProps> = ({
  loan,
  open,
  onOpenChange,
}) => {
  const [step, setStep] = useState<'preview' | 'confirm'>('preview');
  const [editedMessage, setEditedMessage] = useState<string>('');
  const [manualPhone, setManualPhone] = useState<string>('');

  const { data: preview, isLoading: isPreviewLoading } = useReminderPreviewQuery(loan?.id, open && Boolean(loan?.id));
  const confirmMutation = useConfirmReminderMutation();

  // Reset modal state when loan or open changes
  useEffect(() => {
    if (open && preview) {
      setEditedMessage(preview.default_message);
      setManualPhone(preview.raw_phone || preview.contact_phone || '');
      setStep('preview');
    }
  }, [open, preview]);

  if (!loan) return null;

  const effectivePhone = preview?.contact_phone || manualPhone.trim().replace(/\D/g, '');
  const isIndianMobile = effectivePhone.length === 10;
  const normalizedPhone = isIndianMobile
    ? `91${effectivePhone}`
    : effectivePhone.startsWith('91') && effectivePhone.length === 12
    ? effectivePhone
    : effectivePhone;

  const canOpenWhatsApp = Boolean(normalizedPhone && normalizedPhone.length >= 10 && editedMessage.trim());

  const handleOpenWhatsApp = () => {
    if (!canOpenWhatsApp) return;

    const encodedText = encodeURIComponent(editedMessage.trim());
    const waUrl = `https://wa.me/${normalizedPhone}?text=${encodedText}`;

    // Open WhatsApp in a new tab without blocking
    window.open(waUrl, '_blank', 'noopener,noreferrer');

    // Transition to confirmation step
    setStep('confirm');
  };

  const handleConfirmSent = async () => {
    if (!loan) return;
    try {
      await confirmMutation.mutateAsync({
        loanId: loan.id,
        payload: {
          message: editedMessage.trim(),
          phone: normalizedPhone,
          status: 'user_confirmed_sent',
          idempotency_key: `rem_${loan.id}_${Date.now()}`,
        },
      });
      onOpenChange(false);
    } catch (e) {
      console.error('Failed to confirm reminder:', e);
    }
  };

  const handleResetMessage = () => {
    if (preview) {
      setEditedMessage(preview.default_message);
    }
  };

  const outstanding = preview?.outstanding_amount !== undefined
    ? Number(preview.outstanding_amount)
    : Number(loan.remaining_amount);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] rounded-2xl p-6">
        <DialogHeader className="space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Send WhatsApp Payment Reminder
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Preview and edit message before opening WhatsApp. Kuber AI never sends messages automatically.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {step === 'preview' ? (
          <div className="space-y-4 pt-2">
            {/* Context Summary Cards */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs">
              <div className="space-y-1">
                <span className="text-slate-400 font-semibold flex items-center gap-1">
                  <User className="h-3 w-3" /> Borrower
                </span>
                <p className="font-bold text-slate-800 text-sm">{loan.contact_name}</p>
                <div className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Calendar className="h-3 w-3" /> Due: {formatDate(loan.due_date)}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-slate-400 font-semibold flex items-center gap-1">
                  <Wallet className="h-3 w-3" /> Outstanding Balance
                </span>
                <p className="font-extrabold text-blue-600 text-sm">
                  {formatCurrency(outstanding)}
                </p>
                <Badge variant={loan.status === 'overdue' ? 'destructive' : 'default'} className="text-[10px] px-1.5 py-0 capitalize">
                  {loan.status.replace('_', ' ')}
                </Badge>
              </div>
            </div>

            {/* Phone Number Display / Edit */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="wa_phone" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" /> WhatsApp Phone Number
                </Label>
                {preview?.has_valid_phone && (
                  <span className="text-[11px] font-medium text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Saved contact number
                  </span>
                )}
              </div>

              <Input
                id="wa_phone"
                placeholder="e.g. +91 98200 12345 or 9820012345"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                className="h-10 text-xs rounded-xl"
              />

              {!preview?.has_valid_phone && !effectivePhone && (
                <div className="flex items-start gap-2 bg-amber-50 p-2.5 rounded-xl border border-amber-200 text-[11px] text-amber-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span>
                    No phone number found for this contact. Please enter a valid 10-digit mobile number to open WhatsApp.
                  </span>
                </div>
              )}
            </div>

            {/* Editable Message Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="wa_msg" className="text-xs font-semibold text-slate-700">
                  Reminder Message (Editable)
                </Label>
                <button
                  type="button"
                  onClick={handleResetMessage}
                  className="text-[11px] text-slate-500 hover:text-slate-800 flex items-center gap-1 font-medium transition-colors"
                >
                  <RotateCcw className="h-3 w-3" /> Reset to default
                </button>
              </div>

              <textarea
                id="wa_msg"
                rows={4}
                value={editedMessage}
                onChange={(e) => setEditedMessage(e.target.value)}
                placeholder="Type reminder message..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-sans resize-none"
              />
              <div className="flex justify-between items-center text-[10px] text-slate-400 px-1">
                <span>Opens in official WhatsApp chat with recipient</span>
                <span>{editedMessage.length} characters</span>
              </div>
            </div>

            <DialogFooter className="pt-2 gap-2 sm:gap-0">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl text-xs h-9">
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleOpenWhatsApp}
                disabled={!canOpenWhatsApp || isPreviewLoading}
                className="rounded-xl text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open WhatsApp
              </Button>
            </DialogFooter>
          </div>
        ) : (
          /* Step 2: Confirmation Prompt */
          <div className="space-y-4 pt-2">
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 text-center space-y-2">
              <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <ExternalLink className="h-5 w-5" />
              </div>
              <h4 className="text-sm font-bold text-slate-900">WhatsApp opened in a new tab</h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto">
                Once you press Send in WhatsApp, confirm below to record this reminder in your lending audit history.
              </p>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs space-y-1">
              <div className="flex justify-between text-slate-500">
                <span>Recipient:</span>
                <span className="font-semibold text-slate-800">{loan.contact_name}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Reminded Balance:</span>
                <span className="font-semibold text-blue-600">{formatCurrency(outstanding)}</span>
              </div>
              <div className="pt-1 text-[11px] text-slate-400 line-clamp-2 italic">
                &ldquo;{editedMessage}&rdquo;
              </div>
            </div>

            <DialogFooter className="pt-2 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="rounded-xl text-xs h-9"
              >
                Not Sent / Cancel
              </Button>
              <Button
                type="button"
                onClick={handleConfirmSent}
                isLoading={confirmMutation.isPending}
                className="rounded-xl text-xs h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Yes, Reminder Sent
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

