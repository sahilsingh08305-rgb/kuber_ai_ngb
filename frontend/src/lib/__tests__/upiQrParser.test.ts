import { describe, it, expect } from 'vitest';
import { parseUpiQrPayload, inferCategoryFromUpi, sanitizeQrString } from '../upiQrParser';

describe('UPI QR Payload Parser (parseUpiQrPayload)', () => {
  it('1. parses valid UPI QR with all fields', () => {
    const uri =
      'upi://pay?pa=merchant@hdfcbank&pn=Grocery%20Supermarket&am=250.75&cu=INR&tn=Monthly%20Provisions&tr=TXN987654&mc=5411';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data).toBeDefined();
    expect(res.data?.payeeVpa).toBe('merchant@hdfcbank');
    expect(res.data?.payeeName).toBe('Grocery Supermarket');
    expect(res.data?.amount).toBe(250.75);
    expect(res.data?.currency).toBe('INR');
    expect(res.data?.note).toBe('Monthly Provisions');
    expect(res.data?.refId).toBe('TXN987654');
    expect(res.data?.merchantCategoryCode).toBe('5411');
    expect(res.data?.suggestedCategory).toBe('groceries');
  });

  it('2. parses valid UPI QR with missing amount (static merchant QR)', () => {
    const uri = 'upi://pay?pa=chaiwala@paytm&pn=Sharma%20Tea%20Stall';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data?.payeeVpa).toBe('chaiwala@paytm');
    expect(res.data?.payeeName).toBe('Sharma Tea Stall');
    expect(res.data?.amount).toBeUndefined();
    expect(res.data?.currency).toBe('INR');
    expect(res.data?.suggestedCategory).toBe('food_dining');
  });

  it('3. parses valid UPI QR with missing payee name', () => {
    const uri = 'upi://pay?pa=user@okhdfcbank&am=1200.00';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data?.payeeVpa).toBe('user@okhdfcbank');
    expect(res.data?.payeeName).toBeUndefined();
    expect(res.data?.amount).toBe(1200.0);
  });

  it('4. decodes URL-encoded payee and transaction note', () => {
    const uri =
      'upi://pay?pa=billing@restaurant.com&pn=Cafe%20%26%20Bistro%20Delhi&tn=Dinner%20%2B%20Beverages%20%28Table%204%29';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data?.payeeName).toBe('Cafe & Bistro Delhi');
    expect(res.data?.note).toBe('Dinner + Beverages (Table 4)');
    expect(res.data?.suggestedCategory).toBe('food_dining');
  });

  it('5. rejects invalid URI scheme', () => {
    const urls = [
      'https://google.com/pay',
      'bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
      'tel:+919876543210',
      'random text that is not a url',
    ];

    for (const url of urls) {
      const res = parseUpiQrPayload(url);
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Not a valid UPI payment QR/i);
    }
  });

  it('6. rejects invalid UPI action (non-pay)', () => {
    const uri = 'upi://collect?pa=merchant@upi&am=500';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Unsupported UPI action/i);
  });

  it('7. handles malformed or empty input gracefully', () => {
    expect(parseUpiQrPayload(null).success).toBe(false);
    expect(parseUpiQrPayload(undefined).success).toBe(false);
    expect(parseUpiQrPayload('').success).toBe(false);
    expect(parseUpiQrPayload('   ').success).toBe(false);
  });

  it('8. rejects non-numeric invalid amount', () => {
    const uri = 'upi://pay?pa=store@upi&am=invalid_number';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Invalid transaction amount/i);
  });

  it('9. rejects zero and negative amounts', () => {
    const zeroUri = 'upi://pay?pa=store@upi&am=0';
    const resZero = parseUpiQrPayload(zeroUri);
    expect(resZero.success).toBe(false);
    expect(resZero.error).toMatch(/Invalid transaction amount/i);

    const negUri = 'upi://pay?pa=store@upi&am=-250.00';
    const resNeg = parseUpiQrPayload(negUri);
    expect(resNeg.success).toBe(false);
    expect(resNeg.error).toMatch(/Invalid transaction amount/i);
  });

  it('10. handles custom and non-INR currency safely', () => {
    const uri = 'upi://pay?pa=global@upi&am=50.00&cu=USD';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data?.currency).toBe('USD');
    expect(res.data?.amount).toBe(50.0);
  });

  it('11. handles missing optional parameters with defaults', () => {
    const uri = 'upi://pay?pa=simplest@upi';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data?.payeeVpa).toBe('simplest@upi');
    expect(res.data?.currency).toBe('INR');
    expect(res.data?.amount).toBeUndefined();
    expect(res.data?.note).toBeUndefined();
    expect(res.data?.refId).toBeUndefined();
    expect(res.data?.merchantCategoryCode).toBeUndefined();
  });

  it('12. safely ignores unknown/extra parameters', () => {
    const uri = 'upi://pay?pa=shop@upi&pn=Retail&am=100&mid=12345&mode=02&orgid=000000';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data?.payeeVpa).toBe('shop@upi');
    expect(res.data?.amount).toBe(100);
  });

  it('13. sanitizes dangerous XSS and script payloads in payee name and note', () => {
    const uri =
      'upi://pay?pa=hacker@upi&pn=%3Cscript%3Ealert%281%29%3C%2Fscript%3EBadStore&tn=%22onclick=%22evil%28%29';
    const res = parseUpiQrPayload(uri);

    expect(res.success).toBe(true);
    expect(res.data?.payeeName).not.toContain('<script>');
    expect(res.data?.payeeName).not.toContain('</script>');
    expect(res.data?.note).not.toContain('"');
  });

  it('14. supports case-insensitive URI and single-colon variant upi:pay', () => {
    const upperUri = 'UPI://PAY?PA=merchant@upi&AM=150.00&PN=Capital%20Store';
    const res1 = parseUpiQrPayload(upperUri);
    expect(res1.success).toBe(true);
    expect(res1.data?.payeeVpa).toBe('merchant@upi');
    expect(res1.data?.amount).toBe(150.0);

    const colonUri = 'upi:pay?pa=vendor@upi&am=50';
    const res2 = parseUpiQrPayload(colonUri);
    expect(res2.success).toBe(true);
    expect(res2.data?.payeeVpa).toBe('vendor@upi');
  });
});

describe('Sanitizer & Category Inference Helpers', () => {
  it('sanitizeQrString strips HTML and control chars', () => {
    const dirty = '<div onmouseover="hack()">Safe Text</div>\x00\x1F';
    const clean = sanitizeQrString(dirty);
    expect(clean).toBe('div onmouseover=hack()Safe Text/div');
  });

  it('inferCategoryFromUpi maps MCC and keywords correctly', () => {
    expect(inferCategoryFromUpi('Apollo Pharmacy', '', '8011')).toBe('health_medical');
    expect(inferCategoryFromUpi('BigBasket Instamart', '', '5411')).toBe('groceries');
    expect(inferCategoryFromUpi('Indian Oil Petrol Pump', '', '5541')).toBe('transport');
    expect(inferCategoryFromUpi('Bhojanalaya Veg Restaurant', '')).toBe('food_dining');
  });
});

