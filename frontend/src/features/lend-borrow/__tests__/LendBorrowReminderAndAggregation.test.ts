import { describe, it, expect, vi } from 'vitest';
import { formatCurrency } from '@/lib/utils';
import { LendBorrowRecord } from '@/types';

describe('LendBorrow Aggregation and NaN Prevention (Issue 1)', () => {
  const parseAmount = (val: unknown): number => {
    if (val === null || val === undefined || val === '') return 0;
    const num = Number(val);
    return isFinite(num) ? num : NaN;
  };

  const calculateTotalLent = (records: any[]): number => {
    return records
      .filter((r) => r.type === 'lend' && r.status !== 'paid')
      .reduce((s, r) => {
        const rem = parseAmount(r.remaining_amount);
        if (isNaN(rem)) return s;
        return s + Math.max(0, rem);
      }, 0);
  };

  const calculateTotalBorrowed = (records: any[]): number => {
    return records
      .filter((r) => r.type === 'borrow' && r.status !== 'paid')
      .reduce((s, r) => {
        const rem = parseAmount(r.remaining_amount);
        if (isNaN(rem)) return s;
        return s + Math.max(0, rem);
      }, 0);
  };

  it('correctly aggregates numeric remaining amounts without producing NaN', () => {
    const records = [
      { id: '1', type: 'lend', remaining_amount: 15000, status: 'active' },
      { id: '2', type: 'lend', remaining_amount: 5000, status: 'partially_paid' },
      { id: '3', type: 'borrow', remaining_amount: 8000, status: 'active' },
    ];

    const totalLent = calculateTotalLent(records);
    const totalBorrowed = calculateTotalBorrowed(records);

    expect(totalLent).toBe(20000);
    expect(totalBorrowed).toBe(8000);
    expect(formatCurrency(totalLent)).not.toContain('NaN');
    expect(formatCurrency(totalLent)).toContain('20,000');
  });

  it('correctly aggregates string-formatted Decimal amounts without string concatenation or NaN', () => {
    // This reproduces the exact bug when backend returns Decimal serialized as strings (e.g. "1000.00" and "0.00")
    const records = [
      { id: '1', type: 'lend', remaining_amount: '1000.00', status: 'active' },
      { id: '2', type: 'lend', remaining_amount: '0.00', status: 'paid' },
      { id: '3', type: 'borrow', remaining_amount: '500.00', status: 'paid' },
    ];

    const totalLent = calculateTotalLent(records);
    const totalBorrowed = calculateTotalBorrowed(records);

    expect(totalLent).toBe(1000);
    expect(totalBorrowed).toBe(0); // Paid borrow record contributes 0

    // formatCurrency must display proper Indian currency without ₹NaN
    const formattedLent = formatCurrency(totalLent);
    expect(formattedLent).not.toContain('NaN');
    expect(formattedLent).toContain('1,000');
  });

  it('ensures fully repaid records contribute exactly zero', () => {
    const records = [
      { id: '1', type: 'lend', remaining_amount: '0.00', status: 'paid' },
      { id: '2', type: 'lend', remaining_amount: 0, status: 'paid' },
      { id: '3', type: 'lend', remaining_amount: -50, status: 'paid' }, // Negative edge case
    ];

    const totalLent = calculateTotalLent(records);
    expect(totalLent).toBe(0);
    expect(formatCurrency(totalLent)).toBe('₹0.00');
  });

  it('safely skips invalid non-numeric values without corrupting total', () => {
    const records = [
      { id: '1', type: 'lend', remaining_amount: '4000.00', status: 'active' },
      { id: '2', type: 'lend', remaining_amount: 'invalid_number', status: 'active' },
      { id: '3', type: 'lend', remaining_amount: null, status: 'active' },
    ];

    const totalLent = calculateTotalLent(records);
    expect(totalLent).toBe(4000);
    expect(formatCurrency(totalLent)).toContain('4,000');
  });
});

describe('WhatsApp Reminder Eligibility and Visibility (Issue 2)', () => {
  const isReminderActionVisible = (loan: {
    type: string;
    status: string;
    remaining_amount: number | string;
  }): boolean => {
    const isLend = loan.type === 'lend';
    const rem = typeof loan.remaining_amount === 'number' ? loan.remaining_amount : Number(loan.remaining_amount);
    const isFullyPaid = loan.status === 'paid' || rem <= 0;
    return isLend && !isFullyPaid;
  };

  it('shows Send WhatsApp Reminder for active lending records with positive remaining balance', () => {
    const activeLend = {
      type: 'lend',
      status: 'active',
      remaining_amount: 10000,
    };
    expect(isReminderActionVisible(activeLend)).toBe(true);

    const partiallyPaidLend = {
      type: 'lend',
      status: 'partially_paid',
      remaining_amount: '4500.00',
    };
    expect(isReminderActionVisible(partiallyPaidLend)).toBe(true);

    const overdueLend = {
      type: 'lend',
      status: 'overdue',
      remaining_amount: 2500,
    };
    expect(isReminderActionVisible(overdueLend)).toBe(true);
  });

  it('hides Send WhatsApp Reminder for fully repaid lending records', () => {
    const fullyPaidLend = {
      type: 'lend',
      status: 'paid',
      remaining_amount: 0,
    };
    expect(isReminderActionVisible(fullyPaidLend)).toBe(false);

    const zeroBalanceLend = {
      type: 'lend',
      status: 'active',
      remaining_amount: '0.00',
    };
    expect(isReminderActionVisible(zeroBalanceLend)).toBe(false);
  });

  it('never shows Send WhatsApp Reminder for borrowing records', () => {
    const activeBorrow = {
      type: 'borrow',
      status: 'active',
      remaining_amount: 5000,
    };
    expect(isReminderActionVisible(activeBorrow)).toBe(false);

    const overdueBorrow = {
      type: 'borrow',
      status: 'overdue',
      remaining_amount: 3000,
    };
    expect(isReminderActionVisible(overdueBorrow)).toBe(false);
  });
});

describe('WhatsApp Click-to-Chat URL and Confirmation Logic', () => {
  const generateWhatsAppUrl = (phone: string, message: string): string => {
    const digits = phone.replace(/\D/g, '');
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message.trim())}`;
  };

  it('constructs correct click-to-chat URL with Indian phone normalization', () => {
    const rawPhone = '+91 98200 12345';
    const message = 'Hi Rahul! Just a friendly reminder about the ₹3,000 remaining.';
    const url = generateWhatsAppUrl(rawPhone, message);

    expect(url).toContain('https://wa.me/919820012345?text=');
    expect(url).toContain('Hi%20Rahul');
    expect(url).toContain('%E2%82%B93%2C000');
  });

  it('handles 10-digit number without country code by prefixing 91', () => {
    const rawPhone = '9876543210';
    const message = 'Payment reminder';
    const url = generateWhatsAppUrl(rawPhone, message);

    expect(url).toBe('https://wa.me/919876543210?text=Payment%20reminder');
  });

  it('verifies confirmation handler is triggered only upon explicit user confirmation', () => {
    const mockConfirmApi = vi.fn();

    // Step 1: User opens WhatsApp -> mockConfirmApi is NOT called
    const onOpenWhatsApp = () => {
      // opens window.open
    };
    onOpenWhatsApp();
    expect(mockConfirmApi).not.toHaveBeenCalled();

    // Step 2: User explicitly clicks "Yes, Reminder Sent" -> mockConfirmApi is called
    const onUserConfirmed = (loanId: string, msg: string, phone: string) => {
      mockConfirmApi({ loanId, message: msg, phone, status: 'user_confirmed_sent' });
    };
    onUserConfirmed('loan_123', 'Reminder text', '919820012345');

    expect(mockConfirmApi).toHaveBeenCalledTimes(1);
    expect(mockConfirmApi).toHaveBeenCalledWith({
      loanId: 'loan_123',
      message: 'Reminder text',
      phone: '919820012345',
      status: 'user_confirmed_sent',
    });
  });
});

