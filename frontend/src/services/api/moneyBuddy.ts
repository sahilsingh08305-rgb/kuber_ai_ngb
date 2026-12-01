import { apiClient } from './client';
import { ChatMessage, SuggestedQuestion, MoneyBuddyFinancialContext } from '@/types';

export interface SendMessagePayload {
  message: string;
  context?: {
    current_page?: string;
  };
}

export const moneyBuddyApi = {
  getContext: async (): Promise<MoneyBuddyFinancialContext> => {
    const res = await apiClient.get<MoneyBuddyFinancialContext>('/money-buddy/context');
    return res.data;
  },

  getMessages: async (): Promise<ChatMessage[]> => {
    const res = await apiClient.get<ChatMessage[]>('/money-buddy/messages');
    return res.data;
  },

  sendMessage: async (payload: SendMessagePayload): Promise<ChatMessage> => {
    const res = await apiClient.post<ChatMessage>('/money-buddy/chat', payload);
    return res.data;
  },

  getSuggestedQuestions: async (): Promise<SuggestedQuestion[]> => {
    const res = await apiClient.get<SuggestedQuestion[]>('/money-buddy/suggested-questions');
    return res.data;
  },

  clearHistory: async (): Promise<{ success: boolean }> => {
    const res = await apiClient.delete('/money-buddy/history');
    return res.data;
  },
};

