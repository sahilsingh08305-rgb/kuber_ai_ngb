import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format currency with internationalization support
 */
export function formatCurrency(
  amount: number,
  currency: string = 'INR',
  options?: { showPlus?: boolean; compact?: boolean }
): string {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  let formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 2,
    notation: options?.compact ? 'compact' : 'standard',
  }).format(absAmount);

  if (isNegative) {
    return `-${formatted}`;
  }
  if (options?.showPlus && amount > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Format date nicely (e.g., Nov 6, 2026 or 6 Nov 2026, 9:45 PM)
 */
export function formatDate(dateString: string | Date, includeTime = false): string {
  if (!dateString) return '—';
  const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
  if (isNaN(date.getTime())) return String(dateString);

  return new Intl.DateTimeFormat('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(includeTime
      ? {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }
      : {}),
  }).format(date);
}

/**
 * Calculate initials for avatar from name
 */
export function getInitials(name?: string): string {
  if (!name) return 'KA';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Format relative time (e.g. 2 hours ago, 3 days left)
 */
export function formatRelativeTime(targetDate: string | Date): string {
  const date = typeof targetDate === 'string' ? new Date(targetDate) : targetDate;
  const now = new Date();
  const diffInMs = date.getTime() - now.getTime();
  const diffInDays = Math.round(diffInMs / (1000 * 60 * 60 * 24));

  if (diffInDays === 0) return 'Today';
  if (diffInDays === 1) return 'Tomorrow';
  if (diffInDays === -1) return 'Yesterday';
  if (diffInDays > 1) return `in ${diffInDays} days`;
  return `${Math.abs(diffInDays)} days ago`;
}

