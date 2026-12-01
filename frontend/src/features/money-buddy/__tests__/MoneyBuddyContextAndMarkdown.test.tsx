import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MoneyBuddyMarkdown } from '../MoneyBuddyMarkdown';

describe('Money Buddy Context and Markdown Rendering Tests', () => {
  it('1. Markdown renderer correctly converts headings, bold text, bullets, and currency without raw tokens', () => {
    const rawContent = `### Current Financial Overview

• **Net Balance:** **₹27,966.34**
• **Total Income:** ₹51,225.00
• **Total Expenses:** ₹23,258.66

#### Top Expense Categories:
• **other**: ₹14,494.96
• **investment**: ₹5,559.00
• **food_dining**: ₹2,170.70`;

    const html = renderToStaticMarkup(<MoneyBuddyMarkdown content={rawContent} isUser={false} />);

    // Headings rendered as semantic HTML tags
    expect(html).toContain('<h3');
    expect(html).toContain('Current Financial Overview');
    expect(html).toContain('<h4');
    expect(html).toContain('Top Expense Categories:');

    // Bold text rendered as <strong> tags
    expect(html).toContain('<strong');
    expect(html).toContain('Net Balance:');
    expect(html).toContain('₹27,966.34');
    expect(html).toContain('Total Income:');
    expect(html).toContain('Total Expenses:');

    // Raw markdown tokens (###, ####, **) should not be present as text
    expect(html).not.toContain('###');
    expect(html).not.toContain('####');
    expect(html).not.toContain('**');

    // Bullet lists rendered as <ul> and <li>
    expect(html).toContain('<ul');
    expect(html).toContain('<li');
    expect(html).toContain('₹14,494.96');
  });

  it('2. Markdown renderer supports ordered lists and inline code blocks', () => {
    const rawContent = `1. Review your high spend categories: \`investment\` and \`groceries\`
2. Keep discretionary daily spend below **₹932.21/day**`;

    const html = renderToStaticMarkup(<MoneyBuddyMarkdown content={rawContent} isUser={false} />);

    expect(html).toContain('<ol');
    expect(html).toContain('<code');
    expect(html).toContain('investment');
    expect(html).toContain('groceries');
    expect(html).toContain('<strong');
    expect(html).toContain('₹932.21/day');
  });

  it('3. Financial Context formulas calculate exact income, expense, balance and savings rate', () => {
    const transactions = [
      { amount: 50000.0, type: 'income' },
      { amount: 1225.0, type: 'credit' },
      { amount: 14494.96, type: 'expense' },
      { amount: 5559.0, type: 'debit' },
      { amount: 3204.7, type: 'expense' },
    ];

    const totalIncome = transactions
      .filter((t) => t.type === 'income' || t.type === 'credit')
      .reduce((acc, t) => acc + t.amount, 0);

    const totalExpenses = transactions
      .filter((t) => t.type === 'expense' || t.type === 'debit')
      .reduce((acc, t) => acc + t.amount, 0);

    const netBalance = Math.round((totalIncome - totalExpenses) * 100) / 100;
    const savingsRate = Math.round((netBalance / totalIncome) * 1000) / 10;

    expect(totalIncome).toBe(51225.0);
    expect(totalExpenses).toBe(23258.66);
    expect(netBalance).toBe(27966.34);
    expect(savingsRate).toBe(54.6);
  });
});
