import { apiClient } from './client';
import { AnalyticsSummary } from '@/types';

export const analyticsApi = {
  getAnalytics: async (timeRange: '30d' | '90d' | '6m' | '1y' | 'all' = 'all'): Promise<AnalyticsSummary> => {
    const res = await apiClient.get<AnalyticsSummary>('/analytics', {
      params: { time_range: timeRange },
    });
    return res.data;
  },
};

