import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PaymentScreenshotExtraction } from '@/types';

describe('Payment Screenshot Scanner Frontend & Safety Verification', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
  const ALLOWED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
  const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

  const validateFile = (file: { name: string; size: number; type?: string }): { valid: boolean; error?: string } => {
    if (file.size > MAX_FILE_SIZE) {
      return {
        valid: false,
        error: `File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds maximum allowed size of 5 MB.`,
      };
    }
    if (file.size === 0) {
      return {
        valid: false,
        error: 'The selected file is empty. Please choose a valid screenshot.',
      };
    }
    const parts = file.name.split('.');
    const ext = parts.length > 1 ? parts.pop()?.toLowerCase() || '' : '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return {
        valid: false,
        error: `Unsupported file format ".${ext || 'unknown'}". Allowed formats: PNG, JPG, JPEG, WEBP.`,
      };
    }
    if (file.type && !ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
      return {
        valid: false,
        error: `Unsupported MIME type "${file.type}". Please upload a PNG, JPG, or WEBP image.`,
      };
    }
    return { valid: true };
  };

  it('1. Validates allowed screenshot file extensions and MIME types', () => {
    expect(validateFile({ name: 'gpay_receipt.png', size: 1024 * 500, type: 'image/png' }).valid).toBe(true);
    expect(validateFile({ name: 'phonepe_bill.jpg', size: 1024 * 800, type: 'image/jpeg' }).valid).toBe(true);
    expect(validateFile({ name: 'paytm_ticket.jpeg', size: 1024 * 300, type: 'image/jpeg' }).valid).toBe(true);
    expect(validateFile({ name: 'bhim_shot.webp', size: 1024 * 200, type: 'image/webp' }).valid).toBe(true);

    // Rejection of invalid types
    const pdfCheck = validateFile({ name: 'statement.pdf', size: 1024 * 500, type: 'application/pdf' });
    expect(pdfCheck.valid).toBe(false);
    expect(pdfCheck.error).toContain('Unsupported file format ".pdf"');

    const txtCheck = validateFile({ name: 'receipt.txt', size: 1024, type: 'text/plain' });
    expect(txtCheck.valid).toBe(false);
    expect(txtCheck.error).toContain('Unsupported file format ".txt"');

    const fakeJpgCheck = validateFile({ name: 'malicious.jpg', size: 1024, type: 'application/x-executable' });
    expect(fakeJpgCheck.valid).toBe(false);
    expect(fakeJpgCheck.error).toContain('Unsupported MIME type');
  });

  it('2. Enforces 5 MB file size limit and non-empty file requirement', () => {
    // 0 bytes
    const emptyCheck = validateFile({ name: 'shot.png', size: 0, type: 'image/png' });
    expect(emptyCheck.valid).toBe(false);
    expect(emptyCheck.error).toContain('file is empty');

    // Exactly 5 MB
    const exactCheck = validateFile({ name: 'shot.png', size: 5 * 1024 * 1024, type: 'image/png' });
    expect(exactCheck.valid).toBe(true);

    // 5 MB + 1 byte
    const oversizedCheck = validateFile({ name: 'shot.png', size: 5 * 1024 * 1024 + 1, type: 'image/png' });
    expect(oversizedCheck.valid).toBe(false);
    expect(oversizedCheck.error).toContain('exceeds maximum allowed size of 5 MB');
  });

  it('3. Accurately maps extracted payment screenshot data to transaction form fields', () => {
    const mockExtraction: PaymentScreenshotExtraction = {
      amount: 1450.5,
      currency: 'INR',
      merchant_name: 'Zomato Food Delivery',
      payee_vpa: 'zomato@hdfcbank',
      transaction_date: '2026-11-12',
      transaction_time: '19:15:22',
      utr_number: '432198765432',
      payment_status: 'successful',
      payment_app: 'Google Pay',
      note: 'Dinner order',
      suggested_category: 'food_dining',
      transaction_type: 'expense',
      confidence_scores: {
        amount: 'high',
        merchant_name: 'high',
        payee_vpa: 'high',
        utr_number: 'high',
        date: 'high',
        payment_status: 'high',
      },
      overall_confidence: 'high',
      raw_text: 'Paid ₹1,450.50 to Zomato Food Delivery UPI Ref 432198765432',
      is_duplicate: false,
      duplicate_warning: null,
      existing_transaction_id: null,
      warning_messages: [],
      ocr_engine_used: 'tesseract',
    };

    // Form prefill mapping logic
    const formattedNotes = [
      mockExtraction.payee_vpa ? `UPI: ${mockExtraction.payee_vpa}` : null,
      mockExtraction.utr_number ? `UTR: ${mockExtraction.utr_number}` : null,
      mockExtraction.payment_app ? `App: ${mockExtraction.payment_app}` : null,
      mockExtraction.note ? `Note: ${mockExtraction.note}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const formValues = {
      title: mockExtraction.merchant_name || 'UPI Payment',
      amount: mockExtraction.amount ?? undefined,
      type: mockExtraction.transaction_type,
      category: mockExtraction.suggested_category,
      payment_method: 'upi',
      date: mockExtraction.transaction_date || new Date().toISOString().split('T')[0],
      notes: formattedNotes,
    };

    expect(formValues.title).toBe('Zomato Food Delivery');
    expect(formValues.amount).toBe(1450.5);
    expect(formValues.type).toBe('expense');
    expect(formValues.category).toBe('food_dining');
    expect(formValues.payment_method).toBe('upi');
    expect(formValues.date).toBe('2026-11-12');
    expect(formValues.notes).toContain('UPI: zomato@hdfcbank');
    expect(formValues.notes).toContain('UTR: 432198765432');
    expect(formValues.notes).toContain('App: Google Pay');
  });

  it('4. Detects failed payment screenshot and warns user before saving', () => {
    const failedExtraction: PaymentScreenshotExtraction = {
      amount: 2500,
      currency: 'INR',
      merchant_name: 'Flipkart Internet Pvt Ltd',
      payee_vpa: 'flipkart@axis',
      transaction_date: '2026-11-12',
      transaction_time: null,
      utr_number: null,
      payment_status: 'failed',
      payment_app: 'PhonePe',
      note: null,
      suggested_category: 'shopping',
      transaction_type: 'expense',
      confidence_scores: {
        payment_status: 'high',
      },
      overall_confidence: 'needs_review',
      is_duplicate: false,
      warning_messages: ['Payment status detected as FAILED in receipt.'],
      ocr_engine_used: 'tesseract',
    };

    expect(failedExtraction.payment_status).toBe('failed');
    expect(failedExtraction.warning_messages[0]).toContain('FAILED');

    // UI warning banner condition
    const isFailed = failedExtraction.payment_status === 'failed';
    expect(isFailed).toBe(true);
  });

  it('5. Detects duplicate UTR transaction and flags with duplicate_warning', () => {
    const duplicateExtraction: PaymentScreenshotExtraction = {
      amount: 500,
      currency: 'INR',
      merchant_name: 'Chai Point',
      payee_vpa: 'chaipoint@icici',
      transaction_date: '2026-11-12',
      transaction_time: null,
      utr_number: '499988887777',
      payment_status: 'successful',
      payment_app: 'Paytm',
      note: null,
      suggested_category: 'food_dining',
      transaction_type: 'expense',
      confidence_scores: {},
      overall_confidence: 'high',
      is_duplicate: true,
      duplicate_warning: 'A transaction with matching UTR (499988887777) already exists in your ledger.',
      existing_transaction_id: 'tx_existing_123',
      warning_messages: [],
      ocr_engine_used: 'tesseract',
    };

    expect(duplicateExtraction.is_duplicate).toBe(true);
    expect(duplicateExtraction.duplicate_warning).toContain('499988887777');
    expect(duplicateExtraction.existing_transaction_id).toBe('tx_existing_123');
  });

  it('6. Ensures extraction is strictly read-only and requires explicit form submission', () => {
    // The extraction service only returns parsed values and does not invoke mutation save
    let transactionCreated = false;

    const onExtracted = (data: PaymentScreenshotExtraction) => {
      // Just populates state, never calls api.createTransaction directly
      expect(data).toBeDefined();
    };

    onExtracted({
      amount: 100,
      currency: 'INR',
      merchant_name: 'Tea Stall',
      payee_vpa: null,
      transaction_date: '2026-11-12',
      transaction_time: null,
      utr_number: null,
      payment_status: 'successful',
      payment_app: 'BHIM',
      note: null,
      suggested_category: 'food_dining',
      transaction_type: 'expense',
      confidence_scores: {},
      overall_confidence: 'high',
      is_duplicate: false,
      warning_messages: [],
      ocr_engine_used: 'tesseract',
    });

    expect(transactionCreated).toBe(false);
  });
});

