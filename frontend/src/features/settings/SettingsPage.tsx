import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  User,
  Shield,
  Download,
  Globe,
  Smartphone,
  CheckCircle2,
  Database,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import { useUserPreferencesQuery, useCurrentUserQuery, useUpdateProfileMutation } from '@/hooks/useFinanceQueries';
import { settingsApi } from '@/services/api/settings';

const profileSchema = z.object({
  full_name: z.string().min(2, 'Name is required'),
  email: z.string().email(),
  phone_number: z.string().optional(),
});
type ProfileFormValues = z.infer<typeof profileSchema>;

export const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'profile' | 'preferences' | 'security' | 'export'>('profile');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);

  const { isError, error } = useUserPreferencesQuery();
  const { data: currentUser } = useCurrentUserQuery();
  const updateProfileMutation = useUpdateProfileMutation();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone_number: '',
    },
  });

  React.useEffect(() => {
    if (currentUser) {
      reset({
        full_name: currentUser.full_name || '',
        email: currentUser.email || '',
        phone_number: currentUser.phone_number || '',
      });
    }
  }, [currentUser, reset]);

  const onSubmitProfile = async (values: ProfileFormValues) => {
    try {
      await updateProfileMutation.mutateAsync({
        full_name: values.full_name,
        phone_number: values.phone_number,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to update profile:', err);
    }
  };

  const handleExport = async (format: 'json' | 'csv' | 'pdf') => {
    setExporting(format);
    try {
      const blob = await settingsApi.exportUserData(format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kuber_financial_data_${new Date().toISOString().split('T')[0]}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          Account Settings
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Manage your personal profile, security keys, currency preferences, and export archives
        </p>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { label: 'Profile Information', value: 'profile', icon: User },
          { label: 'Preferences & Currency', value: 'preferences', icon: Globe },
          { label: 'Security & 2FA', value: 'security', icon: Shield },
          { label: 'Data Export & Privacy', value: 'export', icon: Download },
        ].map((tab) => (
          <button
            key={tab.value}
            onClick={() => setActiveTab(tab.value as any)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              activeTab === tab.value
                ? 'bg-slate-900 text-white shadow-soft-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Profile Information */}
      {activeTab === 'profile' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base">Personal Profile</CardTitle>
            <CardDescription className="text-xs">
              Update your identity and contact details used in social ledger invites
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmitProfile)} className="space-y-4">
              {savedSuccess && (
                <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 border border-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Profile changes saved successfully.</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="s_name">Full Name</Label>
                <Input id="s_name" {...register('full_name')} error={errors.full_name?.message} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="s_email">Email Address</Label>
                <Input id="s_email" type="email" disabled {...register('email')} error={errors.email?.message} className="bg-slate-50 text-slate-500 cursor-not-allowed" />
                <p className="text-[10px] text-slate-400">Email address is managed by your account registration and cannot be changed here.</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="s_phone">Phone Number (For UPI & SMS alerts)</Label>
                <Input id="s_phone" {...register('phone_number')} />
              </div>

              <div className="pt-2">
                <Button type="submit" size="sm" isLoading={isSubmitting || updateProfileMutation.isPending} className="rounded-xl font-bold">
                  Save Changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Tab 2: Preferences & Currency */}
      {activeTab === 'preferences' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base">Localization & Notifications</CardTitle>
            <CardDescription className="text-xs">
              Configure your primary ledger currency and reminder frequency
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-1.5">
              <Label htmlFor="pref_curr">Primary Display Currency</Label>
              <select
                id="pref_curr"
                defaultValue="INR"
                className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="INR">INR (₹) — Indian Rupee</option>
                <option value="USD">USD ($) — US Dollar</option>
                <option value="EUR">EUR (€) — Euro</option>
                <option value="GBP">GBP (£) — British Pound</option>
                <option value="AED">AED (د.إ) — UAE Dirham</option>
              </select>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Notification Preferences
              </h4>
              <div className="space-y-2">
                {[
                  { title: 'Due-Date Repayment Reminders', desc: 'Alert me 3 days before loan installments are due' },
                  { title: 'Budget Threshold Warnings', desc: 'Alert me when spending crosses 80% of category limit' },
                  { title: 'Social Ledger Updates', desc: 'Notify when a friend logs or settles an entry with me' },
                ].map((item, idx) => (
                  <label
                    key={idx}
                    className="flex items-start gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      defaultChecked
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">{item.title}</p>
                      <p className="text-[11px] text-slate-500">{item.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tab 3: Security & 2FA */}
      {activeTab === 'security' && (
        <div className="max-w-2xl space-y-6">
          <Card className="p-6">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">Two-Factor Authentication (2FA)</h3>
                  <Badge variant={currentUser?.two_factor_enabled ? 'success' : 'secondary'} className="text-[10px]">
                    {currentUser?.two_factor_enabled ? 'Enabled' : 'Disabled'}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Secures your account using Google Authenticator or 1Password TOTP codes.
                </p>
              </div>
              <Button variant="outline" size="sm" className="rounded-xl text-xs">
                Manage 2FA
              </Button>
            </div>
          </Card>

          <Card className="p-6">
            <h3 className="text-base font-bold text-slate-900 mb-3">Active Login Sessions</h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-800">Chrome on Windows (Current Session)</p>
                    <span className="text-[10px] text-slate-400">Bengaluru, India • IP: 103.21.244.12</span>
                  </div>
                </div>
                <Badge variant="default" className="text-[10px]">
                  This Device
                </Badge>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 4: Data Export & Privacy */}
      {activeTab === 'export' && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="text-base">Export Your Financial Records</CardTitle>
            <CardDescription className="text-xs">
              Take complete ownership of your data with one-click full archives
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Export all transactions, social ledger history, contact balances, and bank statement records in universal formats.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => handleExport('json')}
                isLoading={exporting === 'json'}
                className="h-20 flex-col rounded-2xl border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 gap-1.5"
              >
                <Database className="h-5 w-5 text-blue-600" />
                <span className="text-xs font-bold text-slate-800">Export JSON</span>
                <span className="text-[10px] text-slate-400">Raw Data API format</span>
              </Button>

              <Button
                variant="outline"
                onClick={() => handleExport('csv')}
                isLoading={exporting === 'csv'}
                className="h-20 flex-col rounded-2xl border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/30 gap-1.5"
              >
                <Download className="h-5 w-5 text-emerald-600" />
                <span className="text-xs font-bold text-slate-800">Export CSV</span>
                <span className="text-[10px] text-slate-400">Excel & Google Sheets</span>
              </Button>

              <Button
                variant="outline"
                onClick={() => handleExport('pdf')}
                isLoading={exporting === 'pdf'}
                className="h-20 flex-col rounded-2xl border-slate-200 hover:border-purple-400 hover:bg-purple-50/30 gap-1.5"
              >
                <Download className="h-5 w-5 text-purple-600" />
                <span className="text-xs font-bold text-slate-800">Export PDF</span>
                <span className="text-[10px] text-slate-400">Auditable statement</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
