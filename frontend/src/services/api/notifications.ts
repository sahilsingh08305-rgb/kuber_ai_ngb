import { apiClient } from './client';
import { NotificationItem } from '@/types';

export const notificationsApi = {
  getNotifications: async (): Promise<NotificationItem[]> => {
    const res = await apiClient.get<NotificationItem[]>('/notifications');
    return res.data;
  },

  markAsRead: async (id: string): Promise<{ success: boolean }> => {
    const res = await apiClient.post(`/notifications/${id}/read`);
    return res.data;
  },

  markAllAsRead: async (): Promise<{ success: boolean }> => {
    const res = await apiClient.post('/notifications/read-all');
    return res.data;
  },

  clearNotification: async (id: string): Promise<{ success: boolean }> => {
    const res = await apiClient.delete(`/notifications/${id}`);
    return res.data;
  },
};

