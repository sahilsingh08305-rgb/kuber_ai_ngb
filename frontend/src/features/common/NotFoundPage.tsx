import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Home, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-950 text-blue-400 shadow-soft mb-6">
        <Sparkles className="h-8 w-8 text-blue-400" />
      </div>

      <span className="text-xs font-bold uppercase tracking-widest text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
        404 • Page Not Found
      </span>

      <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 tracking-tight">
        Lost in the financial ledgers?
      </h1>

      <p className="mt-2 max-w-md text-sm text-slate-500 leading-relaxed">
        The page you are looking for doesn&apos;t exist or has been moved to another ledger location.
      </p>

      <div className="mt-8 flex items-center gap-3">
        <Link to="/app/dashboard">
          <Button className="rounded-xl font-bold">
            <Home className="h-4 w-4 mr-2" />
            Go to Dashboard
          </Button>
        </Link>
        <Link to="/">
          <Button variant="outline" className="rounded-xl font-semibold">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Landing Page
          </Button>
        </Link>
      </div>
    </div>
  );
};

