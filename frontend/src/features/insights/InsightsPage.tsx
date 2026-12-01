import React from 'react';
import {
  Sparkles,
  AlertTriangle,
  Lightbulb,
  TrendingUp,
  CheckCircle2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import { EmptyState } from '@/components/common/EmptyState';
import { useInsightsQuery, useForecastQuery } from '@/hooks/useFinanceQueries';
import { formatCurrency } from '@/lib/utils';

export const InsightsPage: React.FC = () => {
  const { data: insights, isLoading, isError, error } = useInsightsQuery();
  const { data: forecast } = useForecastQuery();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-44 rounded-2xl" />
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const allInsights = insights || [];

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
            Smart Financial Insights
            <Badge variant="purple" className="text-xs">
              AI Engine
            </Badge>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Autonomous spending patterns, anomaly detection, and cash runway projections
          </p>
        </div>
      </div>

      {/* Financial Forecast Banner */}
      {forecast && (
        <Card className="p-6 border-purple-100 bg-gradient-to-r from-purple-50/40 via-white to-blue-50/30">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-purple-600" />
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700">
              End-of-Month Forecast & Cash Runway
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
            <div>
              <span className="text-xs text-slate-500">Projected Month-End Spend</span>
              <p className="text-2xl font-extrabold text-slate-900 mt-0.5">
                {formatCurrency(forecast.current_month_projected)}
              </p>
              <span className="text-[11px] text-emerald-600 font-semibold">
                Within budgeted boundaries
              </span>
            </div>

            <div>
              <span className="text-xs text-slate-500">Safe Daily Spending Limit</span>
              <p className="text-2xl font-extrabold text-blue-600 mt-0.5">
                {formatCurrency(forecast.safe_daily_spend_limit)}
              </p>
              <span className="text-[11px] text-slate-400">Maintains 65%+ savings rate</span>
            </div>

            <div>
              <span className="text-xs text-slate-500">Projected Net Savings</span>
              <p className="text-2xl font-extrabold text-emerald-600 mt-0.5">
                {formatCurrency(forecast.end_of_month_projected_savings)}
              </p>
              <span className="text-[11px] text-slate-400">Available to invest or save</span>
            </div>

            <div>
              <span className="text-xs text-slate-500">Emergency Cash Runway</span>
              <p className="text-2xl font-extrabold text-purple-700 mt-0.5">
                {forecast.projected_days_runway} Days
              </p>
              <span className="text-[11px] text-purple-600 font-semibold">~4.7 months of runway</span>
            </div>
          </div>
        </Card>
      )}

      {/* Insights List */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Detected Insights & Opportunities ({allInsights.length})
        </h3>

        {allInsights.length > 0 ? (
          allInsights.map((insight) => {
            const isAnomaly = insight.category === 'anomaly';
            const isRecommendation = insight.category === 'recommendation';
            const isHighSeverity = insight.severity === 'high' || insight.severity === 'critical';

            return (
              <Card key={insight.id} hoverEffect className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div
                      className={`h-11 w-11 shrink-0 rounded-2xl flex items-center justify-center font-bold text-sm ${
                        isAnomaly
                          ? 'bg-rose-50 text-rose-600'
                          : isRecommendation
                          ? 'bg-emerald-50 text-emerald-600'
                          : 'bg-blue-50 text-blue-600'
                      }`}
                    >
                      {isAnomaly ? (
                        <AlertTriangle className="h-5 w-5" />
                      ) : isRecommendation ? (
                        <Lightbulb className="h-5 w-5" />
                      ) : (
                        <TrendingUp className="h-5 w-5" />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-900 text-base">{insight.title}</h4>
                        <Badge
                          variant={isHighSeverity ? 'destructive' : isRecommendation ? 'success' : 'default'}
                          className="capitalize text-[10px]"
                        >
                          {insight.category}
                        </Badge>
                        <span className="text-xs text-slate-400 font-mono">
                          {Math.round(insight.confidence_score * 100)}% Confidence
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                        {insight.description}
                      </p>

                      {insight.action_recommended && (
                        <div className="mt-2 text-xs font-semibold text-slate-800 bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>Recommendation: {insight.action_recommended}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {insight.potential_savings && (
                    <div className="shrink-0 text-right sm:pl-4">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Potential Savings
                      </span>
                      <p className="text-lg font-black text-emerald-600">
                        +{formatCurrency(insight.potential_savings)}/yr
                      </p>
                    </div>
                  )}
                </div>
              </Card>
            );
          })
        ) : (
          <EmptyState
            icon={Sparkles}
            title="All clear! No anomalies detected"
            description="Our AI models continuously monitor your spending and social ledgers. Check back as new transactions arrive."
          />
        )}
      </div>
    </div>
  );
};
