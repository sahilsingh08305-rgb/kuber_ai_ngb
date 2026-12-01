import { apiClient } from './client';
import { Budget } from '@/types';

export interface CreateBudgetPayload {
  category: string;
  name: string;
  limit_amount: number;
  period: 'monthly' | 'weekly' | 'yearly';
  alert_threshold?: number;
}

export interface UpdateBudgetPayload extends Partial<CreateBudgetPayload> {
  id: string;
}

export const budgetsApi = {
  getBudgets: async (): Promise<Budget[]> => {
    const res = await apiClient.get<Budget[]>('/budgets');
    return res.data;
  },

  createBudget: async (payload: CreateBudgetPayload): Promise<Budget> => {
    const res = await apiClient.post<Budget>('/budgets', payload);
    return res.data;
  },

  updateBudget: async ({ id, ...payload }: UpdateBudgetPayload): Promise<Budget> => {
    const res = await apiClient.put<Budget>(`/budgets/${id}`, payload);
    return res.data;
  },

  deleteBudget: async (id: string): Promise<{ success: boolean }> => {
    const res = await apiClient.delete(`/budgets/${id}`);
    return res.data;
  },
};

