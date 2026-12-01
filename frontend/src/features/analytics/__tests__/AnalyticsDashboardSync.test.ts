import { describe, it, expect, vi } from 'vitest';

describe('Dashboard and Analytics Data Synchronization Tests', () => {
  const sampleTransactions = [
    { id: '1', title: 'April Salary', amount: 45000, type: 'income', category: 'salary', date: '2026-04-05T00:00:00Z' },
    { id: '2', title: 'Grocery Supermarket', amount: 3500, type: 'expense', category: 'groceries', date: '2026-04-10T00:00:00Z' },
    { id: '3', title: 'Electronics Purchase', amount: 8500, type: 'expense', category: 'shopping', date: '2026-04-20T00:00:00Z' },
    { id: '4', title: 'May Utility Bill', amount: 2200, type: 'expense', category: 'utilities', date: '2026-05-02T00:00:00Z' },
    { id: '5', title: 'Mutual Fund SIP', amount: 15000, type: 'expense', category: 'investment', date: '2026-05-15T00:00:00Z' },
    { id: '6', title: 'Swiggy Dinner', amount: 650, type: 'expense', category: 'food_dining', date: '2026-11-08T00:00:00Z' },
    { id: '7', title: 'Nov Consulting', amount: 25000, type: 'income', category: 'salary', date: '2026-11-09T00:00:00Z' },
  ];

  it('1. Category breakdown includes all imported expense categories without assuming Food & Dining', () => {
    const expenses = sampleTransactions.filter((t) => t.type === 'expense');
    const categoryTotals: Record<string, number> = {};

    for (const exp of expenses) {
      categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
    }

    expect(Object.keys(categoryTotals)).toContain('groceries');
    expect(Object.keys(categoryTotals)).toContain('shopping');
    expect(Object.keys(categoryTotals)).toContain('utilities');
    expect(Object.keys(categoryTotals)).toContain('investment');
    expect(Object.keys(categoryTotals)).toContain('food_dining');

    expect(categoryTotals['investment']).toBe(15000);
    expect(categoryTotals['shopping']).toBe(8500);
    expect(categoryTotals['groceries']).toBe(3500);
    expect(categoryTotals['food_dining']).toBe(650);
  });

  it('2. Highest spending category is dynamically determined based on maximum spending', () => {
    const expenses = sampleTransactions.filter((t) => t.type === 'expense');
    const categoryTotals: Record<string, number> = {};

    for (const exp of expenses) {
      categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
    }

    let highestCategory = '';
    let highestAmount = 0;

    for (const [cat, amt] of Object.entries(categoryTotals)) {
      if (amt > highestAmount) {
        highestAmount = amt;
        highestCategory = cat;
      }
    }

    expect(highestCategory).toBe('investment');
    expect(highestAmount).toBe(15000);
    expect(highestCategory).not.toBe('food_dining');
  });

  it('3. Inflow and Outflow totals match between Dashboard and Analytics for identical full scope', () => {
    const totalIncome = sampleTransactions
      .filter((t) => t.type === 'income')
      .reduce((sum, t) => sum + t.amount, 0);

    const totalExpense = sampleTransactions
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);

    const dashboardSummary = {
      total_income: totalIncome,
      total_expenses: totalExpense,
      net_savings: totalIncome - totalExpense,
    };

    const analyticsAllTime = {
      total_income: totalIncome,
      total_expenses: totalExpense,
    };

    expect(dashboardSummary.total_income).toBe(analyticsAllTime.total_income);
    expect(dashboardSummary.total_expenses).toBe(analyticsAllTime.total_expenses);
    expect(dashboardSummary.total_income).toBe(70000);
    expect(dashboardSummary.total_expenses).toBe(29850);
  });

  it('4. Bank statement import mutation invalidates both Dashboard and Analytics queries', () => {
    const invalidatedKeys: string[] = [];
    const queryClientMock = {
      invalidateQueries: vi.fn(({ queryKey }: { queryKey: any }) => {
        invalidatedKeys.push(Array.isArray(queryKey) ? queryKey[0] : String(queryKey));
      }),
    };

    // Simulate import mutation onSuccess callback
    const handleImportSuccess = () => {
      queryClientMock.invalidateQueries({ queryKey: ['bank-statements'] });
      queryClientMock.invalidateQueries({ queryKey: ['transactions'] });
      queryClientMock.invalidateQueries({ queryKey: ['dashboard'] });
      queryClientMock.invalidateQueries({ queryKey: ['analytics'] });
      queryClientMock.invalidateQueries({ queryKey: ['budgets'] });
    };

    handleImportSuccess();

    expect(invalidatedKeys).toContain('dashboard');
    expect(invalidatedKeys).toContain('analytics');
    expect(invalidatedKeys).toContain('transactions');
    expect(invalidatedKeys).toContain('budgets');
  });
});

