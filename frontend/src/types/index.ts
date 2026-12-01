/**
 * KUBER AI — Global Type Definitions
 * Structured for clean integration with FastAPI backend and MySQL database
 */

// ----------------------------------------------------
// Common & API Response Types
// ----------------------------------------------------

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    total_pages?: number;
  };
}

export interface ApiError {
  detail: string;
  status_code?: number;
  errors?: Record<string, string[]>;
}

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CAD' | 'AUD' | 'SGD';

// ----------------------------------------------------
// Authentication & User Types
// ----------------------------------------------------

export interface User {
  id: string;
  email: string;
  full_name: string;
  phone_number?: string;
  avatar_url?: string;
  currency: CurrencyCode;
  email_verified: boolean;
  two_factor_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthTokens {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
}

export interface AuthResponse {
  user: User;
  tokens: AuthTokens;
  access_token?: string;
  token_type?: string;
}

// ----------------------------------------------------
// Dashboard & Summary Types
// ----------------------------------------------------

export interface FinancialSummary {
  total_balance: number;
  total_income: number;
  total_expenses: number;
  net_savings: number;
  savings_rate: number; // percentage
  money_lent: number;
  money_borrowed: number;
  net_ledger_balance: number; // lent - borrowed
  receivables: number;
  payables: number;
  monthly_budget: number;
  monthly_spent: number;
  currency: CurrencyCode;
}

export interface MonthlyOverviewPoint {
  month: string;
  income: number;
  expenses: number;
  savings: number;
  lent: number;
  borrowed: number;
}

export interface DashboardData {
  summary: FinancialSummary;
  monthly_overview: MonthlyOverviewPoint[];
  recent_transactions: Transaction[];
  upcoming_dues: LendBorrowRecord[];
  active_budgets: Budget[];
  recent_insights: FinancialInsight[];
}

// ----------------------------------------------------
// Transactions
// ----------------------------------------------------

export type TransactionType = 'income' | 'expense' | 'transfer' | 'lent' | 'borrowed' | 'settlement';

export type TransactionCategory =
  | 'salary'
  | 'freelance'
  | 'investment'
  | 'food_dining'
  | 'groceries'
  | 'rent_housing'
  | 'utilities'
  | 'transport'
  | 'shopping'
  | 'entertainment'
  | 'health_medical'
  | 'education'
  | 'travel'
  | 'loans_lending'
  | 'social_settlement'
  | 'other';

export type PaymentMethod = 'upi' | 'bank_transfer' | 'credit_card' | 'debit_card' | 'cash' | 'other';

export interface Transaction {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: TransactionCategory;
  payment_method: PaymentMethod;
  date: string;
  notes?: string;
  tags?: string[];
  contact_id?: string;
  contact_name?: string;
  bank_statement_id?: string;
  is_verified?: boolean;
  created_at: string;
  updated_at: string;
}

export interface TransactionFilters {
  search?: string;
  type?: TransactionType | 'all';
  category?: TransactionCategory | 'all';
  payment_method?: PaymentMethod | 'all';
  start_date?: string;
  end_date?: string;
  min_amount?: number;
  max_amount?: number;
  sort_by?: 'date' | 'amount' | 'title';
  sort_order?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface TransactionListResponse {
  transactions: Transaction[];
  total: number;
  page?: number;
  limit?: number;
  total_pages?: number;
}

export interface PaymentScreenshotExtraction {
  amount: number | null;
  currency: string;
  merchant_name: string | null;
  payee_vpa: string | null;
  transaction_date: string | null;
  transaction_time: string | null;
  utr_number: string | null;
  payment_status: 'successful' | 'failed' | 'pending' | 'cancelled' | 'unknown';
  payment_app: string | null;
  note: string | null;
  suggested_category: TransactionCategory;
  transaction_type: TransactionType;
  confidence_scores: Record<string, 'high' | 'needs_review' | 'not_detected'>;
  overall_confidence: 'high' | 'needs_review' | 'not_detected';
  raw_text?: string | null;
  is_duplicate: boolean;
  duplicate_warning?: string | null;
  existing_transaction_id?: string | null;
  warning_messages: string[];
  ocr_engine_used: string;
}

// ----------------------------------------------------
// Social Financial Ledger
// ----------------------------------------------------

export interface LedgerContact {
  id: string;
  user_id: string;
  name: string;
  phone?: string;
  email?: string;
  avatar?: string;
  relationship?: 'friend' | 'roommate' | 'colleague' | 'family' | 'business' | 'other';
  net_balance: number; // positive = they owe user (receivable), negative = user owes them (payable)
  total_lent: number;
  total_borrowed: number;
  total_settled: number;
  last_interaction: string;
  created_at: string;
}

export type LedgerEntryType = 'gave' | 'received' | 'settlement' | 'expense_split';

export interface LedgerEntry {
  id: string;
  contact_id: string;
  user_id: string;
  amount: number;
  entry_type: LedgerEntryType;
  description: string;
  date: string;
  notes?: string;
  due_date?: string;
  settled: boolean;
  settled_date?: string;
  transaction_id?: string;
  created_at: string;
}

// ----------------------------------------------------
// Lend & Borrow
// ----------------------------------------------------

export type LendBorrowType = 'lend' | 'borrow';
export type LoanStatus = 'active' | 'partially_paid' | 'paid' | 'overdue' | 'forgiven';

export interface RepaymentRecord {
  id: string;
  loan_id: string;
  amount: number;
  date: string;
  notes?: string;
  payment_method?: PaymentMethod;
  created_at: string;
}

export interface PaymentReminderRecord {
  id: string;
  loan_id: string;
  user_id: string;
  contact_id?: string | null;
  contact_name: string;
  contact_phone?: string | null;
  channel: string;
  amount: number;
  message: string;
  status: string;
  created_at: string;
}

export interface PaymentReminderPreview {
  loan_id: string;
  contact_id?: string | null;
  contact_name: string;
  contact_phone?: string | null;
  raw_phone?: string | null;
  has_valid_phone: boolean;
  phone_validation_error?: string | null;
  outstanding_amount: number;
  due_date?: string | null;
  default_message: string;
  whatsapp_url?: string | null;
  is_fully_repaid: boolean;
  can_send_reminder: boolean;
}

export interface LendBorrowRecord {
  id: string;
  user_id: string;
  contact_id: string;
  contact_name: string;
  contact_avatar?: string;
  contact_phone?: string | null;
  type: LendBorrowType; // 'lend' = I gave money, 'borrow' = I took money
  principal_amount: number;
  amount_paid: number;
  remaining_amount: number;
  status: LoanStatus;
  start_date: string;
  due_date: string;
  interest_rate?: number; // annual percentage, default 0
  notes?: string;
  repayments: RepaymentRecord[];
  reminders?: PaymentReminderRecord[];
  created_at: string;
  updated_at: string;
}

// ----------------------------------------------------
// Bank Statements
// ----------------------------------------------------

export type StatementParseStatus = 'uploaded' | 'processing' | 'parsed' | 'failed' | 'imported' | 'unsupported_format';

export interface ParsedBankTransaction {
  id: string;
  date: string;
  description: string;
  raw_description: string;
  amount: number;
  type: 'credit' | 'debit';
  suggested_category: TransactionCategory;
  confidence_score: number; // 0 to 1
  balance?: number | null;
  is_duplicate: boolean;
  matched_transaction_id?: string;
  selected_for_import: boolean;
  is_imported?: boolean;
}

export interface BankStatement {
  id: string;
  user_id: string;
  filename: string;
  bank_name?: string;
  account_number_masked?: string;
  uploaded_at: string;
  status: StatementParseStatus;
  file_size_bytes: number;
  total_transactions_found: number;
  duplicate_count: number;
  confidence_average: number;
  parsed_transactions: ParsedBankTransaction[];
  error_message?: string;
}

// ----------------------------------------------------
// AI Money Buddy
// ----------------------------------------------------

export type ChatRole = 'user' | 'assistant' | 'system';

export interface FinancialInsightCard {
  title: string;
  type: 'tip' | 'warning' | 'opportunity' | 'projection';
  summary: string;
  action_label?: string;
  action_route?: string;
  metric?: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: string;
  insight_cards?: FinancialInsightCard[];
  suggested_followups?: string[];
  is_streaming?: boolean;
}

export interface SuggestedQuestion {
  id: string;
  label: string;
  category: 'spending' | 'budget' | 'ledger' | 'savings' | 'taxes';
  prompt: string;
}

export interface MoneyBuddyFinancialContext {
  total_income: number;
  total_expenses: number;
  net_balance: number;
  savings_rate: number;
  transaction_count: number;
  top_categories: Array<{
    category: string;
    amount: number;
    percentage: number;
  }>;
  total_receivable: number;
  total_payable: number;
  net_ledger_balance: number;
  active_loans: Array<{
    contact: string;
    type: string;
    remaining: number;
    due?: string;
    status: string;
  }>;
  budgets: Array<{
    name: string;
    category: string;
    limit: number;
    spent: number;
    remaining: number;
    is_exceeded: boolean;
  }>;
}

// ----------------------------------------------------
// Analytics
// ----------------------------------------------------

export interface CategoryBreakdown {
  category: TransactionCategory;
  label: string;
  amount: number;
  percentage: number;
  transaction_count: number;
  color: string;
}

export interface MonthlyTrendItem {
  period: string; // e.g., '2026-06'
  label: string; // e.g., 'Jun'
  income: number;
  expenses: number;
  savings: number;
  lent: number;
  borrowed: number;
}

export interface AnalyticsSummary {
  period: string;
  total_income: number;
  total_expenses: number;
  savings_rate: number;
  highest_spending_category: string;
  highest_spending_amount: number;
  average_daily_spend: number;
  category_breakdown: CategoryBreakdown[];
  monthly_trends: MonthlyTrendItem[];
  lend_borrow_ratio: {
    total_lent: number;
    total_borrowed: number;
    ratio: number;
  };
}

// ----------------------------------------------------
// Budgets
// ----------------------------------------------------

export type BudgetPeriod = 'monthly' | 'weekly' | 'yearly';

export interface Budget {
  id: string;
  user_id: string;
  category: TransactionCategory | 'overall';
  name: string;
  limit_amount: number;
  spent_amount: number;
  remaining_amount: number;
  period: BudgetPeriod;
  alert_threshold: number; // percentage (e.g. 80)
  is_exceeded: boolean;
  start_date: string;
  end_date: string;
  created_at: string;
}

// ----------------------------------------------------
// Insights & Anomalies
// ----------------------------------------------------

export type InsightSeverity = 'low' | 'medium' | 'high' | 'critical';
export type InsightCategory = 'anomaly' | 'pattern' | 'recommendation' | 'forecast';

export interface FinancialInsight {
  id: string;
  title: string;
  description: string;
  category: InsightCategory;
  severity: InsightSeverity;
  potential_savings?: number;
  confidence_score: number;
  impact_area: string;
  action_recommended?: string;
  date_detected: string;
  is_dismissed?: boolean;
}

export interface SpendingForecast {
  current_month_projected: number;
  difference_from_last_month: number;
  safe_daily_spend_limit: number;
  end_of_month_projected_savings: number;
  projected_days_runway: number;
}

// ----------------------------------------------------
// Notifications
// ----------------------------------------------------

export type NotificationType = 'due_date' | 'budget_alert' | 'ledger_activity' | 'system' | 'security';

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  action_url?: string;
  created_at: string;
}

// ----------------------------------------------------
// User Settings
// ----------------------------------------------------

export interface UserPreferences {
  currency: CurrencyCode;
  date_format: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  language: string;
  theme: 'light' | 'system';
  email_notifications: {
    due_dates: boolean;
    budget_alerts: boolean;
    monthly_summary: boolean;
    product_updates: boolean;
  };
  push_notifications: {
    due_dates: boolean;
    budget_alerts: boolean;
    ledger_entries: boolean;
  };
  privacy: {
    share_anonymous_insights: boolean;
    enable_ai_statement_parsing: boolean;
  };
}

export interface UserSession {
  id: string;
  device_name: string;
  browser: string;
  ip_address: string;
  last_active: string;
  is_current: boolean;
}

