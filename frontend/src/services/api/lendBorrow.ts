import { apiClient } from './client';
import { LendBorrowRecord, RepaymentRecord, PaymentReminderRecord, PaymentReminderPreview } from '@/types';

export interface CreateLendBorrowPayload {
  contact_id?: string;
  contact_name: string;
  type: 'lend' | 'borrow';
  principal_amount: number;
  start_date: string;
  due_date: string;
  interest_rate?: number;
  notes?: string;
}

export interface RecordRepaymentPayload {
  loan_id: string;
  amount: number;
  date: string;
  payment_method?: string;
  notes?: string;
}

export interface ConfirmReminderPayload {
  message: string;
  phone?: string | null;
  status?: string;
  idempotency_key?: string;
}

export const lendBorrowApi = {
  getRecords: async (typeFilter?: 'all' | 'lend' | 'borrow'): Promise<LendBorrowRecord[]> => {
    const res = await apiClient.get<LendBorrowRecord[]>('/lend-borrow', {
      params: { type: typeFilter !== 'all' ? typeFilter : undefined },
    });
    return res.data;
  },

  getRecordById: async (id: string): Promise<LendBorrowRecord> => {
    const res = await apiClient.get<LendBorrowRecord>(`/lend-borrow/${id}`);
    return res.data;
  },

  createRecord: async (payload: CreateLendBorrowPayload): Promise<LendBorrowRecord> => {
    const res = await apiClient.post<LendBorrowRecord>('/lend-borrow', payload);
    return res.data;
  },

  recordRepayment: async (payload: RecordRepaymentPayload): Promise<RepaymentRecord> => {
    const res = await apiClient.post<RepaymentRecord>(`/lend-borrow/${payload.loan_id}/repayments`, payload);
    return res.data;
  },

  deleteRecord: async (id: string): Promise<{ success: boolean }> => {
    const res = await apiClient.delete(`/lend-borrow/${id}`);
    return res.data;
  },

  getReminderPreview: async (loanId: string): Promise<PaymentReminderPreview> => {
    const res = await apiClient.get<PaymentReminderPreview>(`/lend-borrow/${loanId}/reminder-preview`);
    return res.data;
  },

  confirmReminder: async (loanId: string, payload: ConfirmReminderPayload): Promise<PaymentReminderRecord> => {
    const res = await apiClient.post<PaymentReminderRecord>(`/lend-borrow/${loanId}/reminders/confirm`, payload);
    return res.data;
  },

  getReminders: async (loanId: string): Promise<PaymentReminderRecord[]> => {
    const res = await apiClient.get<PaymentReminderRecord[]>(`/lend-borrow/${loanId}/reminders`);
    return res.data;
  },
};


