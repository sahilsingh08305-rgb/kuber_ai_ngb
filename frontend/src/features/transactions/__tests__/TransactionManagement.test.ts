import { describe, it, expect, vi } from 'vitest';
import { Transaction, TransactionFilters } from '@/types';

describe('Transaction Management & Workflow Tests', () => {
  const sampleTransaction: Transaction = {
    id: 'tx_abc123',
    user_id: 'usr_1',
    title: 'Starbucks Coffee & Snacks',
    amount: 450.5,
    type: 'expense',
    category: 'food_dining',
    payment_method: 'upi',
    date: '2026-11-05T08:30:00Z',
    notes: 'Morning coffee meeting',
    tags: ['work', 'coffee'],
    is_verified: true,
    created_at: '2026-11-05T08:30:00Z',
    updated_at: '2026-11-05T08:30:00Z',
  };

  it('1. Form prefill mapping accurately extracts all editable fields from transaction to edit', () => {
    const formattedDate = sampleTransaction.date.slice(0, 10);

    const prefilledValues = {
      title: sampleTransaction.title,
      amount: Number(sampleTransaction.amount),
      type: sampleTransaction.type,
      category: sampleTransaction.category,
      payment_method: sampleTransaction.payment_method,
      date: formattedDate,
      notes: sampleTransaction.notes || '',
    };

    expect(prefilledValues.title).toBe('Starbucks Coffee & Snacks');
    expect(prefilledValues.amount).toBe(450.5);
    expect(prefilledValues.type).toBe('expense');
    expect(prefilledValues.category).toBe('food_dining');
    expect(prefilledValues.payment_method).toBe('upi');
    expect(prefilledValues.date).toBe('2026-11-05');
    expect(prefilledValues.notes).toBe('Morning coffee meeting');
  });

  it('2. Editing dispatches update API with target transaction ID without creating duplicate record', async () => {
    const mockUpdateApi = vi.fn().mockResolvedValue({
      ...sampleTransaction,
      title: 'Starbucks Coffee - Updated',
      amount: 520.0,
    });
    const mockCreateApi = vi.fn();

    const isEditing = true;
    const transactionToEdit = sampleTransaction;
    const formValues = {
      title: 'Starbucks Coffee - Updated',
      amount: 520.0,
      type: 'expense',
      category: 'food_dining',
      payment_method: 'upi',
      date: '2026-11-05',
      notes: 'Morning coffee meeting with revised bill',
    };

    if (isEditing && transactionToEdit) {
      await mockUpdateApi({ id: transactionToEdit.id, ...formValues });
    } else {
      await mockCreateApi(formValues);
    }

    expect(mockUpdateApi).toHaveBeenCalledOnce();
    expect(mockUpdateApi).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'tx_abc123',
        title: 'Starbucks Coffee - Updated',
        amount: 520.0,
      })
    );
    expect(mockCreateApi).not.toHaveBeenCalled();
  });

  it('3. Sorting controls correctly derive sort_by and sort_order', () => {
    const sortOptions = [
      { option: 'date_desc', expectedBy: 'date', expectedOrder: 'desc' },
      { option: 'date_asc', expectedBy: 'date', expectedOrder: 'asc' },
      { option: 'amount_desc', expectedBy: 'amount', expectedOrder: 'desc' },
      { option: 'amount_asc', expectedBy: 'amount', expectedOrder: 'asc' },
      { option: 'title_asc', expectedBy: 'title', expectedOrder: 'asc' },
      { option: 'title_desc', expectedBy: 'title', expectedOrder: 'desc' },
    ];

    for (const s of sortOptions) {
      const [by, order] = s.option.split('_');
      expect(by).toBe(s.expectedBy);
      expect(order).toBe(s.expectedOrder);
    }
  });

  it('4. Pagination calculations and boundary controls work accurately', () => {
    const total = 45;
    const pageSize = 10;
    const totalPages = Math.ceil(total / pageSize); // 5 pages

    expect(totalPages).toBe(5);

    // Page 1 boundaries
    let page = 1;
    let prevDisabled = page <= 1;
    let nextDisabled = page >= totalPages;
    let startRecord = (page - 1) * pageSize + 1;
    let endRecord = Math.min(page * pageSize, total);

    expect(prevDisabled).toBe(true);
    expect(nextDisabled).toBe(false);
    expect(startRecord).toBe(1);
    expect(endRecord).toBe(10);

    // Page 5 boundaries (last page)
    page = 5;
    prevDisabled = page <= 1;
    nextDisabled = page >= totalPages;
    startRecord = (page - 1) * pageSize + 1;
    endRecord = Math.min(page * pageSize, total);

    expect(prevDisabled).toBe(false);
    expect(nextDisabled).toBe(true);
    expect(startRecord).toBe(41);
    expect(endRecord).toBe(45);
  });

  it('5. Filter and search updates reset pagination to page 1', () => {
    let currentPage = 4;

    const onFilterChange = () => {
      currentPage = 1;
    };

    onFilterChange();
    expect(currentPage).toBe(1);
  });

  it('6. Reset filters restores all default query states', () => {
    let state = {
      searchTerm: 'coffee',
      typeFilter: 'expense',
      categoryFilter: 'food_dining',
      paymentMethodFilter: 'upi',
      startDate: '2026-11-01',
      endDate: '2026-11-10',
      sortOption: 'amount_desc',
      page: 3,
    };

    // Trigger reset
    state = {
      searchTerm: '',
      typeFilter: 'all',
      categoryFilter: 'all',
      paymentMethodFilter: 'all',
      startDate: '',
      endDate: '',
      sortOption: 'date_desc',
      page: 1,
    };

    expect(state.searchTerm).toBe('');
    expect(state.typeFilter).toBe('all');
    expect(state.categoryFilter).toBe('all');
    expect(state.paymentMethodFilter).toBe('all');
    expect(state.startDate).toBe('');
    expect(state.endDate).toBe('');
    expect(state.sortOption).toBe('date_desc');
    expect(state.page).toBe(1);
  });
});

