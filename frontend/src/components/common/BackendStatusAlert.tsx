import React from 'react';
import { useDesignMode } from '@/context/DesignModeContext';
import { Sparkles, Server, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { API_BASE_URL } from '@/services/api';

export const BackendStatusAlert: React.FC<{ isError?: boolean; errorMessage?: string }> = ({
  isError,
  errorMessage,
}) => {
  const { isDesignMode, toggleDesignMode } = useDesignMode();

  if (isDesignMode) {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/90 via-indigo-50/60 to-blue-50/90 p-4 shadow-soft-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-100/70 px-2 py-0.5 rounded-full">
                Design Preview Active
              </span>
              <span className="text-xs text-slate-500 font-mono">
                FastAPI target: {API_BASE_URL}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Rendering isolated visual fixtures for design validation. Switch back anytime to verify live FastAPI backend queries.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={toggleDesignMode}
            className="text-xs h-8 border-blue-200 hover:bg-blue-100/50"
          >
            Switch to Live API Mode
          </Button>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-soft-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white mt-0.5">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-amber-900">FastAPI Backend Unreachable</h4>
                <span className="text-xs font-medium text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                  Waiting for API Server
                </span>
              </div>
              <p className="text-xs text-amber-800 mt-1 max-w-2xl leading-relaxed">
                {errorMessage || `Could not connect to FastAPI at ${API_BASE_URL}. Real backend integration will connect to this endpoint.`}
              </p>
              <div className="mt-2 flex items-center gap-2 text-[11px] text-amber-700 font-mono bg-white/70 px-2.5 py-1 rounded-lg border border-amber-200/60 w-fit">
                <code>uvicorn main:app --reload --port 8000</code>
              </div>
            </div>
          </div>
          <div className="shrink-0 flex items-center gap-2">
            <Button
              size="sm"
              variant="default"
              onClick={toggleDesignMode}
              className="bg-blue-600 hover:bg-blue-700 text-xs shadow-sm h-9"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Enable Design Preview
              <ArrowRight className="h-3 w-3 ml-1.5" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

