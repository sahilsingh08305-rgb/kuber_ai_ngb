import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Upload,
  AlertTriangle,
  FileText,
  ArrowRight,
  ShieldCheck,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { BackendStatusAlert } from '@/components/common/BackendStatusAlert';
import {
  useBankStatementsQuery,
  useUploadBankStatementMutation,
  useImportBankTransactionsMutation,
} from '@/hooks/useFinanceQueries';
import { BankStatement, ParsedBankTransaction } from '@/types';
import { formatCurrency, formatDate } from '@/lib/utils';

export const BankStatementsPage: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMessage, setImportSuccessMessage] = useState<string | null>(null);

  const { data: statements, isLoading, isError, error } = useBankStatementsQuery();
  const uploadMutation = useUploadBankStatementMutation();
  const importMutation = useImportBankTransactionsMutation();

  const [selectedStatement, setSelectedStatement] = useState<BankStatement | null>(null);
  const [transactionsState, setTransactionsState] = useState<ParsedBankTransaction[]>([]);

  // When statements load or update, select the latest one if none currently selected
  React.useEffect(() => {
    if (statements && statements.length > 0) {
      if (!selectedStatement) {
        setSelectedStatement(statements[0]);
        setTransactionsState(statements[0].parsed_transactions || []);
      } else {
        // Keep selectedStatement updated with fresh cache data
        const updated = statements.find((s) => s.id === selectedStatement.id);
        if (updated) {
          setSelectedStatement(updated);
          setTransactionsState(updated.parsed_transactions || []);
        }
      }
    }
  }, [statements, selectedStatement]);

  const handleFileSelect = async (file: File) => {
    setUploadError(null);
    setImportError(null);
    setImportSuccessMessage(null);

    // Always reset file input value so selecting the same file again triggers onChange
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    const validExtensions = ['.pdf', '.csv', '.xlsx', '.xls'];
    const hasValidExt = validExtensions.some((ext) => file.name.toLowerCase().endsWith(ext));
    if (!hasValidExt) {
      setUploadError('Unsupported file format. Please upload a PDF, CSV, or Excel (.xlsx, .xls) bank statement.');
      return;
    }

    if (file.size === 0) {
      setUploadError('The selected file is empty.');
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setUploadError('File size exceeds maximum allowed limit of 20MB.');
      return;
    }

    try {
      const newStatement = await uploadMutation.mutateAsync({ file });
      setSelectedStatement(newStatement);
      setTransactionsState(newStatement.parsed_transactions || []);
    } catch (err: any) {
      setUploadError(err?.detail || err?.message || 'Failed to upload and parse statement.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleToggleSelect = (id: string) => {
    setTransactionsState((prev) =>
      prev.map((t) => (t.id === id ? { ...t, selected_for_import: !t.selected_for_import } : t))
    );
  };

  const handleCategoryChange = (id: string, category: any) => {
    setTransactionsState((prev) =>
      prev.map((t) => (t.id === id ? { ...t, suggested_category: category } : t))
    );
  };

  const handleImport = async () => {
    if (!selectedStatement) return;
    const selectedToImport = transactionsState.filter((t) => t.selected_for_import && !t.is_imported);
    if (selectedToImport.length === 0) return;

    setImportError(null);
    setImportSuccessMessage(null);

    try {
      const result = await importMutation.mutateAsync({
        statement_id: selectedStatement.id,
        transactions: selectedToImport,
      });

      setImportSuccessMessage(`Successfully imported ${result.imported_count} transaction(s) to your ledger!`);

      // Update local state to mark imported items
      setTransactionsState((prev) =>
        prev.map((t) =>
          t.selected_for_import ? { ...t, is_imported: true, selected_for_import: false } : t
        )
      );
    } catch (err: any) {
      setImportError(err?.detail || err?.message || 'Failed to import transactions. Please try again.');
    }
  };

  const pendingSelectableCount = transactionsState.filter(
    (t) => t.selected_for_import && !t.is_imported
  ).length;

  return (
    <div className="space-y-6 pb-12">
      <BackendStatusAlert isError={isError} errorMessage={(error as any)?.detail} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Bank Statement Parser
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Automated PDF, Excel & CSV extraction, AI duplicate detection and categorization
          </p>
        </div>
      </div>

      {/* Upload Error Banner */}
      {uploadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs text-rose-700 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">{uploadError}</p>
          </div>
          <button
            onClick={() => setUploadError(null)}
            className="text-slate-400 hover:text-slate-600 text-xs font-bold"
          >
            &times;
          </button>
        </div>
      )}

      {/* Drag & Drop Upload Zone */}
      <Card
        onClick={() => {
          if (!uploadMutation.isPending) {
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.[0]) {
            handleFileSelect(e.dataTransfer.files[0]);
          }
        }}
        className={`border-2 border-dashed transition-colors p-8 cursor-pointer ${
          isDragging
            ? 'border-blue-500 bg-blue-50/50'
            : 'border-slate-200 bg-white hover:border-blue-400'
        }`}
      >
        <div className="flex flex-col items-center justify-center text-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 shadow-soft-sm">
            {uploadMutation.isPending ? (
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            ) : (
              <Upload className="h-6 w-6" />
            )}
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">
              {uploadMutation.isPending
                ? 'Parsing bank statement...'
                : 'Upload your Bank Statement PDF, CSV, or Excel (.xlsx, .xls)'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Supports HDFC, ICICI, SBI, Axis, Kotak, Chase, Barclays and all standard bank e-statements.
            </p>
          </div>

          <div className="flex items-center gap-3 pt-2" onClick={(e) => e.stopPropagation()}>
            <Button
              type="button"
              size="sm"
              disabled={uploadMutation.isPending}
              isLoading={uploadMutation.isPending}
              onClick={(e) => {
                e.stopPropagation();
                if (fileInputRef.current) {
                  fileInputRef.current.value = '';
                  fileInputRef.current.click();
                }
              }}
              data-testid="select-file-button"
              className="rounded-xl shadow-soft font-semibold text-xs h-9"
            >
              Select File
            </Button>
            <input
              ref={fileInputRef}
              id="bank-statement-file-input"
              data-testid="bank-statement-file-input"
              type="file"
              accept=".pdf,.csv,.xlsx,.xls,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              disabled={uploadMutation.isPending}
              onClick={(e) => {
                (e.target as HTMLInputElement).value = '';
              }}
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  handleFileSelect(e.target.files[0]);
                }
                e.target.value = '';
              }}
            />
            <span className="text-xs text-slate-400">or drag and drop here</span>
          </div>

          <div className="flex items-center gap-2 pt-2 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>Files are parsed securely; raw passwords or account credentials are never stored.</span>
          </div>
        </div>
      </Card>

      {/* Imported Statements List & Active Statement Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Statements history list (4 cols) */}
        <Card className="lg:col-span-4 p-0 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Parsed Files ({statements?.length || 0})
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {isLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-xl" />
                ))}
              </div>
            ) : statements && statements.length > 0 ? (
              statements.map((stmt) => {
                const isSelected = selectedStatement?.id === stmt.id;
                return (
                  <div
                    key={stmt.id}
                    onClick={() => {
                      setSelectedStatement(stmt);
                      setTransactionsState(stmt.parsed_transactions || []);
                      setImportError(null);
                      setImportSuccessMessage(null);
                    }}
                    className={`p-4 flex items-start gap-3 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/80 border-l-4 border-blue-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{stmt.filename}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-400">
                        <span>{stmt.bank_name || 'Bank Statement'}</span>
                        <span>•</span>
                        <span>{formatDate(stmt.uploaded_at)}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                        {stmt.status === 'unsupported_format' || (stmt.total_transactions_found === 0 && stmt.status !== 'imported') ? (
                          <Badge variant="warning" className="text-[9px] py-0">
                            0 entries
                          </Badge>
                        ) : (
                          <Badge variant="success" className="text-[9px] py-0">
                            {stmt.total_transactions_found} entries
                          </Badge>
                        )}
                        {stmt.status === 'unsupported_format' && (
                          <Badge variant="outline" className="text-[9px] py-0 text-amber-700 border-amber-200 bg-amber-50">
                            Unsupported Layout
                          </Badge>
                        )}
                        {stmt.status === 'failed' && (
                          <Badge variant="destructive" className="text-[9px] py-0">
                            Failed
                          </Badge>
                        )}
                        {stmt.duplicate_count > 0 && (
                          <Badge variant="warning" className="text-[9px] py-0">
                            {stmt.duplicate_count} dupes
                          </Badge>
                        )}
                        {stmt.status === 'imported' && (
                          <Badge variant="outline" className="text-[9px] py-0 text-emerald-700 border-emerald-200 bg-emerald-50">
                            Imported
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">
                <FileSpreadsheet className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                No statements parsed yet.
              </div>
            )}
          </div>
        </Card>

        {/* Selected Statement Inspection & Preview Table (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {selectedStatement ? (
            <Card className="p-0 overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{selectedStatement.filename}</h3>
                    <Badge variant="default" className="text-[10px]">
                      {Math.round(selectedStatement.confidence_average * 100)}% Confidence
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Account: {selectedStatement.account_number_masked || '•••• 9842'} •{' '}
                    {selectedStatement.total_transactions_found} records extracted
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={handleImport}
                    disabled={pendingSelectableCount === 0 || importMutation.isPending}
                    isLoading={importMutation.isPending}
                    className="rounded-xl font-bold text-xs h-9 px-4"
                  >
                    Import {pendingSelectableCount} Transactions
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </Button>
                </div>
              </div>

              {/* Import Success Banner */}
              {importSuccessMessage && (
                <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-3 flex items-center justify-between text-xs text-emerald-800">
                  <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold">{importSuccessMessage}</span>
                  </div>
                  <button
                    onClick={() => setImportSuccessMessage(null)}
                    className="text-emerald-700 hover:text-emerald-900 text-xs font-bold"
                  >
                    &times;
                  </button>
                </div>
              )}

              {/* Import Error Banner */}
              {importError && (
                <div className="bg-rose-50 border-b border-rose-200 px-6 py-3 flex items-center justify-between text-xs text-rose-800">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    <span className="font-semibold">{importError}</span>
                  </div>
                  <button
                    onClick={() => setImportError(null)}
                    className="text-rose-700 hover:text-rose-900 text-xs font-bold"
                  >
                    &times;
                  </button>
                </div>
              )}

              {/* Duplicate alert if found */}
              {selectedStatement.duplicate_count > 0 && (
                <div className="bg-amber-50/80 border-b border-amber-200/80 px-6 py-3 flex items-center justify-between text-xs text-amber-800">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>
                      {selectedStatement.duplicate_count} transaction(s) match existing ledger entries and have been unselected to prevent double counting.
                    </span>
                  </div>
                </div>
              )}

              {/* Empty extracted transactions notice */}
              {transactionsState.length === 0 && (
                <div className="p-8 text-center text-xs text-slate-500 bg-slate-50/50 rounded-xl m-6 border border-dashed border-slate-200">
                  <AlertCircle className="h-8 w-8 mx-auto text-amber-500 mb-2" />
                  <p className="font-semibold text-slate-700">No Transactions Extracted</p>
                  <p className="mt-1 max-w-md mx-auto text-slate-500">
                    {selectedStatement.error_message ||
                      'We were unable to detect transaction rows matching standard date and amount columns in this file. Please verify that this statement contains clear text tables.'}
                  </p>
                </div>
              )}

              {/* Transactions Preview Table */}
              {transactionsState.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/75 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="py-3 px-4 w-10">
                          <input
                            type="checkbox"
                            checked={
                              transactionsState.filter((t) => !t.is_imported).length > 0 &&
                              transactionsState
                                .filter((t) => !t.is_imported)
                                .every((t) => t.selected_for_import)
                            }
                            onChange={(e) =>
                              setTransactionsState((prev) =>
                                prev.map((t) =>
                                  t.is_imported
                                    ? t
                                    : { ...t, selected_for_import: e.target.checked }
                                )
                              )
                            }
                            className="rounded border-slate-300 text-blue-600"
                          />
                        </th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Parsed Description</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {transactionsState.map((tx) => (
                        <tr
                          key={tx.id}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            tx.is_imported
                              ? 'bg-slate-50/40 opacity-75'
                              : tx.is_duplicate
                              ? 'bg-amber-50/30'
                              : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <input
                              type="checkbox"
                              disabled={tx.is_imported}
                              checked={tx.selected_for_import && !tx.is_imported}
                              onChange={() => handleToggleSelect(tx.id)}
                              className="rounded border-slate-300 text-blue-600 disabled:opacity-40"
                            />
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{tx.date}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-800">{tx.description}</p>
                            <span className="text-[10px] text-slate-400 font-mono line-clamp-1">
                              {tx.raw_description}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={tx.suggested_category}
                              disabled={tx.is_imported}
                              onChange={(e) => handleCategoryChange(tx.id, e.target.value)}
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 capitalize focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                            >
                              <option value="groceries">Groceries</option>
                              <option value="salary">Salary</option>
                              <option value="entertainment">Entertainment</option>
                              <option value="transport">Transport</option>
                              <option value="food_dining">Food & Dining</option>
                              <option value="utilities">Utilities</option>
                              <option value="shopping">Shopping</option>
                              <option value="investment">Investments</option>
                              <option value="health_medical">Healthcare</option>
                              <option value="other">Other</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span
                              className={`font-extrabold ${
                                tx.type === 'credit' ? 'text-emerald-600' : 'text-slate-900'
                              }`}
                            >
                              {tx.type === 'credit' ? '+' : '-'}
                              {formatCurrency(tx.amount)}
                            </span>
                            {tx.balance !== undefined && tx.balance !== null && (
                              <div className="text-[10px] text-slate-400 font-normal">
                                Bal: {formatCurrency(tx.balance)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {tx.is_imported ? (
                              <Badge variant="outline" className="text-[9px] py-0 text-emerald-700 bg-emerald-50 border-emerald-200">
                                Imported
                              </Badge>
                            ) : tx.is_duplicate ? (
                              <Badge variant="warning" className="text-[9px] py-0">
                                Duplicate
                              </Badge>
                            ) : tx.confidence_score < 0.75 ? (
                              <Badge variant="warning" className="text-[9px] py-0 bg-amber-50 text-amber-700 border-amber-200">
                                Review (OCR)
                              </Badge>
                            ) : (
                              <Badge variant="success" className="text-[9px] py-0">
                                Ready
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : (
            <Card className="p-12 text-center">
              <FileSpreadsheet className="h-12 w-12 mx-auto text-slate-300 mb-3" />
              <h3 className="font-bold text-slate-800">Select a Statement</h3>
              <p className="text-xs text-slate-500 mt-1">
                Choose an uploaded statement from the left list to review and confirm transactions.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
