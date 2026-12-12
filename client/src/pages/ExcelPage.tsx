import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload, AlertCircle } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Brand, Category, ExcelPreviewResult, Unit } from '../types';

export function ExcelPage() {
  const { hasPermission } = useAuth();
  const { lang, t } = useLanguage();

  const [preview, setPreview] = useState<ExcelPreviewResult | null>(null);
  const [createMissingMasterData, setCreateMissingMasterData] = useState(false);
  const [allowOverwriteExisting, setAllowOverwriteExisting] = useState(false);
  const [allowPriceOverwrite, setAllowPriceOverwrite] = useState(false);

  const [categoryMappings, setCategoryMappings] = useState<Record<string, string>>({});
  const [brandMappings, setBrandMappings] = useState<Record<string, string>>({});
  const [unitMappings, setUnitMappings] = useState<Record<string, string>>({});

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [commitResult, setCommitResult] = useState<{
    totalProcessed: number;
    succeededCount: number;
    failedCount: number;
    failedRows: Array<{ rowNumber: number; sku: string; reason: string }>;
  } | null>(null);

  const canImport = hasPermission(PERMISSIONS.EXCEL_IMPORT);
  const canExport = hasPermission(PERMISSIONS.EXCEL_EXPORT);

  useEffect(() => {
    (async () => {
      try {
        const [c, b, u] = await Promise.all([
          apiClient.get<{ items: Category[] }>('/master/categories'),
          apiClient.get<{ items: Brand[] }>('/master/brands'),
          apiClient.get<{ items: Unit[] }>('/master/units'),
        ]);
        setCategories(c.data.items);
        setBrands(b.data.items);
        setUnits(u.data.items);
      } catch {
        // ignore
      }
    })();
  }, []);

  const downloadBlob = async (urlPath: string, filename: string) => {
    setError('');
    try {
      const res = await apiClient.get(urlPath, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleUploadPreview = async (file: File) => {
    setBusy(true);
    setError('');
    setCommitResult(null);
    setPreview(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiClient.post<{ success: boolean; preview: ExcelPreviewResult }>(
        '/exports/excel/import/preview',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setPreview(res.data.preview);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      const validRows = preview.rows.filter((r) => r.errors.length === 0);
      const res = await apiClient.post<{
        success: boolean;
        result: NonNullable<typeof commitResult>;
      }>('/exports/excel/import/commit', {
        rows: validRows,
        createMissingMasterData,
        allowOverwriteExisting,
        allowPriceOverwrite,
        categoryMappings,
        brandMappings,
        unitMappings,
      });
      setCommitResult(res.data.result);
      setPreview(null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="h-6 w-6 text-blue-700" />
        <h1 className="text-xl font-bold text-slate-900">{t('excelTools')}</h1>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Exports */}
      {canExport && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-bold text-slate-800">
            {lang === 'ta' ? 'Excel ஏற்றுமதி (Export)' : 'Export Excel Spreadsheets'}
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => downloadBlob('/exports/excel/export/all_products', 'all-products.xlsx')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-blue-700" />
              Export All Products
            </button>
            {hasPermission(PERMISSIONS.PRICE_VIEW_ELECTRICIAN) && (
              <button
                type="button"
                onClick={() =>
                  downloadBlob('/exports/excel/export/electrician_prices', 'electrician-prices.xlsx')
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100"
              >
                <Download className="h-4 w-4" />
                Export Electrician Price List
              </button>
            )}
            {hasPermission(PERMISSIONS.PRICE_VIEW_CUSTOMER) && (
              <button
                type="button"
                onClick={() =>
                  downloadBlob('/exports/excel/export/customer_prices', 'customer-prices.xlsx')
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="h-4 w-4" />
                Export Customer Price List
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadBlob('/exports/excel/export/inventory', 'inventory.xlsx')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-amber-700" />
              Export Inventory
            </button>
          </div>
        </section>
      )}

      {/* Import */}
      {canImport && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-800">
                {lang === 'ta' ? 'Excel இறக்குமதி (Import with Preview)' : 'Import Products from Excel'}
              </h2>
              <p className="text-xs text-slate-500">
                Download the template, upload your `.xlsx` file, review validation errors, and confirm before saving.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadBlob('/exports/excel/template', 'catalogue-import-template.xlsx')
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Download Template (.xlsx)
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            <Upload className="h-4 w-4" />
            <span>{busy ? t('loading') : 'Upload .xlsx for Preview'}</span>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadPreview(f);
              }}
            />
          </label>

          {preview && (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap gap-3 text-xs">
                <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">
                  Total Rows: {preview.totalRows}
                </span>
                <span className="rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-800">
                  Valid: {preview.validRowsCount}
                </span>
                <span className="rounded-full bg-rose-100 px-3 py-1 font-semibold text-rose-800">
                  Invalid: {preview.invalidRowsCount}
                </span>
                {preview.existingSkuMatches.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-800">
                    Existing SKUs matched: {preview.existingSkuMatches.length}
                  </span>
                )}
              </div>

              {/* Missing master data mapping / creation */}
              {(preview.missingCategories.length > 0 ||
                preview.missingBrands.length > 0 ||
                preview.missingUnits.length > 0) && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3 text-xs">
                  <p className="font-bold text-amber-900">
                    Unmatched Master Data Detected (Map to existing or confirm creation):
                  </p>
                  {preview.missingCategories.map((mc) => (
                    <div key={mc} className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">Category "{mc}" →</span>
                      <select
                        value={categoryMappings[mc] || ''}
                        onChange={(e) =>
                          setCategoryMappings((prev) => ({ ...prev, [mc]: e.target.value }))
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1"
                      >
                        <option value="">-- Create / Unmapped --</option>
                        {categories.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.nameTa} ({c.nameEn})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  {preview.missingBrands.map((mb) => (
                    <div key={mb} className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">Brand "{mb}" →</span>
                      <select
                        value={brandMappings[mb] || ''}
                        onChange={(e) =>
                          setBrandMappings((prev) => ({ ...prev, [mb]: e.target.value }))
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1"
                      >
                        <option value="">-- Create / Unmapped --</option>
                        {brands.map((b) => (
                          <option key={b._id} value={b._id}>
                            {b.nameTa} ({b.nameEn})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  {preview.missingUnits.map((mu) => (
                    <div key={mu} className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">Unit "{mu}" →</span>
                      <select
                        value={unitMappings[mu] || ''}
                        onChange={(e) =>
                          setUnitMappings((prev) => ({ ...prev, [mu]: e.target.value }))
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1"
                      >
                        <option value="">-- Create / Unmapped --</option>
                        {units.map((u) => (
                          <option key={u._id} value={u._id}>
                            {u.nameTa} ({u.nameEn})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              {/* Explicit confirmations */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={createMissingMasterData}
                    onChange={(e) => setCreateMissingMasterData(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  <span>Create unmapped missing categories/subcategories/brands/units (Admin only)</span>
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={allowOverwriteExisting}
                    onChange={(e) => setAllowOverwriteExisting(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  <span>Update existing products/variations matched by SKU</span>
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={allowPriceOverwrite}
                    onChange={(e) => setAllowPriceOverwrite(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  <span>Confirm overwriting existing Electrician/Customer prices for matched SKUs</span>
                </label>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left">Row</th>
                      <th className="px-3 py-2 text-left">SKU</th>
                      <th className="px-3 py-2 text-left">Tamil Name</th>
                      <th className="px-3 py-2 text-left">Category</th>
                      <th className="px-3 py-2 text-left">Size / Unit</th>
                      <th className="px-3 py-2 text-right">Elec. Price</th>
                      <th className="px-3 py-2 text-right">Cust. Price</th>
                      <th className="px-3 py-2 text-left">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.map((r) => (
                      <tr key={r.rowNumber} className={r.errors.length > 0 ? 'bg-rose-50/70' : ''}>
                        <td className="px-3 py-2">{r.rowNumber}</td>
                        <td className="px-3 py-2 font-mono">{r.variationSku || r.productSku}</td>
                        <td className="px-3 py-2 font-semibold">{r.nameTa}</td>
                        <td className="px-3 py-2">{r.categoryName}</td>
                        <td className="px-3 py-2">
                          {r.size || '-'} / {r.unitName}
                        </td>
                        <td className="px-3 py-2 text-right">{r.electricianPrice ?? '-'}</td>
                        <td className="px-3 py-2 text-right">{r.customerPrice ?? '-'}</td>
                        <td className="px-3 py-2">
                          {r.errors.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                              <AlertCircle className="h-3.5 w-3.5" />
                              {r.errors.join('; ')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              OK {r.isExistingSku ? '(Existing SKU)' : '(New)'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  disabled={busy || preview.validRowsCount === 0}
                  onClick={handleCommitImport}
                  className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Confirm & Save {preview.validRowsCount} Valid Row(s)
                </button>
              </div>
            </div>
          )}

          {commitResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm space-y-2">
              <p className="font-bold text-emerald-900">
                Import Completed: {commitResult.succeededCount} succeeded, {commitResult.failedCount} failed
              </p>
              {commitResult.failedRows.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-rose-800">
                  {commitResult.failedRows.map((fr) => (
                    <li key={fr.rowNumber}>
                      Row {fr.rowNumber} ({fr.sku}): {fr.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
