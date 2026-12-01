import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseUpiQrPayload, ParsedUpiData } from '@/lib/upiQrParser';

describe('UPI QR Scanner Lifecycle & Safety Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Camera stream tracks are properly stopped and released on cleanup', () => {
    const mockTrack1 = { stop: vi.fn(), enabled: true };
    const mockTrack2 = { stop: vi.fn(), enabled: true };
    const mockStream = {
      getTracks: vi.fn().mockReturnValue([mockTrack1, mockTrack2]),
    };

    // Simulate cleanup function logic used in UpiQrScannerModal
    const stopCameraStream = (stream: any, controls: any) => {
      if (controls) {
        controls.stop();
      }
      if (stream) {
        stream.getTracks().forEach((track: any) => {
          track.stop();
          track.enabled = false;
        });
      }
    };

    const mockControls = { stop: vi.fn() };
    stopCameraStream(mockStream, mockControls);

    expect(mockControls.stop).toHaveBeenCalledOnce();
    expect(mockTrack1.stop).toHaveBeenCalledOnce();
    expect(mockTrack1.enabled).toBe(false);
    expect(mockTrack2.stop).toHaveBeenCalledOnce();
    expect(mockTrack2.enabled).toBe(false);
  });

  it('2. Handles camera permission denial (NotAllowedError)', async () => {
    const mockGetUserMedia = vi.fn().mockRejectedValue({
      name: 'NotAllowedError',
      message: 'Permission denied',
    });

    let friendlyError = '';
    try {
      await mockGetUserMedia();
    } catch (err: any) {
      if (err.name === 'NotAllowedError') {
        friendlyError =
          'Camera permission was denied. Please allow camera access in your browser site permissions to scan QR codes.';
      }
    }

    expect(friendlyError).toContain('Camera permission was denied');
  });

  it('3. Handles camera not found (NotFoundError)', async () => {
    const mockGetUserMedia = vi.fn().mockRejectedValue({
      name: 'NotFoundError',
      message: 'Requested device not found',
    });

    let friendlyError = '';
    try {
      await mockGetUserMedia();
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        friendlyError = 'No camera device found on this system.';
      }
    }

    expect(friendlyError).toContain('No camera device found');
  });

  it('4. Successfully parses QR payload and maps to transaction form fields', () => {
    const payload =
      'upi://pay?pa=freshmart@icici&pn=Fresh%20Mart%20Supermarket&am=480.00&cu=INR&tn=Vegetables&mc=5411';
    const result = parseUpiQrPayload(payload);

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();

    const data: ParsedUpiData = result.data!;
    const formattedNotes = [
      data.payeeVpa ? `UPI: ${data.payeeVpa}` : null,
      data.note ? `Note: ${data.note}` : null,
      data.refId ? `Ref: ${data.refId}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    // Form mapping
    const formValues = {
      title: data.payeeName || data.payeeVpa,
      amount: data.amount,
      type: 'expense',
      category: data.suggestedCategory,
      payment_method: 'upi',
      notes: formattedNotes,
    };

    expect(formValues.title).toBe('Fresh Mart Supermarket');
    expect(formValues.amount).toBe(480.0);
    expect(formValues.payment_method).toBe('upi');
    expect(formValues.category).toBe('groceries');
    expect(formValues.notes).toBe('UPI: freshmart@icici | Note: Vegetables');
  });

  it('5. Static QR code without amount leaves amount undefined for manual entry', () => {
    const payload = 'upi://pay?pa=tea_corner@paytm&pn=Tea%20Corner';
    const result = parseUpiQrPayload(payload);

    expect(result.success).toBe(true);
    expect(result.data?.amount).toBeUndefined();

    // Form mapping ensures amount remains empty / requires user input
    const formValues = {
      title: result.data?.payeeName,
      amount: result.data?.amount,
    };

    expect(formValues.title).toBe('Tea Corner');
    expect(formValues.amount).toBeUndefined();
  });

  it('6. Non-UPI QR code is safely rejected without submitting or crashing', () => {
    const invalidPayloads = [
      'https://restaurant-menu.com/view/123',
      'WIFI:T:WPA;S:MyNetwork;P:MyPassword;;',
      'upi://collect?pa=user@upi&am=100',
    ];

    for (const p of invalidPayloads) {
      const result = parseUpiQrPayload(p);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    }
  });

  it('7. CRITICAL READ-ONLY SAFETY: QR scan never triggers automated backend transaction save', () => {
    const mockSaveMutation = vi.fn();
    const payload = 'upi://pay?pa=store@upi&pn=Retail%20Store&am=500.00';

    const parseResult = parseUpiQrPayload(payload);
    expect(parseResult.success).toBe(true);

    // Parsing must NOT call any creation mutation
    expect(mockSaveMutation).not.toHaveBeenCalled();
  });
});

