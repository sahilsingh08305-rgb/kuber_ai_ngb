import React, { useState, useRef, useCallback } from 'react';
import {
  FileImage,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  Loader2,
  X,
  Hash,
  Calendar,
  User,
  Tag,
  CreditCard,
  Building,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatCurrency } from '@/lib/utils';
import { PaymentScreenshotExtraction } from '@/types';
import { useExtractPaymentScreenshotMutation } from '@/hooks/useFinanceQueries';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

interface PaymentScreenshotScannerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExtracted: (data: PaymentScreenshotExtraction) => void;
}

export const PaymentScreenshotScannerModal: React.FC<PaymentScreenshotScannerModalProps> = ({
  open,
  onOpenChange,
  onExtracted,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [extractedData, setExtractedData] = useState<PaymentScreenshotExtraction | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const extractMutation = useExtractPaymentScreenshotMutation();

  /**
   * Reset the entire state when dialog opens or clears
   */
  const handleReset = useCallback(() => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setErrorMessage(null);
    setExtractedData(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [previewUrl]);

  /**
   * Validate file format and size before triggering backend extraction
   */
  const validateAndProcessFile = useCallback(
    async (file: File) => {
      setErrorMessage(null);
      setExtractedData(null);

      // 1. File size check
      if (file.size > MAX_FILE_SIZE) {
        setErrorMessage(
          `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds maximum allowed size of 5 MB.`
        );
        return;
      }

      if (file.size === 0) {
        setErrorMessage('The selected file is empty. Please choose a valid screenshot.');
        return;
      }

      // 2. Extension check
      const parts = file.name.split('.');
      const ext = parts.length > 1 ? parts.pop()?.toLowerCase() || '' : '';
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        setErrorMessage(
          `Unsupported file format ".${ext || 'unknown'}". Allowed formats: PNG, JPG, JPEG, WEBP.`
        );
        return;
      }

      // 3. MIME type check if present
      if (file.type && !ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
        setErrorMessage(
          `Unsupported MIME type "${file.type}". Please upload a PNG, JPG, or WEBP image.`
        );
        return;
      }

      // Validated
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);

      try {
        const result = await extractMutation.mutateAsync(file);
        setExtractedData(result);
      } catch (err: any) {
        const errorDetail =
          err?.response?.data?.detail ||
          err?.detail ||
          err?.message ||
          'Failed to scan screenshot. Please check the image and try again.';
        setErrorMessage(errorDetail);
      }
    },
    [extractMutation]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      validateAndProcessFile(file);
    }
    // Reset file input value so selecting the exact same file works again
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      validateAndProcessFile(file);
    }
  };

  const handleConfirmPrefill = () => {
    if (extractedData) {
      onExtracted(extractedData);
      handleReset();
      onOpenChange(false);
    }
  };

  const renderConfidenceBadge = (confidence?: 'high' | 'needs_review' | 'not_detected') => {
    if (!confidence) return null;
    switch (confidence) {
      case 'high':
        return (
          <span className="inline-flex items-center text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
            High confidence
          </span>
        );
      case 'needs_review':
        return (
          <span className="inline-flex items-center text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
            Review suggested
          </span>
        );
      case 'not_detected':
        return (
          <span className="inline-flex items-center text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
            Not detected
          </span>
        );
    }
  };

  const isScanning = extractMutation.isPending;

  return (
    <Dialog
      open={open}
      onOpenChange={(newOpen) => {
        if (!newOpen) {
          handleReset();
        }
        onOpenChange(newOpen);
      }}
    >
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto p-0 rounded-2xl bg-white border-slate-200 shadow-2xl">
        {/* Header */}
        <DialogHeader className="p-5 pb-3 border-b border-slate-100 bg-slate-50/50 sticky top-0 z-10 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 shadow-soft-sm">
                <FileImage className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-900">
                  Payment Screenshot Scanner
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Auto-extract details from Google Pay, PhonePe, Paytm, BHIM, or super.money receipts
                </DialogDescription>
              </div>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] font-semibold text-violet-700 bg-violet-50/70 border-violet-200"
            >
              Assisted Entry
            </Badge>
          </div>
        </DialogHeader>

        {/* Content Body */}
        <div className="p-5 space-y-4">
          {/* Read-Only Safety Banner */}
          <div className="flex items-start gap-2.5 rounded-xl border border-violet-100 bg-violet-50/60 p-3 text-xs text-violet-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-violet-600 mt-0.5" />
            <div>
              <p className="font-semibold text-violet-900">Safe Preview & Assisted Entry</p>
              <p className="text-[11px] text-violet-700 mt-0.5 leading-relaxed">
                Scanning a screenshot extracts data to prefill your transaction form. Kuber AI never
                charges bank accounts or saves records without your explicit review and confirmation.
              </p>
            </div>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold">Scan Error: </span>
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-rose-500 hover:text-rose-700 text-xs font-bold"
              >
                &times;
              </button>
            </div>
          )}

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Dropzone & Upload State */}
          {!selectedFile && !isScanning && (
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
                isDragging
                  ? 'border-violet-500 bg-violet-50/60 scale-[0.99]'
                  : 'border-slate-200 bg-slate-50/40 hover:border-violet-300 hover:bg-violet-50/30'
              }`}
            >
              <div className="flex flex-col items-center justify-center space-y-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 shadow-soft-sm">
                  <UploadCloud className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Click to browse or drag and drop screenshot
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Supports PNG, JPG, JPEG, WEBP • Max 5 MB
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-500">
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-medium text-slate-600">
                    Google Pay
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-medium text-slate-600">
                    PhonePe
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-medium text-slate-600">
                    Paytm
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-medium text-slate-600">
                    BHIM UPI
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-medium text-slate-600">
                    super.money
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Scanning / Loading Progress State */}
          {isScanning && (
            <div className="rounded-2xl border border-violet-100 bg-violet-50/30 p-6 text-center space-y-4">
              <div className="flex justify-center">
                <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 shadow-soft">
                  <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
                </div>
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900">
                  Analyzing Payment Screenshot...
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Performing multi-tier OCR and extracting amount, payee, UTR, and UPI transaction
                  details with AI.
                </p>
              </div>
              {selectedFile && (
                <p className="text-[11px] font-mono text-slate-500">
                  {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>
          )}

          {/* Extracted Details View */}
          {extractedData && !isScanning && (
            <div className="space-y-4">
              {/* Status & App Badges Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-2">
                  <Building className="h-4 w-4 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-800">
                    {extractedData.payment_app || 'UPI Receipt'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {/* Status Badge */}
                  {extractedData.payment_status === 'successful' && (
                    <Badge variant="success" className="text-[11px] font-semibold">
                      <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
                      Payment Successful
                    </Badge>
                  )}
                  {extractedData.payment_status === 'failed' && (
                    <Badge variant="destructive" className="text-[11px] font-semibold">
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      Payment Failed
                    </Badge>
                  )}
                  {extractedData.payment_status === 'pending' && (
                    <Badge variant="warning" className="text-[11px] font-semibold">
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      Payment Pending
                    </Badge>
                  )}
                  {/* Overall Confidence */}
                  {renderConfidenceBadge(extractedData.overall_confidence)}
                </div>
              </div>

              {/* Status Warning Alerts */}
              {extractedData.payment_status === 'failed' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                  <div>
                    <p className="font-bold text-rose-900">Payment Failed in Screenshot</p>
                    <p className="text-[11px] text-rose-700 mt-0.5">
                      This screenshot indicates the payment was failed or declined. Please check
                      your bank account before recording it as a completed expense.
                    </p>
                  </div>
                </div>
              )}

              {extractedData.payment_status === 'pending' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-900">Payment Status is Pending</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      The transaction was pending when this screenshot was captured. Confirm whether
                      the money was actually debited before saving.
                    </p>
                  </div>
                </div>
              )}

              {/* Duplicate Warning Alert */}
              {extractedData.is_duplicate && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-900">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-950">Potential Duplicate Detected</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      {extractedData.duplicate_warning ||
                        'A transaction with matching reference details already exists in your records.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Warning Messages */}
              {extractedData.warning_messages && extractedData.warning_messages.length > 0 && (
                <div className="space-y-1">
                  {extractedData.warning_messages.map((msg, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 text-[11px] text-amber-800 bg-amber-50/50 px-2.5 py-1 rounded-lg border border-amber-200/60"
                    >
                      <AlertCircle className="h-3 w-3 shrink-0 text-amber-600" />
                      <span>{msg}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Extracted Fields Grid */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Extracted Transaction Details
                  </span>
                  {selectedFile && (
                    <span className="text-[11px] text-slate-400 truncate max-w-[200px]">
                      {selectedFile.name}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Amount */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-soft-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                        <CreditCard className="h-3 w-3" /> Amount
                      </span>
                      {renderConfidenceBadge(extractedData.confidence_scores?.amount)}
                    </div>
                    <p className="text-lg font-extrabold text-slate-900 mt-1">
                      {extractedData.amount !== null && extractedData.amount !== undefined
                        ? formatCurrency(extractedData.amount, extractedData.currency)
                        : 'Not detected'}
                    </p>
                  </div>

                  {/* Merchant / Payee */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-soft-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                        <User className="h-3 w-3" /> Payee / Merchant
                      </span>
                      {renderConfidenceBadge(extractedData.confidence_scores?.merchant_name)}
                    </div>
                    <p className="text-sm font-bold text-slate-800 mt-1 truncate">
                      {extractedData.merchant_name || 'Not detected'}
                    </p>
                  </div>

                  {/* UPI VPA */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-soft-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                        <Building className="h-3 w-3" /> Payee UPI ID
                      </span>
                      {renderConfidenceBadge(extractedData.confidence_scores?.payee_vpa)}
                    </div>
                    <p className="text-xs font-mono font-medium text-slate-700 mt-1 truncate">
                      {extractedData.payee_vpa || 'Not detected'}
                    </p>
                  </div>

                  {/* UTR / Ref Number */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-soft-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                        <Hash className="h-3 w-3" /> UPI Ref / UTR
                      </span>
                      {renderConfidenceBadge(extractedData.confidence_scores?.utr_number)}
                    </div>
                    <p className="text-xs font-mono font-medium text-slate-700 mt-1 truncate">
                      {extractedData.utr_number || 'Not detected'}
                    </p>
                  </div>

                  {/* Date & Time */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-soft-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                        <Calendar className="h-3 w-3" /> Date & Time
                      </span>
                      {renderConfidenceBadge(extractedData.confidence_scores?.date)}
                    </div>
                    <p className="text-xs font-semibold text-slate-800 mt-1">
                      {extractedData.transaction_date || 'Today'}
                      {extractedData.transaction_time ? ` at ${extractedData.transaction_time}` : ''}
                    </p>
                  </div>

                  {/* Suggested Category */}
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200 shadow-soft-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1 text-[11px]">
                        <Tag className="h-3 w-3" /> Suggested Category
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">AI Inferred</span>
                    </div>
                    <p className="text-xs font-semibold text-slate-800 mt-1 capitalize">
                      {extractedData.suggested_category.replace(/_/g, ' ')}
                    </p>
                  </div>
                </div>
              </div>

              {/* Bottom Action Buttons */}
              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleReset}
                  className="rounded-xl text-xs h-9"
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                  Upload Another
                </Button>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      handleReset();
                      onOpenChange(false);
                    }}
                    className="rounded-xl text-xs h-9"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleConfirmPrefill}
                    className="rounded-xl text-xs h-9 font-semibold bg-violet-600 hover:bg-violet-700 text-white shadow-soft"
                  >
                    <span>Prefill & Review Form</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

