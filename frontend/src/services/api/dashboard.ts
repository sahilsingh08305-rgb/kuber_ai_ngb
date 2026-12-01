import { apiClient } from './client';
import { DashboardData } from '@/types';

export const dashboardApi = {
  getDashboardData: async (): Promise<DashboardData> => {
    const res = await apiClient.get<DashboardData>('/dashboard');
    return res.data;
  },
};

