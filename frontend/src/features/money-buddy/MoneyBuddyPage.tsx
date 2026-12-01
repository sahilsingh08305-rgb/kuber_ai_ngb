import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Send,
  Sparkles,
  User,
  Shield,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import {
  useMoneyBuddyMessagesQuery,
  useMoneyBuddyContextQuery,
  useSendMoneyBuddyMessageMutation,
} from '@/hooks/useFinanceQueries';
import { ChatMessage } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import { MoneyBuddyMarkdown } from './MoneyBuddyMarkdown';

export const MoneyBuddyPage: React.FC = () => {
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: messages, isLoading, isError, error } = useMoneyBuddyMessagesQuery();
  const { data: contextData, isLoading: isContextLoading } = useMoneyBuddyContextQuery();
  const sendMutation = useSendMoneyBuddyMessageMutation();

  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    if (messages) {
      setLocalMessages(messages);
    }
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [localMessages]);

  const handleSend = async (messageToSend?: string) => {
    const text = messageToSend || inputText;
    if (!text.trim() || sendMutation.isPending) return;

    const userMessage: ChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    setLocalMessages((prev) => [...prev, userMessage]);
    setInputText('');

    try {
      const reply = await sendMutation.mutateAsync({ message: text });
      setLocalMessages((prev) => [...prev, reply]);
    } catch (e) {
      console.error(e);
    }
  };

  const suggestedQuestions = [
    'How much can I safely invest this week?',
    'Draft a polite repayment reminder for Vikram',
    'What are my largest expenses this month?',
    'Simulate saving ₹50,000 more by December',
    'Am I overspending on dining out?',
  ];

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2">
            AI Money Buddy
            <Badge variant="purple" className="text-xs">
              GPT-4 / Gemini Powered
            </Badge>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Contextual wealth intelligence, ledger advice and actionable financial coaching
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Shield className="h-4 w-4 text-emerald-500" />
          <span>Local Context Protected</span>
        </div>
      </div>

      {/* Live Financial Context Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-soft-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Balance</p>
            <div className="text-lg font-black text-slate-900 mt-0.5">
              {isContextLoading ? <Skeleton className="h-6 w-24" /> : formatCurrency(contextData?.net_balance ?? 0)}
            </div>
          </div>
          <Badge variant="purple" className="text-[10px] font-bold">
            Live
          </Badge>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-soft-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Income</p>
            <div className="text-lg font-black text-emerald-600 mt-0.5">
              {isContextLoading ? <Skeleton className="h-6 w-24" /> : formatCurrency(contextData?.total_income ?? 0)}
            </div>
          </div>
          <Badge variant="success" className="text-[10px] font-bold">
            +{contextData?.savings_rate ?? 0}% Rate
          </Badge>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-soft-sm flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Expenses</p>
            <div className="text-lg font-black text-rose-600 mt-0.5">
              {isContextLoading ? <Skeleton className="h-6 w-24" /> : formatCurrency(contextData?.total_expenses ?? 0)}
            </div>
          </div>
          <Badge variant="outline" className="text-[10px] font-medium text-slate-500">
            {contextData?.transaction_count ?? 0} txs
          </Badge>
        </div>
      </div>

      {/* Chat Container */}
      <Card className="flex flex-col h-[650px] border-slate-200/80 shadow-soft-md overflow-hidden bg-white">
        {/* Chat Messages View */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-20 w-3/4 rounded-2xl" />
              <Skeleton className="h-16 w-1/2 ml-auto rounded-2xl" />
              <Skeleton className="h-24 w-3/4 rounded-2xl" />
            </div>
          ) : localMessages.length > 0 ? (
            localMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3.5 max-w-2xl ${
                  msg.role === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
                }`}
              >
                {/* Avatar */}
                <div
                  className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center font-bold text-xs shadow-soft-sm ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 text-purple-400'
                  }`}
                >
                  {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </div>

                {/* Message Bubble & Cards */}
                <div className="space-y-3">
                  <div
                    className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white rounded-tr-sm shadow-soft'
                        : 'bg-slate-50 text-slate-800 rounded-tl-sm border border-slate-100 shadow-soft-sm'
                    }`}
                  >
                    <MoneyBuddyMarkdown content={msg.content} isUser={msg.role === 'user'} />
                    <span
                      className={`text-[10px] mt-2 block ${
                        msg.role === 'user' ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {formatDate(msg.timestamp, true)}
                    </span>
                  </div>

                  {/* Financial Insight Cards embedded in AI response */}
                  {msg.insight_cards && msg.insight_cards.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {msg.insight_cards.map((card, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-soft-sm space-y-2 hover:border-blue-300 transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 flex items-center gap-1">
                              <Sparkles className="h-3 w-3" />
                              {card.title}
                            </span>
                            {card.metric && (
                              <Badge variant="outline" className="text-[10px] py-0 font-bold">
                                {card.metric}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 leading-snug">{card.summary}</p>
                          {card.action_route && (
                            <Link
                              to={card.action_route}
                              className="inline-flex items-center text-[11px] font-bold text-blue-600 hover:underline pt-1"
                            >
                              {card.action_label || 'Take Action'} &rarr;
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Suggested Followups chips */}
                  {msg.suggested_followups && msg.suggested_followups.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {msg.suggested_followups.map((followup, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleSend(followup)}
                          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-all text-left"
                        >
                          {followup} &rarr;
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shadow-soft">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="font-bold text-slate-900">How can I assist your wealth today?</h3>
              <p className="text-xs text-slate-500 max-w-sm">
                Ask about safe investment limits, draft repayment notes for friends, or spot spending anomalies.
              </p>
            </div>
          )}
          {sendMutation.isPending && (
            <div className="flex items-center gap-2 text-xs text-purple-600 font-semibold p-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Money Buddy is calculating financial context...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Queries Horizontal Carousel */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 overflow-x-auto flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
            Suggested:
          </span>
          {suggestedQuestions.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(q)}
              className="rounded-lg bg-white border border-slate-200/80 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-all shrink-0"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Chat Input Bar */}
        <div className="p-3 sm:p-4 border-t border-slate-100 bg-white">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              placeholder="Ask anything about your cashflow, ledger, or investments..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="flex-1 h-11 rounded-xl border border-slate-200 bg-slate-50/50 px-4 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            <Button
              type="submit"
              disabled={!inputText.trim() || sendMutation.isPending}
              isLoading={sendMutation.isPending}
              className="h-11 rounded-xl px-5 shadow-soft font-bold text-xs"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2 px-1">
            <span>Kuber AI integrates with your local ledger & bank history securely.</span>
            <span>FastAPI: /api/v1/money-buddy/chat</span>
          </div>
        </div>
      </Card>
    </div>
  );
};
