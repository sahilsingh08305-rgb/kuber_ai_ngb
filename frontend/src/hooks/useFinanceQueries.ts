import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useDesignMode } from '@/context/DesignModeContext';
import * as api from '@/services/api';
import * as fixtures from '@/lib/designFixtures';
import { TransactionFilters, PaymentScreenshotExtraction } from '@/types';

// Query keys
export const queryKeys = {
  currentUser: ['auth', 'me'] as const,
  dashboard: ['dashboard'] as const,
  transactions: (filters?: TransactionFilters) => ['transactions', filters] as const,
  transactionDetail: (id: string) => ['transaction', id] as const,
  ledgerContacts: ['ledger', 'contacts'] as const,
  ledgerContactEntries: (contactId: string) => ['ledger', 'entries', contactId] as const,
  lendBorrow: (type?: string) => ['lend-borrow', type] as const,
  bankStatements: ['bank-statements'] as const,
  bankStatementDetail: (id: string) => ['bank-statement', id] as const,
  moneyBuddyContext: ['money-buddy', 'context'] as const,
  moneyBuddyMessages: ['money-buddy', 'messages'] as const,
  moneyBuddyQuestions: ['money-buddy', 'questions'] as const,
  analytics: (range?: string) => ['analytics', range] as const,
  budgets: ['budgets'] as const,
  insights: ['insights'] as const,
  forecast: ['insights', 'forecast'] as const,
  notifications: ['notifications'] as const,
  preferences: ['settings', 'preferences'] as const,
  sessions: ['settings', 'sessions'] as const,
};

// ----------------------------------------------------
// Current User Query & Profile Mutations
// ----------------------------------------------------
export function useCurrentUserQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.currentUser,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_USER;
      }
      return await api.authApi.getCurrentUser();
    },
    retry: 1,
    staleTime: 5 * 60 * 1000,
  });
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.UpdateProfilePayload) => {
      if (isDesignMode) {
        return { ...fixtures.FIXTURE_USER, ...payload };
      }
      return await api.settingsApi.updateProfile(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.currentUser });
    },
  });
}

// ----------------------------------------------------
// Dashboard Query
// ----------------------------------------------------
export function useDashboardQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_DASHBOARD;
      }
      return await api.dashboardApi.getDashboardData();
    },
    retry: 1,
  });
}

// ----------------------------------------------------
// Transactions Queries & Mutations
// ----------------------------------------------------
export function useTransactionsQuery(filters?: TransactionFilters) {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.transactions(filters),
    queryFn: async () => {
      if (isDesignMode) {
        let list = [...fixtures.FIXTURE_TRANSACTIONS];
        if (filters?.type && filters.type !== 'all') {
          list = list.filter((t) => t.type === filters.type);
        }
        if (filters?.category && filters.category !== 'all') {
          list = list.filter((t) => t.category === filters.category);
        }
        if (filters?.search) {
          const s = filters.search.toLowerCase();
          list = list.filter((t) => t.title.toLowerCase().includes(s) || t.notes?.toLowerCase().includes(s));
        }
        return { transactions: list, total: list.length };
      }
      return await api.transactionsApi.getTransactions(filters);
    },
    retry: 1,
  });
}

export function useCreateTransactionMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.CreateTransactionPayload) => {
      if (isDesignMode) {
        return {
          id: `tx_${Date.now()}`,
          user_id: 'usr_fixture_01',
          ...payload,
          is_verified: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
      }
      return await api.transactionsApi.createTransaction(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.moneyBuddyContext });
    },
  });
}

export function useUpdateTransactionMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.UpdateTransactionPayload) => {
      if (isDesignMode) {
        return {
          user_id: 'usr_fixture_01',
          ...payload,
          is_verified: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as any;
      }
      return await api.transactionsApi.updateTransaction(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.moneyBuddyContext });
    },
  });
}

export function useDeleteTransactionMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (id: string) => {
      if (isDesignMode) return { success: true, id };
      return await api.transactionsApi.deleteTransaction(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.moneyBuddyContext });
    },
  });
}

export function useExtractPaymentScreenshotMutation() {
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (file: File): Promise<PaymentScreenshotExtraction> => {
      if (isDesignMode) {
        return {
          amount: 850.0,
          currency: 'INR',
          merchant_name: 'Blue Tokai Coffee Roasters',
          payee_vpa: 'bluetokai@icici',
          transaction_date: new Date().toISOString().split('T')[0],
          transaction_time: '14:32:10',
          utr_number: '412345678901',
          payment_status: 'successful',
          payment_app: 'Google Pay',
          note: 'Cold brew and croissant',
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
          raw_text: 'Paid Rs 850.00 to Blue Tokai Coffee Roasters. UPI Transaction ID 412345678901',
          is_duplicate: false,
          duplicate_warning: null,
          existing_transaction_id: null,
          warning_messages: [],
          ocr_engine_used: 'design_fixture',
        };
      }
      return await api.transactionsApi.extractPaymentScreenshot(file);
    },
  });
}

// ----------------------------------------------------
// Social Ledger Queries & Mutations
// ----------------------------------------------------
export function useLedgerContactsQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.ledgerContacts,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_CONTACTS;
      }
      return await api.ledgerApi.getContacts();
    },
    retry: 1,
  });
}

export function useLedgerContactEntriesQuery(contactId: string) {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.ledgerContactEntries(contactId),
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_LEDGER_ENTRIES.filter((e) => e.contact_id === contactId);
      }
      return await api.ledgerApi.getContactEntries(contactId);
    },
    enabled: Boolean(contactId),
    retry: 1,
  });
}

export function useCreateContactMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.CreateContactPayload) => {
      if (isDesignMode) {
        return {
          id: `con_${Date.now()}`,
          user_id: 'usr_fixture_01',
          name: payload.name,
          phone: payload.phone,
          email: payload.email,
          relationship: (payload.relationship || 'friend') as any,
          net_balance: 0,
          total_lent: 0,
          total_borrowed: 0,
          total_settled: 0,
          last_interaction: new Date().toISOString(),
          created_at: new Date().toISOString(),
        };
      }
      return await api.ledgerApi.createContact(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ledgerContacts });
    },
  });
}

export function useCreateLedgerEntryMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.CreateLedgerEntryPayload) => {
      if (isDesignMode) {
        return {
          id: `le_${Date.now()}`,
          user_id: 'usr_fixture_01',
          contact_id: payload.contact_id,
          amount: payload.amount,
          entry_type: payload.entry_type,
          description: payload.description,
          date: payload.date,
          due_date: payload.due_date,
          settled: false,
          created_at: new Date().toISOString(),
        };
      }
      return await api.ledgerApi.createEntry(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ledgerContacts });
      queryClient.invalidateQueries({ queryKey: ['ledger', 'entries'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useSettleLedgerBalanceMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.SettleBalancePayload) => {
      if (isDesignMode) {
        return {
          id: `le_settle_${Date.now()}`,
          user_id: 'usr_fixture_01',
          contact_id: payload.contact_id,
          amount: payload.amount,
          entry_type: 'settlement' as const,
          description: 'Settled outstanding balance',
          date: payload.date,
          settled: true,
          settled_date: payload.date,
          created_at: new Date().toISOString(),
        };
      }
      return await api.ledgerApi.settleContactBalance(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.ledgerContacts });
      queryClient.invalidateQueries({ queryKey: ['ledger', 'entries'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

// ----------------------------------------------------
// Lend & Borrow Queries & Mutations
// ----------------------------------------------------
export function useLendBorrowQuery(typeFilter?: 'all' | 'lend' | 'borrow') {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.lendBorrow(typeFilter),
    queryFn: async () => {
      if (isDesignMode) {
        if (!typeFilter || typeFilter === 'all') {
          return fixtures.FIXTURE_LEND_BORROW_RECORDS;
        }
        return fixtures.FIXTURE_LEND_BORROW_RECORDS.filter((r) => r.type === typeFilter);
      }
      return await api.lendBorrowApi.getRecords(typeFilter);
    },
    retry: 1,
  });
}

export function useCreateLendBorrowMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.CreateLendBorrowPayload) => {
      if (isDesignMode) {
        return {
          id: `lb_${Date.now()}`,
          user_id: 'usr_fixture_01',
          contact_id: payload.contact_id || `con_${Date.now()}`,
          contact_name: payload.contact_name,
          type: payload.type,
          principal_amount: payload.principal_amount,
          amount_paid: 0,
          remaining_amount: payload.principal_amount,
          status: 'active' as const,
          start_date: payload.start_date,
          due_date: payload.due_date,
          interest_rate: payload.interest_rate || 0,
          notes: payload.notes,
          repayments: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
      }
      return await api.lendBorrowApi.createRecord(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lend-borrow'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useRecordRepaymentMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.RecordRepaymentPayload) => {
      if (isDesignMode) {
        return {
          id: `rep_${Date.now()}`,
          loan_id: payload.loan_id,
          amount: payload.amount,
          date: payload.date,
          payment_method: (payload.payment_method || 'upi') as any,
          notes: payload.notes,
          created_at: new Date().toISOString(),
        };
      }
      return await api.lendBorrowApi.recordRepayment(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lend-borrow'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

export function useReminderPreviewQuery(loanId?: string, enabled = true) {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: ['lend-borrow', loanId, 'reminder-preview'],
    queryFn: async () => {
      if (!loanId) throw new Error('loanId is required');
      if (isDesignMode) {
        const loan = fixtures.FIXTURE_LEND_BORROW_RECORDS.find((l) => l.id === loanId);
        const contact = fixtures.FIXTURE_CONTACTS.find((c) => c.id === loan?.contact_id);
        const phone = contact?.phone?.replace(/\D/g, '') || '919820012345';
        const rem = loan?.remaining_amount || 0;
        const msg = `Hi ${loan?.contact_name || 'Friend'}! Just a friendly reminder about the ₹${rem.toLocaleString('en-IN')} remaining from the amount you borrowed. Please let me know when you can make the repayment. Thanks!`;
        return {
          loan_id: loanId,
          contact_id: loan?.contact_id || null,
          contact_name: loan?.contact_name || 'Contact',
          contact_phone: phone,
          raw_phone: contact?.phone || null,
          has_valid_phone: Boolean(phone),
          phone_validation_error: phone ? null : 'No phone number saved',
          outstanding_amount: rem,
          due_date: loan?.due_date || null,
          default_message: msg,
          whatsapp_url: `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`,
          is_fully_repaid: rem <= 0,
          can_send_reminder: rem > 0 && Boolean(phone),
        };
      }
      return await api.lendBorrowApi.getReminderPreview(loanId);
    },
    enabled: Boolean(loanId) && enabled,
    retry: 1,
  });
}

export function useConfirmReminderMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async ({ loanId, payload }: { loanId: string; payload: api.ConfirmReminderPayload }) => {
      if (isDesignMode) {
        return {
          id: `rem_${Date.now()}`,
          loan_id: loanId,
          user_id: 'usr_fixture_01',
          contact_name: 'Recipient',
          contact_phone: payload.phone || null,
          channel: 'whatsapp',
          amount: 20000,
          message: payload.message,
          status: payload.status || 'user_confirmed_sent',
          created_at: new Date().toISOString(),
        };
      }
      return await api.lendBorrowApi.confirmReminder(loanId, payload);
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lend-borrow'] });
      queryClient.invalidateQueries({ queryKey: ['reminders', variables.loanId] });
      queryClient.invalidateQueries({ queryKey: ['lend-borrow', variables.loanId, 'reminder-preview'] });
    },
  });
}

export function useRemindersQuery(loanId: string, enabled = true) {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: ['reminders', loanId],
    queryFn: async () => {
      if (isDesignMode) {
        return [];
      }
      return await api.lendBorrowApi.getReminders(loanId);
    },
    enabled: Boolean(loanId) && enabled,
    retry: 1,
  });
}


// ----------------------------------------------------
// Bank Statements Queries & Mutations
// ----------------------------------------------------
export function useBankStatementsQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.bankStatements,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_STATEMENTS;
      }
      return await api.bankStatementsApi.getStatements();
    },
    retry: 1,
  });
}

export function useUploadBankStatementMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async ({ file, bankName }: { file: File; bankName?: string }) => {
      if (isDesignMode) {
        return fixtures.FIXTURE_STATEMENTS[0];
      }
      return await api.bankStatementsApi.uploadStatement(file, bankName);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.bankStatements });
    },
  });
}

export function useImportBankTransactionsMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.ImportTransactionsPayload) => {
      if (isDesignMode) {
        return { imported_count: payload.transactions.length };
      }
      return await api.bankStatementsApi.importTransactions(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.bankStatements });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['budgets'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.moneyBuddyContext });
    },
  });
}

// ----------------------------------------------------
// AI Money Buddy Queries & Mutations
// ----------------------------------------------------
export function useMoneyBuddyContextQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.moneyBuddyContext,
    queryFn: async () => {
      if (isDesignMode) {
        return {
          total_income: 51225,
          total_expenses: 23258.66,
          net_balance: 27966.34,
          savings_rate: 54.6,
          transaction_count: 80,
          top_categories: [],
          total_receivable: 0,
          total_payable: 0,
          net_ledger_balance: 0,
          active_loans: [],
          budgets: [],
        };
      }
      return await api.moneyBuddyApi.getContext();
    },
    retry: 1,
  });
}

export function useMoneyBuddyMessagesQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.moneyBuddyMessages,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_CHAT_MESSAGES;
      }
      return await api.moneyBuddyApi.getMessages();
    },
    retry: 1,
  });
}

export function useSendMoneyBuddyMessageMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.SendMessagePayload) => {
      if (isDesignMode) {
        // Design preview simulated smart reply
        return {
          id: `msg_${Date.now()}`,
          role: 'assistant' as const,
          content: `Here is the financial analysis for "${payload.message}": Based on your active ledger and current spending trend of ₹88,400, your discretionary liquidity is optimal. Your projected month-end savings remains on target at ₹1,76,600.`,
          timestamp: new Date().toISOString(),
          insight_cards: [
            {
              title: 'Recommended Action',
              type: 'tip' as const,
              summary: 'Review your upcoming receivables before scheduling large investments.',
              metric: 'Safe Runway: 142 days',
            },
          ],
          suggested_followups: [
            'Break down my discretionary spend',
            'How much can I allocate to SIP?',
          ],
        };
      }
      return await api.moneyBuddyApi.sendMessage(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.moneyBuddyMessages });
    },
  });
}

// ----------------------------------------------------
// Analytics Query
// ----------------------------------------------------
export function useAnalyticsQuery(range: '30d' | '90d' | '6m' | '1y' | 'all' = 'all') {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.analytics(range),
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_ANALYTICS;
      }
      return await api.analyticsApi.getAnalytics(range);
    },
    retry: 1,
  });
}

// ----------------------------------------------------
// Budgets Queries & Mutations
// ----------------------------------------------------
export function useBudgetsQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.budgets,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_BUDGETS;
      }
      return await api.budgetsApi.getBudgets();
    },
    retry: 1,
  });
}

export function useCreateBudgetMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (payload: api.CreateBudgetPayload) => {
      if (isDesignMode) {
        return {
          id: `bg_${Date.now()}`,
          user_id: 'usr_fixture_01',
          name: payload.name,
          category: payload.category as any,
          limit_amount: payload.limit_amount,
          spent_amount: 0,
          remaining_amount: payload.limit_amount,
          period: payload.period,
          alert_threshold: payload.alert_threshold || 80,
          is_exceeded: false,
          start_date: new Date().toISOString().split('T')[0],
          end_date: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
          created_at: new Date().toISOString(),
        };
      }
      return await api.budgetsApi.createBudget(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.budgets });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

// ----------------------------------------------------
// Insights & Forecast Queries
// ----------------------------------------------------
export function useInsightsQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.insights,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_INSIGHTS;
      }
      return await api.insightsApi.getInsights();
    },
    retry: 1,
  });
}

export function useForecastQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.forecast,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_FORECAST;
      }
      return await api.insightsApi.getForecast();
    },
    retry: 1,
  });
}

// ----------------------------------------------------
// Notifications Queries & Mutations
// ----------------------------------------------------
export function useNotificationsQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.notifications,
    queryFn: async () => {
      if (isDesignMode) {
        return fixtures.FIXTURE_NOTIFICATIONS;
      }
      return await api.notificationsApi.getNotifications();
    },
    retry: 1,
  });
}

export function useMarkNotificationAsReadMutation() {
  const queryClient = useQueryClient();
  const { isDesignMode } = useDesignMode();

  return useMutation({
    mutationFn: async (id: string) => {
      if (isDesignMode) return { success: true };
      return await api.notificationsApi.markAsRead(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
}

// ----------------------------------------------------
// User Settings Queries & Mutations
// ----------------------------------------------------
export function useUserPreferencesQuery() {
  const { isDesignMode } = useDesignMode();

  return useQuery({
    queryKey: queryKeys.preferences,
    queryFn: async () => {
      if (isDesignMode) {
        return {
          currency: 'INR' as const,
          date_format: 'DD/MM/YYYY' as const,
          language: 'English (US)',
          theme: 'light' as const,
          email_notifications: {
            due_dates: true,
            budget_alerts: true,
            monthly_summary: true,
            product_updates: false,
          },
          push_notifications: {
            due_dates: true,
            budget_alerts: true,
            ledger_entries: true,
          },
          privacy: {
            share_anonymous_insights: false,
            enable_ai_statement_parsing: true,
          },
        };
      }
      return await api.settingsApi.getPreferences();
    },
    retry: 1,
  });
}

