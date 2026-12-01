import React, { Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { LandingPage } from '@/features/landing/LandingPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { NotFoundPage } from '@/features/common/NotFoundPage';
import { AppLayout } from '@/components/layout/AppLayout';

// Lazy-loaded application feature modules for code splitting and fast initial page load
const DashboardPage = React.lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const TransactionsPage = React.lazy(() =>
  import('@/features/transactions/TransactionsPage').then((m) => ({ default: m.TransactionsPage }))
);
const LedgerPage = React.lazy(() =>
  import('@/features/ledger/LedgerPage').then((m) => ({ default: m.LedgerPage }))
);
const LendBorrowPage = React.lazy(() =>
  import('@/features/lend-borrow/LendBorrowPage').then((m) => ({ default: m.LendBorrowPage }))
);
const BankStatementsPage = React.lazy(() =>
  import('@/features/bank-statements/BankStatementsPage').then((m) => ({ default: m.BankStatementsPage }))
);
const MoneyBuddyPage = React.lazy(() =>
  import('@/features/money-buddy/MoneyBuddyPage').then((m) => ({ default: m.MoneyBuddyPage }))
);
const AnalyticsPage = React.lazy(() =>
  import('@/features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const BudgetsPage = React.lazy(() =>
  import('@/features/budgets/BudgetsPage').then((m) => ({ default: m.BudgetsPage }))
);
const InsightsPage = React.lazy(() =>
  import('@/features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage }))
);
const NotificationsPage = React.lazy(() =>
  import('@/features/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const SettingsPage = React.lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="flex h-[50vh] w-full flex-col items-center justify-center gap-3">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
    <span className="text-xs font-medium text-slate-500">Loading module...</span>
  </div>
);

export const router = createBrowserRouter([
  // Public Pages
  {
    path: '/',
    element: <LandingPage />,
  },
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/register',
    element: <RegisterPage />,
  },
  {
    path: '/forgot-password',
    element: <ForgotPasswordPage />,
  },
  {
    path: '/reset-password',
    element: <ResetPasswordPage />,
  },

  // Main Application Shell & Protected Routes
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <Navigate to="/app/dashboard" replace />,
      },
      {
        path: 'dashboard',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <DashboardPage />
          </Suspense>
        ),
      },
      {
        path: 'transactions',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <TransactionsPage />
          </Suspense>
        ),
      },
      {
        path: 'ledger',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <LedgerPage />
          </Suspense>
        ),
      },
      {
        path: 'lend-borrow',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <LendBorrowPage />
          </Suspense>
        ),
      },
      {
        path: 'bank-statements',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <BankStatementsPage />
          </Suspense>
        ),
      },
      {
        path: 'money-buddy',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <MoneyBuddyPage />
          </Suspense>
        ),
      },
      {
        path: 'analytics',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <AnalyticsPage />
          </Suspense>
        ),
      },
      {
        path: 'budgets',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <BudgetsPage />
          </Suspense>
        ),
      },
      {
        path: 'insights',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <InsightsPage />
          </Suspense>
        ),
      },
      {
        path: 'notifications',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <NotificationsPage />
          </Suspense>
        ),
      },
      {
        path: 'settings',
        element: (
          <Suspense fallback={<RouteLoadingFallback />}>
            <SettingsPage />
          </Suspense>
        ),
      },
    ],
  },

  // 404 Catch All
  {
    path: '*',
    element: <NotFoundPage />,
  },
]);
