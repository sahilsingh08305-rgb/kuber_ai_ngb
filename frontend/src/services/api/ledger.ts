import { apiClient } from './client';
import { LedgerContact, LedgerEntry } from '@/types';

export interface CreateContactPayload {
  name: string;
  phone?: string;
  email?: string;
  relationship?: string;
}

export interface CreateLedgerEntryPayload {
  contact_id: string;
  amount: number;
  entry_type: 'gave' | 'received' | 'settlement' | 'expense_split';
  description: string;
  date: string;
  due_date?: string;
  notes?: string;
}

export interface SettleBalancePayload {
  contact_id: string;
  amount: number;
  date: string;
  payment_method?: string;
  notes?: string;
}

export const ledgerApi = {
  getContacts: async (): Promise<LedgerContact[]> => {
    const res = await apiClient.get<LedgerContact[]>('/ledger/contacts');
    return res.data;
  },

  getContactById: async (id: string): Promise<LedgerContact> => {
    const res = await apiClient.get<LedgerContact>(`/ledger/contacts/${id}`);
    return res.data;
  },

  createContact: async (payload: CreateContactPayload): Promise<LedgerContact> => {
    const res = await apiClient.post<LedgerContact>('/ledger/contacts', payload);
    return res.data;
  },

  getContactEntries: async (contactId: string): Promise<LedgerEntry[]> => {
    const res = await apiClient.get<LedgerEntry[]>(`/ledger/contacts/${contactId}/entries`);
    return res.data;
  },

  createEntry: async (payload: CreateLedgerEntryPayload): Promise<LedgerEntry> => {
    const res = await apiClient.post<LedgerEntry>('/ledger/entries', payload);
    return res.data;
  },

  settleContactBalance: async (payload: SettleBalancePayload): Promise<LedgerEntry> => {
    const res = await apiClient.post<LedgerEntry>('/ledger/settle', payload);
    return res.data;
  },
};

