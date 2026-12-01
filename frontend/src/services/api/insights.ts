import { apiClient } from './client';
import { FinancialInsight, SpendingForecast } from '@/types';

export const insightsApi = {
  getInsights: async (): Promise<FinancialInsight[]> => {
    const res = await apiClient.get<FinancialInsight[]>('/insights');
    return res.data;
  },

  getForecast: async (): Promise<SpendingForecast> => {
    const res = await apiClient.get<SpendingForecast>('/insights/forecast');
    return res.data;
  },

  dismissInsight: async (id: string): Promise<{ success: boolean }> => {
    const res = await apiClient.post(`/insights/${id}/dismiss`);
    return res.data;
  },
};

