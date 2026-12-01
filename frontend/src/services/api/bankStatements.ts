import { apiClient } from './client';
import { BankStatement, ParsedBankTransaction } from '@/types';

export interface ImportTransactionsPayload {
  statement_id: string;
  transactions: ParsedBankTransaction[];
}

export const bankStatementsApi = {
  getStatements: async (): Promise<BankStatement[]> => {
    const res = await apiClient.get<BankStatement[]>('/bank-statements');
    return res.data;
  },

  getStatementById: async (id: string): Promise<BankStatement> => {
    const res = await apiClient.get<BankStatement>(`/bank-statements/${id}`);
    return res.data;
  },

  uploadStatement: async (file: File, bankName?: string): Promise<BankStatement> => {
    const formData = new FormData();
    formData.append('file', file);
    if (bankName) formData.append('bank_name', bankName);

    const res = await apiClient.post<BankStatement>('/bank-statements/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },

  importTransactions: async (payload: ImportTransactionsPayload): Promise<{ imported_count: number }> => {
    const res = await apiClient.post('/bank-statements/import', payload);
    return res.data;
  },

  deleteStatement: async (id: string): Promise<{ success: boolean }> => {
    const res = await apiClient.delete(`/bank-statements/${id}`);
    return res.data;
  },
};

