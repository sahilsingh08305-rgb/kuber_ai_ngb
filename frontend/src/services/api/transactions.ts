import { apiClient } from './client';
import { Transaction, TransactionFilters, TransactionListResponse, PaymentScreenshotExtraction } from '@/types';

export interface CreateTransactionPayload {
  title: string;
  amount: number;
  type: string;
  category: string;
  payment_method: string;
  date: string;
  notes?: string;
  tags?: string[];
  contact_id?: string;
}

export interface UpdateTransactionPayload extends Partial<CreateTransactionPayload> {
  id: string;
}

export const transactionsApi = {
  getTransactions: async (filters?: TransactionFilters): Promise<TransactionListResponse> => {
    const res = await apiClient.get<TransactionListResponse>('/transactions', { params: filters });
    return res.data;
  },

  getTransactionById: async (id: string): Promise<Transaction> => {
    const res = await apiClient.get<Transaction>(`/transactions/${id}`);
    return res.data;
  },

  createTransaction: async (payload: CreateTransactionPayload): Promise<Transaction> => {
    const res = await apiClient.post<Transaction>('/transactions', payload);
    return res.data;
  },

  updateTransaction: async ({ id, ...payload }: UpdateTransactionPayload): Promise<Transaction> => {
    const res = await apiClient.put<Transaction>(`/transactions/${id}`, payload);
    return res.data;
  },

  deleteTransaction: async (id: string): Promise<{ success: boolean; id: string }> => {
    const res = await apiClient.delete(`/transactions/${id}`);
    return res.data;
  },

  extractPaymentScreenshot: async (file: File): Promise<PaymentScreenshotExtraction> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<PaymentScreenshotExtraction>(
      '/transactions/extract-payment-screenshot',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return res.data;
  },
};

