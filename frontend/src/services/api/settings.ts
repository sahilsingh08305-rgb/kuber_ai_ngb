import { apiClient } from './client';
import { UserPreferences, UserSession } from '@/types';

export interface UpdateProfilePayload {
  full_name?: string;
  phone_number?: string;
  avatar_url?: string;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

export const settingsApi = {
  getPreferences: async (): Promise<UserPreferences> => {
    const res = await apiClient.get<UserPreferences>('/settings/preferences');
    return res.data;
  },

  updatePreferences: async (preferences: Partial<UserPreferences>): Promise<UserPreferences> => {
    const res = await apiClient.patch<UserPreferences>('/settings/preferences', preferences);
    return res.data;
  },

  updateProfile: async (payload: UpdateProfilePayload) => {
    const res = await apiClient.patch('/settings/profile', payload);
    return res.data;
  },

  changePassword: async (payload: ChangePasswordPayload) => {
    const res = await apiClient.post('/settings/change-password', payload);
    return res.data;
  },

  getActiveSessions: async (): Promise<UserSession[]> => {
    const res = await apiClient.get<UserSession[]>('/settings/sessions');
    return res.data;
  },

  revokeSession: async (sessionId: string) => {
    const res = await apiClient.delete(`/settings/sessions/${sessionId}`);
    return res.data;
  },

  exportUserData: async (format: 'json' | 'csv' | 'pdf'): Promise<Blob> => {
    const res = await apiClient.get(`/settings/export?format=${format}`, {
      responseType: 'blob',
    });
    return res.data;
  },
};

