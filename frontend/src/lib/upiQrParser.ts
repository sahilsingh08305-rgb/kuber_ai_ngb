/**
 * KUBER AI — UPI QR Code Payload Parser
 *
 * Adheres to NPCI Unified Payments Interface (UPI) specifications for QR codes.
 * Standard format: upi://pay?pa=merchant@upi&pn=Merchant%20Name&am=250.00&cu=INR&tn=Food
 *
 * CRITICAL FINANCIAL SAFETY & READ-ONLY RULES:
 * - This parser strictly extracts and sanitizes information to assist form population.
 * - Never initiates payments, triggers intent URIs, or opens external apps.
 * - All parsed values must be reviewed and confirmed by the user before transaction creation.
 */

import { TransactionCategory } from '@/types';

export interface ParsedUpiData {
  payeeVpa: string; // pa: Payee VPA / UPI ID (e.g. merchant@upi)
  payeeName?: string; // pn: Payee Name (e.g. Ramesh Grocery)
  amount?: number; // am: Amount (positive finite decimal, optional in static QRs)
  currency: string; // cu: Currency code (defaults to 'INR')
  note?: string; // tn: Transaction note
  refId?: string; // tr: Transaction reference / order ID
  merchantCategoryCode?: string; // mc: 4-digit merchant category code
  suggestedCategory: TransactionCategory;
  rawPayload: string;
}

export interface UpiQrParseResult {
  success: boolean;
  error?: string;
  data?: ParsedUpiData;
}

/**
 * Sanitizes input string to prevent script/HTML injection or control character abuse.
 */
export function sanitizeQrString(input?: string | null, maxLen: number = 150): string {
  if (!input) return '';
  return input
    .replace(/[<>'"\\`]/g, '')
    .replace(/[\x00-\x1F\x7F]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Maps NPCI Merchant Category Codes (MCC) and keywords to Kuber AI TransactionCategory.
 */
export function inferCategoryFromUpi(
  payeeName?: string,
  note?: string,
  mcc?: string
): TransactionCategory {
  if (mcc) {
    const code = mcc.trim();
    if (['5411', '5422', '5441', '5451', '5462', '5499'].includes(code)) {
      return 'groceries';
    }
    if (['5812', '5813', '5814'].includes(code)) {
      return 'food_dining';
    }
    if (['4111', '4121', '4131', '5541', '5542'].includes(code)) {
      return 'transport';
    }
    if (['5311', '5331', '5611', '5621', '5651', '5691', '5999'].includes(code)) {
      return 'shopping';
    }
    if (['4899', '4900'].includes(code)) {
      return 'utilities';
    }
    if (['7832', '7922', '7999'].includes(code)) {
      return 'entertainment';
    }
    if (['8011', '8021', '8062', '8099'].includes(code)) {
      return 'health_medical';
    }
  }

  const text = `${payeeName || ''} ${note || ''}`.toLowerCase();
  if (/\b(swiggy|zomato|restaurant|cafe|starbucks|burger|pizza|dhaba|bakery|canteen|bhojanalaya|food|dining|chai|tea|coffee)\b/i.test(text)) {
    return 'food_dining';
  }
  if (/\b(blinkit|zepto|instamart|bigbasket|supermarket|dmart|groceries|vegetable|fruits|dairy|milk|kirana|mart)\b/i.test(text)) {
    return 'groceries';
  }
  if (/\b(uber|ola|rapido|metro|fuel|petrol|diesel|toll|parking|auto|cab|transport|railway|irctc)\b/i.test(text)) {
    return 'transport';
  }
  if (/\b(amazon|flipkart|myntra|ajio|zara|croma|reliance|retail|store|clothing|mall|electronics|shopping)\b/i.test(text)) {
    return 'shopping';
  }
  if (/\b(electricity|water|gas|bescom|broadband|wifi|jio|airtel|recharge|bill|utility)\b/i.test(text)) {
    return 'utilities';
  }
  if (/\b(netflix|spotify|prime|hotstar|bookmyshow|cinema|pvr|movie|gaming|entertainment)\b/i.test(text)) {
    return 'entertainment';
  }
  if (/\b(pharmacy|chemist|apollo|medplus|hospital|clinic|doctor|diagnostic|lab|medicine|health)\b/i.test(text)) {
    return 'health_medical';
  }

  return 'food_dining';
}

/**
 * Parses a raw QR payload into validated, sanitized UPI transaction data.
 */
export function parseUpiQrPayload(rawPayload?: string | null): UpiQrParseResult {
  if (!rawPayload || typeof rawPayload !== 'string') {
    return { success: false, error: 'Empty or invalid QR code data' };
  }

  const trimmed = rawPayload.trim();

  // Validate scheme: must start with upi:// or upi:
  const upiMatch = trimmed.match(/^upi:\/\/([^?\/]+)(?:\/(.*))?(\?.*)?$/i) || trimmed.match(/^upi:([^?\/]+)(?:\/(.*))?(\?.*)?$/i);
  if (!upiMatch) {
    return {
      success: false,
      error: 'Not a valid UPI payment QR. Expected URI scheme starting with upi://pay',
    };
  }

  const rawAction = (upiMatch[1] || '').toLowerCase().trim();
  if (rawAction !== 'pay') {
    return {
      success: false,
      error: `Unsupported UPI action "${rawAction}". Only "pay" is supported for expense recording.`,
    };
  }

  // Extract query string
  let queryString = '';
  const qIdx = trimmed.indexOf('?');
  if (qIdx !== -1) {
    queryString = trimmed.substring(qIdx + 1);
  }
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(queryString.replace(/&amp;/g, '&'));
  } catch {
    return { success: false, error: 'Malformed query parameters in UPI QR URI.' };
  }

  // 1. Mandatory Payee UPI ID / VPA ('pa')
  const rawPa = params.get('pa') || params.get('PA');
  if (!rawPa || !rawPa.trim()) {
    return { success: false, error: 'Missing mandatory Payee UPI ID (pa parameter).' };
  }

  const pa = sanitizeQrString(rawPa, 255);
  // NPCI VPA format: alphanumeric, periods, dashes, underscores followed by @handle
  const vpaRegex = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9.\-_]{2,64}$/;
  if (!vpaRegex.test(pa)) {
    return { success: false, error: `Invalid UPI ID format: "${pa}". Expected user@handle.` };
  }

  // 2. Payee Name ('pn')
  const rawPn = params.get('pn') || params.get('PN');
  const payeeName = rawPn ? sanitizeQrString(rawPn, 120) : undefined;

  // 3. Amount ('am')
  const rawAm = params.get('am') || params.get('AM');
  let amount: number | undefined = undefined;

  if (rawAm !== null && rawAm !== undefined && rawAm.trim() !== '') {
    const cleanedAm = rawAm.trim().replace(/,/g, '');
    const parsedAm = Number(cleanedAm);

    if (isNaN(parsedAm) || !isFinite(parsedAm) || parsedAm <= 0) {
      return {
        success: false,
        error: `Invalid transaction amount "${rawAm}". Amount must be a positive number.`,
      };
    }
    // Limit to 2 decimal places
    amount = Math.round(parsedAm * 100) / 100;
  }

  // 4. Currency ('cu')
  const rawCu = params.get('cu') || params.get('CU');
  const currency = rawCu ? sanitizeQrString(rawCu, 10).toUpperCase() : 'INR';

  // 5. Transaction Note ('tn')
  const rawTn = params.get('tn') || params.get('TN');
  const note = rawTn ? sanitizeQrString(rawTn, 200) : undefined;

  // 6. Transaction Reference ('tr')
  const rawTr = params.get('tr') || params.get('TR');
  const refId = rawTr ? sanitizeQrString(rawTr, 100) : undefined;

  // 7. Merchant Category Code ('mc')
  const rawMc = params.get('mc') || params.get('MC');
  const merchantCategoryCode = rawMc ? sanitizeQrString(rawMc, 10) : undefined;

  // 8. Category Suggestion
  const suggestedCategory = inferCategoryFromUpi(payeeName, note, merchantCategoryCode);

  return {
    success: true,
    data: {
      payeeVpa: pa,
      payeeName: payeeName || undefined,
      amount,
      currency,
      note,
      refId,
      merchantCategoryCode,
      suggestedCategory,
      rawPayload: trimmed,
    },
  };
}
