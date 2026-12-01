import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Users2,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  Search,
  HandCoins,
  History,
  Calendar,
  UserPlus,
  Phone,
  Mail,
  X,
  CreditCard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  useLedgerContactsQuery,
  useLedgerContactEntriesQuery,
  useCreateContactMutation,
  useCreateLedgerEntryMutation,
  useSettleLedgerBalanceMutation,
} from '@/hooks/useFinanceQueries';
import { LedgerContact } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils';

// Zod schemas
const contactSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  phone: z.string().optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  relationship: z.enum(['friend', 'roommate', 'colleague', 'family', 'business', 'other']),
});
type ContactFormValues = z.infer<typeof contactSchema>;

const entrySchema = z.object({
  amount: z.coerce.number().positive('Amount must be positive'),
  entry_type: z.enum(['gave', 'received', 'expense_split']),
  description: z.string().min(2, 'Description is required'),
  date: z.string().min(1, 'Date is required'),
  due_date: z.string().optional(),
  notes: z.string().optional(),
});
type EntryFormValues = z.infer<typeof entrySchema>;

export const LedgerPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedContact, setSelectedContact] = useState<LedgerContact | null>(null);
  const [addContactOpen, setAddContactOpen] = useState(false);
  const [addEntryOpen, setAddEntryOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [settleAmount, setSettleAmount] = useState<number>(0);

  const { data: contacts, isLoading, isError, error } = useLedgerContactsQuery();
  const { data: contactEntries } = useLedgerContactEntriesQuery(selectedContact?.id || '');

  const createContactMutation = useCreateContactMutation();
  const createEntryMutation = useCreateLedgerEntryMutation();
  const settleMutation = useSettleLedgerBalanceMutation();

  const {
    register: registerContact,
    handleSubmit: handleSubmitContact,
    reset: resetContact,
    formState: { errors: contactErrors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { relationship: 'friend' },
  });

  const {
    register: registerEntry,
    handleSubmit: handleSubmitEntry,
    reset: resetEntry,
    formState: { errors: entryErrors },
  } = useForm<EntryFormValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: {
      amount: undefined,
      entry_type: 'gave',
      description: '',
      date: new Date().toISOString().split('T')[0],
    },
  });

  const onAddContact = async (values: ContactFormValues) => {
    try {
      const res = await createContactMutation.mutateAsync(values);
      resetContact();
      setAddContactOpen(false);
      setSelectedContact(res);
    } catch (e) {
      console.error(e);
    }
  };

  const onAddEntry = async (values: EntryFormValues) => {
    if (!selectedContact) return;
    try {
      await createEntryMutation.mutateAsync({
        contact_id: selectedContact.id,
        ...values,
      });
      resetEntry();
      setAddEntryOpen(false);
    } catch (e) {
      console.error(e);
    }
  };

  const onSettle = async () => {
    if (!selectedContact) return;
    try {
      await settleMutation.mutateAsync({
        contact_id: selectedContact.id,
        amount: settleAmount || Math.abs(selectedContact.net_balance),
        date: new Date().toISOString().split('T')[0],
      });
      setSettleOpen(false);
    } catch (e) {
      console.error(e);
    }
  };

  const filteredContacts = (contacts || []).filter((c) =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Set default selected contact once loaded
  React.useEffect(() => {
    if (!selectedContact && contacts && contacts.length > 0) {
      setSelectedContact(contacts[0]);
    }
  }, [contacts, selectedContact]);

  const totalReceivable = (contacts || [])
    .filter((c) => c.net_balance > 0)
    .reduce((sum, c) => sum + c.net_balance, 0);

  const totalPayable = (contacts || [])
    .filter((c) => c.net_balance < 0)
    .reduce((sum, c) => sum + Math.abs(c.net_balance), 0);

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Social Financial Ledger
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Track personal balances, money lent & borrowed with friends and roommates
          </p>
        </div>
        <Button
          onClick={() => setAddContactOpen(true)}
          className="rounded-xl shadow-soft font-semibold text-xs h-10 px-4"
        >
          <UserPlus className="h-4 w-4 mr-1.5" />
          Add Contact
        </Button>
      </div>

      {/* Ledger Totals Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5 border-blue-100 bg-blue-50/20">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Receivable</span>
          <p className="text-2xl font-extrabold text-blue-600 mt-1">+{formatCurrency(totalReceivable)}</p>
          <span className="text-xs text-slate-500">Owed to you by contacts</span>
        </Card>
        <Card className="p-5 border-amber-100 bg-amber-50/20">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Payable</span>
          <p className="text-2xl font-extrabold text-amber-600">-{formatCurrency(totalPayable)}</p>
          <span className="text-xs text-slate-500">You owe to contacts</span>
        </Card>
        <Card className="p-5 border-emerald-100 bg-emerald-50/20">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Net Ledger Position</span>
          <p
            className={`text-2xl font-extrabold mt-1 ${
              totalReceivable >= totalPayable ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatCurrency(totalReceivable - totalPayable, 'INR', { showPlus: true })}
          </p>
          <span className="text-xs text-slate-500">
            {totalReceivable >= totalPayable ? 'Net Creditor' : 'Net Debtor'}
          </span>
        </Card>
      </div>

      {/* Main Ledger Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Contacts List (5 cols) */}
        <Card className="lg:col-span-5 p-0 overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Contacts ({filteredContacts.length})
              </span>
              <button
                onClick={() => setAddContactOpen(true)}
                className="text-xs text-blue-600 font-semibold hover:underline"
              >
                + New
              </button>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search friend or colleague..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {isLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : filteredContacts.length > 0 ? (
              filteredContacts.map((contact) => {
                const isSelected = selectedContact?.id === contact.id;
                return (
                  <div
                    key={contact.id}
                    onClick={() => setSelectedContact(contact)}
                    className={`p-4 flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/80 border-l-4 border-blue-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs shadow-soft-sm">
                        {contact.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs sm:text-sm font-bold text-slate-800 leading-tight">
                          {contact.name}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                          <span className="capitalize">{contact.relationship}</span>
                          {contact.phone && (
                            <>
                              <span>•</span>
                              <span>{contact.phone}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      {contact.net_balance > 0 ? (
                        <p className="text-xs font-extrabold text-blue-600">
                          +{formatCurrency(contact.net_balance)}
                        </p>
                      ) : contact.net_balance < 0 ? (
                        <p className="text-xs font-extrabold text-amber-600">
                          {formatCurrency(contact.net_balance)}
                        </p>
                      ) : (
                        <p className="text-xs font-bold text-slate-400">Settled</p>
                      )}
                      <span className="text-[10px] text-slate-400">
                        {contact.net_balance > 0
                          ? 'Owes you'
                          : contact.net_balance < 0
                          ? 'You owe'
                          : 'Zero balance'}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">
                <Users2 className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                No contacts found.
              </div>
            )}
          </div>
        </Card>

        {/* Right Active Contact Ledger Details (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {selectedContact ? (
            <>
              {/* Contact Card Header */}
              <Card className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                  <div className="flex items-center gap-3.5">
                    <div className="h-12 w-12 rounded-2xl bg-slate-950 text-white flex items-center justify-center font-bold text-base shadow-soft">
                      {selectedContact.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{selectedContact.name}</h3>
                      <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {selectedContact.relationship || 'Friend'}
                        </Badge>
                        {selectedContact.email && <span>{selectedContact.email}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAddEntryOpen(true)}
                      className="rounded-xl text-xs h-9"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1 text-blue-600" />
                      Add Entry
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setSettleAmount(Math.abs(selectedContact.net_balance));
                        setSettleOpen(true);
                      }}
                      disabled={selectedContact.net_balance === 0}
                      className="rounded-xl text-xs h-9 bg-emerald-600 hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                      Settle Up
                    </Button>
                  </div>
                </div>

                {/* Balance Banner */}
                <div className="mt-5 rounded-2xl bg-slate-50 p-4 border border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Current Standing
                    </span>
                    <p className="text-xl sm:text-2xl font-extrabold mt-0.5">
                      {selectedContact.net_balance > 0 ? (
                        <span className="text-blue-600">
                          {selectedContact.name} owes you {formatCurrency(selectedContact.net_balance)}
                        </span>
                      ) : selectedContact.net_balance < 0 ? (
                        <span className="text-amber-600">
                          You owe {selectedContact.name}{' '}
                          {formatCurrency(Math.abs(selectedContact.net_balance))}
                        </span>
                      ) : (
                        <span className="text-emerald-600">All balances are completely settled</span>
                      )}
                    </p>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <div>Total Lent: {formatCurrency(selectedContact.total_lent)}</div>
                    <div>Total Received: {formatCurrency(selectedContact.total_settled)}</div>
                  </div>
                </div>
              </Card>

              {/* Entries Feed */}
              <Card>
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm">Ledger Entries & Settlement History</CardTitle>
                    <span className="text-xs text-slate-400">
                      {contactEntries?.length || 0} transaction events
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {contactEntries && contactEntries.length > 0 ? (
                    <div className="divide-y divide-slate-100">
                      {contactEntries.map((entry) => (
                        <div key={entry.id} className="p-4 flex items-center justify-between hover:bg-slate-50/50">
                          <div className="flex items-center gap-3">
                            <div
                              className={`h-9 w-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                                entry.entry_type === 'gave'
                                  ? 'bg-blue-50 text-blue-600'
                                  : entry.entry_type === 'received'
                                  ? 'bg-emerald-50 text-emerald-600'
                                  : 'bg-purple-50 text-purple-600'
                              }`}
                            >
                              {entry.entry_type === 'gave' ? (
                                <ArrowUpRight className="h-4 w-4" />
                              ) : entry.entry_type === 'received' ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" />
                              )}
                            </div>
                            <div>
                              <p className="text-xs sm:text-sm font-bold text-slate-800">
                                {entry.description}
                              </p>
                              <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                                <span>{formatDate(entry.date)}</span>
                                <span>•</span>
                                <span className="capitalize">{entry.entry_type.replace('_', ' ')}</span>
                                {entry.due_date && <span>• Due: {formatDate(entry.due_date)}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <p
                              className={`text-xs sm:text-sm font-extrabold ${
                                entry.entry_type === 'gave'
                                  ? 'text-blue-600'
                                  : entry.entry_type === 'received'
                                  ? 'text-emerald-600'
                                  : 'text-purple-600'
                              }`}
                            >
                              {entry.entry_type === 'gave' ? '+' : '-'}
                              {formatCurrency(entry.amount)}
                            </p>
                            <span className="text-[10px] text-slate-400">
                              {entry.settled ? 'Settled' : 'Outstanding'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-slate-400">
                      <History className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                      No ledger entries recorded with this contact yet.
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card className="p-12 text-center">
              <Users2 className="h-12 w-12 mx-auto text-slate-300 mb-3" />
              <h3 className="font-bold text-slate-800">Select a Contact</h3>
              <p className="text-xs text-slate-500 mt-1">
                Choose a contact from the left pane or add a new person to see their individual ledger.
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Add Contact Modal */}
      <Dialog open={addContactOpen} onOpenChange={setAddContactOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Add New Contact</DialogTitle>
            <DialogDescription>
              Create a ledger contact to track shared balances and loans.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitContact(onAddContact)} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="c_name">Full Name</Label>
              <Input id="c_name" placeholder="Vikram Mehta" {...registerContact('name')} error={contactErrors.name?.message} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c_rel">Relationship</Label>
              <select
                id="c_rel"
                className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                {...registerContact('relationship')}
              >
                <option value="friend">Friend</option>
                <option value="roommate">Roommate</option>
                <option value="colleague">Colleague</option>
                <option value="family">Family Member</option>
                <option value="business">Business / Client</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c_phone">Phone (Optional)</Label>
              <Input id="c_phone" placeholder="+91 98200 12345" {...registerContact('phone')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c_email">Email (Optional)</Label>
              <Input id="c_email" type="email" placeholder="friend@gmail.com" {...registerContact('email')} />
            </div>

            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setAddContactOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={createContactMutation.isPending}>
                Create Contact
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Entry Modal */}
      <Dialog open={addEntryOpen} onOpenChange={setAddEntryOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Add Ledger Entry</DialogTitle>
            <DialogDescription>
              Record a transfer, dinner split, or loan with {selectedContact?.name}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitEntry(onAddEntry)} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="e_type">Entry Type</Label>
                <select
                  id="e_type"
                  className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  {...registerEntry('entry_type')}
                >
                  <option value="gave">I gave money (They owe)</option>
                  <option value="received">I received money (Repayment)</option>
                  <option value="expense_split">Shared Expense Split</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="e_amount">Amount (₹)</Label>
                <Input id="e_amount" type="number" step="any" placeholder="0.00" {...registerEntry('amount')} error={entryErrors.amount?.message} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="e_desc">Description / Purpose</Label>
              <Input id="e_desc" placeholder="e.g. Goa Airbnb share, lunch at Social" {...registerEntry('description')} error={entryErrors.description?.message} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="e_date">Date</Label>
                <Input id="e_date" type="date" {...registerEntry('date')} error={entryErrors.date?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="e_due">Expected Due Date (Opt)</Label>
                <Input id="e_due" type="date" {...registerEntry('due_date')} />
              </div>
            </div>

            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setAddEntryOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" isLoading={createEntryMutation.isPending}>
                Save Entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Settle Balance Modal */}
      <Dialog open={settleOpen} onOpenChange={setSettleOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Settle Ledger Balance</DialogTitle>
            <DialogDescription>
              Record complete or partial balance settlement with {selectedContact?.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="rounded-2xl bg-emerald-50 p-4 border border-emerald-100 text-center">
              <span className="text-xs text-emerald-700 font-semibold">Total Outstanding Balance</span>
              <p className="text-2xl font-extrabold text-emerald-900 mt-0.5">
                {selectedContact ? formatCurrency(Math.abs(selectedContact.net_balance)) : '—'}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="s_amt">Settlement Amount (₹)</Label>
              <Input
                id="s_amt"
                type="number"
                value={settleAmount}
                onChange={(e) => setSettleAmount(Number(e.target.value))}
              />
            </div>

            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" onClick={() => setSettleOpen(false)}>
                Cancel
              </Button>
              <Button onClick={onSettle} isLoading={settleMutation.isPending} className="bg-emerald-600 hover:bg-emerald-700">
                Confirm Settlement
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

