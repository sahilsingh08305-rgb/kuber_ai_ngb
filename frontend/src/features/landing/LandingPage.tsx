import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Sparkles,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Users2,
  Bot,
  PieChart,
  FileSpreadsheet,
  CheckCircle2,
  Lock,
  ArrowUpRight,
  Clock,
  Layers,
  ChevronRight,
  DollarSign,
  Smartphone,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { formatCurrency } from '@/lib/utils';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 selection:bg-blue-600 selection:text-white">
      {/* 1. Public Navbar */}
      <PublicNavbar />

      {/* 2 & 3. Hero Section with Floating Financial Dashboard Preview */}
      <section className="relative overflow-hidden pt-12 pb-20 lg:pt-20 lg:pb-32">
        {/* Subtle background glow blobs */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[500px] bg-gradient-to-tr from-blue-200/40 via-indigo-100/30 to-sky-100/20 blur-3xl rounded-full pointer-events-none -z-10" />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50/90 px-4 py-1.5 text-xs font-semibold text-blue-700 shadow-soft-sm">
              <Sparkles className="h-3.5 w-3.5 text-blue-600 fill-blue-500/20" />
              <span>Next-Generation AI Financial Suite</span>
              <span className="flex h-1.5 w-1.5 rounded-full bg-blue-600 animate-pulse" />
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl lg:text-7xl text-slate-900 leading-[1.15]">
              Master Your Wealth. <br />
              <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-500 bg-clip-text text-transparent">
                Simplify Every Ledger.
              </span>
            </h1>

            <p className="text-lg sm:text-xl text-slate-600 leading-relaxed max-w-2xl mx-auto">
              Kuber AI combines automated bank statement parsing, person-to-person social lending ledgers, and an intelligent AI Money Buddy into one unified, elegant workspace.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
              <Link to="/register" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto rounded-2xl shadow-soft font-bold px-8 text-base">
                  Get Started Free
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/app/dashboard" className="w-full sm:w-auto">
                <Button size="lg" variant="outline" className="w-full sm:w-auto rounded-2xl font-bold px-8 text-base bg-white">
                  Live Interactive Demo
                  <ArrowUpRight className="ml-2 h-4 w-4 text-slate-400" />
                </Button>
              </Link>
            </div>

            <div className="flex items-center justify-center gap-6 pt-4 text-xs font-medium text-slate-500">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> No credit card required
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-blue-500" /> Bank-grade encryption
              </span>
              <span className="flex items-center gap-1.5 hidden sm:inline-flex">
                <Bot className="h-4 w-4 text-purple-500" /> AI-powered assistant
              </span>
            </div>
          </div>

          {/* Interactive Financial Dashboard Preview with Floating Widgets */}
          <div className="relative mt-16 lg:mt-24 max-w-5xl mx-auto">
            {/* Main Mockup Card Container */}
            <div className="rounded-3xl border border-slate-200/80 bg-white/80 p-3 sm:p-5 shadow-floating backdrop-blur-xl">
              <div className="rounded-2xl border border-slate-100 bg-slate-900 text-white overflow-hidden p-6 sm:p-8 shadow-inner">
                {/* Header within preview */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-800 gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-white shadow-soft">
                      KA
                    </div>
                    <div>
                      <h4 className="font-bold text-white text-base">Alex Morgan&apos;s Portfolio</h4>
                      <p className="text-xs text-slate-400 font-mono">Net Worth: ₹3,84,520 • Synced with Kuber AI</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                      Live Ledger Synced
                    </span>
                  </div>
                </div>

                {/* Dashboard Metrics preview grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6">
                  <div className="bg-slate-800/60 rounded-2xl p-4 border border-slate-700/50">
                    <span className="text-xs text-slate-400 font-medium">Total Balance</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-white mt-1">₹3,84,520</p>
                    <span className="text-[11px] text-emerald-400 font-semibold mt-1 inline-flex items-center">
                      +14.2% vs last month
                    </span>
                  </div>
                  <div className="bg-slate-800/60 rounded-2xl p-4 border border-slate-700/50">
                    <span className="text-xs text-slate-400 font-medium">Monthly Inflow</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-white mt-1">₹2,65,000</p>
                    <span className="text-[11px] text-slate-400 font-medium mt-1 inline-block">
                      Salary & Consulting
                    </span>
                  </div>
                  <div className="bg-slate-800/60 rounded-2xl p-4 border border-slate-700/50">
                    <span className="text-xs text-slate-400 font-medium">Money Lent (Receivables)</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-blue-400 mt-1">₹45,000</p>
                    <span className="text-[11px] text-blue-300 font-medium mt-1 inline-block">
                      2 pending from friends
                    </span>
                  </div>
                  <div className="bg-slate-800/60 rounded-2xl p-4 border border-slate-700/50">
                    <span className="text-xs text-slate-400 font-medium">Money Borrowed (Payables)</span>
                    <p className="text-xl sm:text-2xl font-extrabold text-amber-400 mt-1">₹15,000</p>
                    <span className="text-[11px] text-amber-300 font-medium mt-1 inline-block">
                      Due Nov 18 (Sameer)
                    </span>
                  </div>
                </div>

                {/* Mini Graph visual preview */}
                <div className="mt-6 rounded-2xl bg-slate-800/30 border border-slate-700/30 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                    <span className="font-semibold text-slate-300">Income vs Expenses (6-Month Trajectory)</span>
                    <span className="text-emerald-400 font-bold">Savings Rate: 66.6%</span>
                  </div>
                  <div className="h-20 w-full flex items-end gap-2 sm:gap-4 pt-4">
                    {[
                      { m: 'May', inc: 70, exp: 28 },
                      { m: 'Jun', inc: 76, exp: 30 },
                      { m: 'Jul', inc: 82, exp: 29 },
                      { m: 'Aug', inc: 80, exp: 35 },
                      { m: 'Sep', inc: 88, exp: 31 },
                      { m: 'Oct', inc: 96, exp: 33 },
                    ].map((b, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <div className="w-full flex gap-1 items-end justify-center h-full">
                          <div
                            className="w-1/2 bg-blue-500 rounded-t-sm transition-all hover:bg-blue-400"
                            style={{ height: `${b.inc}%` }}
                          />
                          <div
                            className="w-1/2 bg-rose-400/80 rounded-t-sm transition-all hover:bg-rose-300"
                            style={{ height: `${b.exp}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-500 font-mono">{b.m}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Element 1: Recent Received Repayment */}
            <div className="absolute -top-8 -left-4 sm:-left-8 hidden md:flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-floating animate-float">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 font-bold">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Repayment Received
                </span>
                <p className="text-sm font-bold text-slate-900">+₹10,000 from Vikram</p>
                <span className="text-[10px] text-emerald-600 font-semibold">Ledger balance updated</span>
              </div>
            </div>

            {/* Floating Element 2: AI Money Buddy Recommendation */}
            <div className="absolute -bottom-8 -right-4 sm:-right-8 hidden md:flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-floating animate-float-reverse">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-50 text-purple-600 font-bold">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-purple-600 tracking-wider">
                    Money Buddy
                  </span>
                  <Badge variant="purple" className="text-[9px] py-0 px-1">Active</Badge>
                </div>
                <p className="text-xs font-bold text-slate-800">You can safely invest ₹35,000</p>
                <span className="text-[10px] text-slate-400">142-day runway preserved</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Features Overview */}
      <section id="features" className="py-20 bg-white border-t border-slate-200/80">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="default" className="mb-3">
              Comprehensive Financial Engine
            </Badge>
            <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Everything Your Money Needs in One Intelligent Hub
            </h2>
            <p className="mt-4 text-base text-slate-600">
              Replace fragmented spreadsheets, notebook entries, and messy group chat tallies with our unified financial suite.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <Card hoverEffect className="p-8 space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Users2 className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">Social Financial Ledger</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Track personal loans, split vacations, and dinner balances with friends, roommates, and colleagues with automatic net settlement.
              </p>
              <div className="pt-2 text-xs font-semibold text-blue-600 flex items-center gap-1">
                Explore Ledger features <ChevronRight className="h-4 w-4" />
              </div>
            </Card>

            {/* Feature 2 */}
            <Card hoverEffect className="p-8 space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">AI Money Buddy</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                An AI financial advisor that reads your transaction history, highlights hidden recurring fees, forecasts savings, and drafts polite repayment reminders.
              </p>
              <div className="pt-2 text-xs font-semibold text-purple-600 flex items-center gap-1">
                Chat with Money Buddy <ChevronRight className="h-4 w-4" />
              </div>
            </Card>

            {/* Feature 3 */}
            <Card hoverEffect className="p-8 space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">Smart Bank Statement Parser</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upload bank statement PDFs from HDFC, ICICI, SBI, Axis, or international banks. Kuber AI categorizes entries and flags duplicates instantly.
              </p>
              <div className="pt-2 text-xs font-semibold text-emerald-600 flex items-center gap-1">
                Upload statement demo <ChevronRight className="h-4 w-4" />
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* 5. Social Financial Ledger Explanation */}
      <section id="ledger" className="py-20 bg-slate-50 border-t border-slate-200/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <Badge variant="default">Zero Awkward Money Conversations</Badge>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
                Never Wonder Who Owes Who Ever Again
              </h2>
              <p className="text-slate-600 leading-relaxed">
                Traditional expense splitters create messy isolated groups. Kuber AI maintains a single, continuous, person-wise social financial ledger for each contact.
              </p>

              <div className="space-y-4 pt-2">
                <div className="flex items-start gap-3">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold text-xs mt-0.5">
                    1
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">Person-Centric Balances</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      See exactly how much Vikram owes you or how much you owe Sameer in one glance.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold text-xs mt-0.5">
                    2
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">Partial Repayments & Due Dates</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Log incremental payments via UPI, track remaining balances, and set friendly reminders.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold text-xs mt-0.5">
                    3
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-800">One-Click Settlement</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Record a full or partial settlement that automatically syncs with your main cash flow.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-4">
                <Link to="/app/ledger">
                  <Button className="rounded-xl font-bold">
                    View Social Ledger
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </Link>
              </div>
            </div>

            {/* Visual preview card for ledger */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-floating space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Active Contact Ledgers</h4>
                  <span className="text-xs text-slate-500">Live receivables & payables</span>
                </div>
                <Badge variant="success">Net Receivable: +₹30,000</Badge>
              </div>

              <div className="space-y-3">
                {[
                  { name: 'Vikram Mehta', relation: 'Friend', amount: 20000, type: 'owe_you', due: 'Nov 15' },
                  { name: 'Ananya Roy', relation: 'Colleague', amount: 25000, type: 'owe_you', due: 'Nov 20' },
                  { name: 'Sameer Sen', relation: 'Roommate', amount: -15000, type: 'you_owe', due: 'Nov 18' },
                  { name: 'Priya Sharma', relation: 'Friend', amount: 0, type: 'settled', due: 'Settled' },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
                        {item.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800">{item.name}</p>
                        <span className="text-[10px] text-slate-400">{item.relation} • Due: {item.due}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      {item.amount > 0 ? (
                        <p className="text-xs font-extrabold text-blue-600">+{formatCurrency(item.amount)}</p>
                      ) : item.amount < 0 ? (
                        <p className="text-xs font-extrabold text-amber-600">{formatCurrency(item.amount)}</p>
                      ) : (
                        <p className="text-xs font-bold text-slate-400">Settled (₹0)</p>
                      )}
                      <span className="text-[10px] text-slate-400">
                        {item.amount > 0 ? 'Owes you' : item.amount < 0 ? 'You owe' : 'Balanced'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. AI Money Buddy Introduction */}
      <section id="buddy" className="py-20 bg-white border-t border-slate-200/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Visual Chat Mockup */}
            <div className="rounded-3xl border border-slate-200/80 bg-slate-900 text-white p-6 shadow-floating space-y-4 order-2 lg:order-1">
              <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
                <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-purple-600 to-blue-500 flex items-center justify-center shadow-soft">
                  <Bot className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                    Kuber AI Money Buddy
                    <Badge variant="purple" className="text-[9px] py-0 px-1.5">Online</Badge>
                  </h4>
                  <p className="text-xs text-slate-400">Contextual financial intelligence</p>
                </div>
              </div>

              {/* Chat bubbles */}
              <div className="space-y-3 text-xs">
                <div className="bg-slate-800/80 p-3.5 rounded-2xl rounded-tl-sm text-slate-200 border border-slate-700/60 space-y-2">
                  <p>
                    Hello Alex! You&apos;re currently on track to save <strong>₹1,76,600</strong> this month. However, I noticed you have ₹20,000 in receivables from Vikram Mehta due next week.
                  </p>
                  <div className="rounded-xl bg-purple-500/10 border border-purple-500/20 p-2.5 text-purple-300">
                    💡 <strong>Proactive Suggestion:</strong> Sending a friendly nudge today gives Vikram adequate notice before his Nov 15 due date.
                  </div>
                </div>

                <div className="bg-blue-600 text-white p-3.5 rounded-2xl rounded-tr-sm ml-auto max-w-xs">
                  How much can I safely allocate into Index Funds right now without pinching next month&apos;s expenses?
                </div>

                <div className="bg-slate-800/80 p-3.5 rounded-2xl rounded-tl-sm text-slate-200 border border-slate-700/60">
                  <p>
                    Based on your 142-day runway and upcoming ₹15,000 apartment payable to Sameer, you have <strong>₹35,000</strong> in safe discretionary surplus that can be invested immediately.
                  </p>
                </div>
              </div>
            </div>

            {/* Content Details */}
            <div className="space-y-6 order-1 lg:order-2">
              <Badge variant="purple">Your 24/7 Financial Brain</Badge>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
                Financial Insights That Actually Take Action
              </h2>
              <p className="text-slate-600 leading-relaxed">
                Money Buddy isn&apos;t just another generic chatbot. It connects securely to your local transaction ledger, watches for subscription duplicates, spots spending spikes, and answers complex financial queries instantly.
              </p>

              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-purple-600 shrink-0" />
                  <span className="text-sm font-semibold text-slate-800">
                    Identifies double charges and unused cloud subscriptions
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-purple-600 shrink-0" />
                  <span className="text-sm font-semibold text-slate-800">
                    Calculates safe discretionary spending limits in real-time
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-purple-600 shrink-0" />
                  <span className="text-sm font-semibold text-slate-800">
                    Drafts polite, context-aware repayment reminders
                  </span>
                </div>
              </div>

              <div className="pt-4">
                <Link to="/app/money-buddy">
                  <Button className="rounded-xl font-bold bg-slate-900 hover:bg-slate-800">
                    Try AI Money Buddy
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Financial Analytics Preview */}
      <section id="analytics" className="py-20 bg-slate-50 border-t border-slate-200/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="default" className="mb-3">
              Deep Analytics & Insights
            </Badge>
            <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Turn Raw Expenses Into Clear Financial Freedom
            </h2>
            <p className="mt-4 text-base text-slate-600">
              Interactive charts and category breakdowns give you complete visibility over your financial health.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="p-6 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Category Spread</span>
              <h4 className="text-xl font-bold text-slate-900">Highest Category: Investment</h4>
              <p className="text-xs text-slate-500">
                28.3% of spending goes directly to wealth building via SIPs and long-term equity.
              </p>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden mt-2">
                <div className="h-full bg-blue-600 w-[28.3%]" />
              </div>
            </Card>

            <Card className="p-6 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Savings Trajectory</span>
              <h4 className="text-xl font-bold text-slate-900">66.6% Monthly Savings</h4>
              <p className="text-xs text-slate-500">
                Tracking 12% above your baseline financial goal of 50% monthly net savings.
              </p>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden mt-2">
                <div className="h-full bg-emerald-500 w-[66.6%]" />
              </div>
            </Card>

            <Card className="p-6 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Lend/Borrow Ratio</span>
              <h4 className="text-xl font-bold text-slate-900">3.0x Net Creditor</h4>
              <p className="text-xs text-slate-500">
                You have lent ₹45,000 versus ₹15,000 borrowed, keeping your social ledger heavily positive.
              </p>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden mt-2">
                <div className="h-full bg-indigo-600 w-[75%]" />
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* 8. Security & Privacy Section */}
      <section id="security" className="py-20 bg-white border-t border-slate-200/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <Badge variant="success" className="mb-3">
              Zero-Compromise Security
            </Badge>
            <h2 className="text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Your Financial Data Belongs Only to You
            </h2>
            <p className="mt-4 text-base text-slate-600">
              We hold our security and encryption standards to the same rigorous criteria as national banking systems.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="rounded-2xl border border-slate-200/80 p-6 space-y-3 bg-slate-50/50">
              <Lock className="h-6 w-6 text-blue-600" />
              <h4 className="font-bold text-slate-900 text-sm">AES-256 Encryption</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                All records, statements, and ledger balances are encrypted at rest with military-grade 256-bit keys.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 p-6 space-y-3 bg-slate-50/50">
              <Eye className="h-6 w-6 text-emerald-600" />
              <h4 className="font-bold text-slate-900 text-sm">Zero Data Selling</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                We never monetize your spending records, loan ledgers, or transactions with third-party advertisers.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 p-6 space-y-3 bg-slate-50/50">
              <Smartphone className="h-6 w-6 text-purple-600" />
              <h4 className="font-bold text-slate-900 text-sm">Two-Factor Auth (2FA)</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Protect your account with TOTP authenticator apps for all logins and critical financial actions.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 p-6 space-y-3 bg-slate-50/50">
              <Layers className="h-6 w-6 text-amber-600" />
              <h4 className="font-bold text-slate-900 text-sm">Data Export Freedom</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                Export all your financial records, transactions, and ledger logs at any time in JSON, CSV, or PDF formats.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Final CTA */}
      <section className="py-20 bg-slate-950 text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-900/30 via-indigo-900/20 to-purple-900/30 blur-2xl pointer-events-none" />
        <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <Badge variant="purple" className="mx-auto">
            Ready to Take Command?
          </Badge>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
            Start Mastering Your Financial Destiny Today
          </h2>
          <p className="text-slate-400 max-w-xl mx-auto text-base">
            Join thousands of smart individuals and friends managing their money, social ledgers, and budgets with Kuber AI.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <Link to="/register" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto rounded-2xl font-bold bg-blue-600 hover:bg-blue-700 shadow-soft px-8">
                Create Free Account
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
            <Link to="/login" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full sm:w-auto rounded-2xl font-bold border-slate-700 text-white hover:bg-slate-800 px-8">
                Sign In to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 10. Public Footer */}
      <PublicFooter />
    </div>
  );
};

