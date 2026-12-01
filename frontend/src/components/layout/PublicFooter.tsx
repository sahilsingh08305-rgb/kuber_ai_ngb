import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Shield, Heart, ArrowUpRight } from 'lucide-react';

export const PublicFooter: React.FC = () => {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-5">
          {/* Brand info */}
          <div className="md:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-blue-400">
                <Sparkles className="h-5 w-5 text-blue-400" />
              </div>
              <span className="text-xl font-extrabold tracking-tight text-slate-900">
                Kuber <span className="text-blue-600">AI</span>
              </span>
            </Link>
            <p className="max-w-sm text-sm text-slate-500 leading-relaxed">
              Premium personal finance intelligence and social ledger system. Effortlessly manage expenses, track lending and borrowing with friends, parse bank statements, and optimize your wealth with our AI Money Buddy.
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-400 pt-2">
              <Shield className="h-4 w-4 text-emerald-500" />
              <span>Bank-grade 256-bit AES encryption & local-first security</span>
            </div>
          </div>

          {/* Product links */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Product</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <a href="#features" className="hover:text-blue-600 transition-colors">Smart Transactions</a>
              </li>
              <li>
                <a href="#ledger" className="hover:text-blue-600 transition-colors">Social Ledger</a>
              </li>
              <li>
                <a href="#buddy" className="hover:text-blue-600 transition-colors">AI Money Buddy</a>
              </li>
              <li>
                <a href="#analytics" className="hover:text-blue-600 transition-colors">Wealth Analytics</a>
              </li>
              <li>
                <Link to="/app/bank-statements" className="hover:text-blue-600 transition-colors flex items-center gap-1">
                  Statement Parser <ArrowUpRight className="h-3 w-3" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Quick Access to App */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Application</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <Link to="/app/dashboard" className="hover:text-blue-600 transition-colors">Dashboard</Link>
              </li>
              <li>
                <Link to="/app/transactions" className="hover:text-blue-600 transition-colors">Transactions</Link>
              </li>
              <li>
                <Link to="/app/lend-borrow" className="hover:text-blue-600 transition-colors">Lend & Borrow</Link>
              </li>
              <li>
                <Link to="/app/budgets" className="hover:text-blue-600 transition-colors">Budgets</Link>
              </li>
              <li>
                <Link to="/app/settings" className="hover:text-blue-600 transition-colors">Settings</Link>
              </li>
            </ul>
          </div>

          {/* Legal & Security */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Legal & Trust</h4>
            <ul className="space-y-2 text-sm text-slate-600">
              <li>
                <a href="#security" className="hover:text-blue-600 transition-colors">Security Whitepaper</a>
              </li>
              <li>
                <span className="cursor-pointer hover:text-blue-600 transition-colors">Privacy Policy</span>
              </li>
              <li>
                <span className="cursor-pointer hover:text-blue-600 transition-colors">Terms of Service</span>
              </li>
              <li>
                <span className="cursor-pointer hover:text-blue-600 transition-colors">Compliance & RBI Norms</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col sm:flex-row items-center justify-between border-t border-slate-100 pt-8 text-xs text-slate-500 gap-4">
          <p>© {new Date().getFullYear()} Kuber AI Inc. All rights reserved.</p>
          <p className="flex items-center gap-1">
            Engineered with <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500" /> for modern personal wealth
          </p>
        </div>
      </div>
    </footer>
  );
};

