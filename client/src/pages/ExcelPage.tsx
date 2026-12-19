import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Upload,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Brand,
  Category,
  ExcelPreviewResult,
  ParsedPriceListRow,
  PriceListImportPreview,
  PriceTargetMode,
  Unit,
} from '../types';

export function ExcelPage() {
  const { hasPermission } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const [searchParams] = useSearchParams();

  const initialTab =
    searchParams.get('tab') === 'full' ? 'full' : 'price-list';
  const initialModeParam = searchParams.get('mode');
  const initialPriceMode: PriceTargetMode =
    initialModeParam === 'electrician' || initialModeParam === 'customer'
      ? initialModeParam
      : 'auto';

  const [activeTab, setActiveTab] = useState<'price-list' | 'full'>(initialTab);

  // Flexible Excel / PDF Price List Updater state
  const [priceTargetMode, setPriceTargetMode] = useState<PriceTargetMode>(initialPriceMode);
  const [plPreview, setPlPreview] = useState<PriceListImportPreview | null>(null);
  const [plCreateUnmatched, setPlCreateUnmatched] = useState(false);
  const [plDefaultCategoryId, setPlDefaultCategoryId] = useState('');
  const [plDefaultUnitId, setPlDefaultUnitId] = useState('');
  const [plCommitResult, setPlCommitResult] = useState<{
    totalProcessed: number;
    updatedCount: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    failedRows: Array<{ rowNumber: number; label: string; reason: string }>;
  } | null>(null);

  // Full spreadsheet import state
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
  const canEditElec = hasPermission(PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canEditCust = hasPermission(PERMISSIONS.PRICE_EDIT_CUSTOMER);
  const canUpdatePriceList = canImport || canEditElec || canEditCust;
  const canCreateProduct = hasPermission(PERMISSIONS.PRODUCT_CREATE);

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
        if (c.data.items.length > 0) setPlDefaultCategoryId(c.data.items[0]._id);
        if (u.data.items.length > 0) setPlDefaultUnitId(u.data.items[0]._id);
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

  // --- Smart Excel / PDF Price List handlers ---
  const handlePriceListUploadPreview = async (file: File) => {
    setBusy(true);
    setError('');
    setPlCommitResult(null);
    setPlPreview(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('priceTargetMode', priceTargetMode);
      const res = await apiClient.post<{ success: boolean; preview: PriceListImportPreview }>(
        '/exports/price-list/import/preview',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setPlPreview(res.data.preview);
      // If file has only generic single Price column and mode is auto, guide staff to pick electrician/customer
      if (res.data.preview.detectedGenericPriceColumn && priceTargetMode === 'auto') {
        if (canEditElec && !canEditCust) setPriceTargetMode('electrician');
        else if (canEditCust && !canEditElec) setPriceTargetMode('customer');
        else if (canEditCust) setPriceTargetMode('customer');
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const updatePreviewRowTarget = (rowNumber: number, candidateKey: string) => {
    if (!plPreview) return;
    setPlPreview((prev) => {
      if (!prev) return prev;
      const cand = prev.targetCandidates.find((c) => c.key === candidateKey);
      const nextRows: ParsedPriceListRow[] = prev.rows.map((r) => {
        if (r.rowNumber !== rowNumber) return r;
        if (!cand) {
          return {
            ...r,
            matchedProductId: null,
            matchedVariationId: null,
            matchedSku: '',
            matchedLabel: '',
            currentElectricianPrice: null,
            currentCustomerPrice: null,
            matchType: 'unmatched',
            action: r.errors.length > 0 ? 'skip' : 'create_new',
          };
        }
        return {
          ...r,
          matchedProductId: cand.productId,
          matchedVariationId: cand.variationId,
          matchedSku: cand.sku,
          matchedLabel: `${cand.sku} - ${cand.nameTa}${cand.size ? ` (${cand.size})` : ''}`,
          currentElectricianPrice: cand.currentElectricianPrice,
          currentCustomerPrice: cand.currentCustomerPrice,
          matchType: 'sku',
          action: r.errors.length > 0 ? 'skip' : 'update',
        };
      });
      return {
        ...prev,
        rows: nextRows,
        matchedCount: nextRows.filter((r) => r.matchedProductId !== null).length,
        unmatchedCount: nextRows.filter((r) => r.matchedProductId === null && r.errors.length === 0)
          .length,
      };
    });
  };

  const updatePreviewRowAction = (rowNumber: number, action: ParsedPriceListRow['action']) => {
    if (!plPreview) return;
    setPlPreview((prev) =>
      prev
        ? {
            ...prev,
            rows: prev.rows.map((r) => (r.rowNumber === rowNumber ? { ...r, action } : r)),
          }
        : prev
    );
  };

  const handlePriceListCommit = async () => {
    if (!plPreview) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiClient.post<{
        success: boolean;
        result: NonNullable<typeof plCommitResult>;
      }>('/exports/price-list/import/commit', {
        fileType: plPreview.fileType,
        rows: plPreview.rows,
        priceTargetMode,
        createUnmatchedAsNew: plCreateUnmatched,
        defaultCategoryId: plCreateUnmatched ? plDefaultCategoryId : undefined,
        defaultUnitId: plCreateUnmatched ? plDefaultUnitId : undefined,
      });
      setPlCommitResult(res.data.result);
      setPlPreview(null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // --- Full template import handlers ---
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

  const effectiveRowPrices = (r: ParsedPriceListRow) => {
    let e = r.electricianPrice;
    let c = r.customerPrice;
    if (r.genericPrice !== null) {
      if (priceTargetMode === 'electrician') e = e ?? r.genericPrice;
      else if (priceTargetMode === 'customer') c = c ?? r.genericPrice;
      else if (priceTargetMode === 'both') {
        e = e ?? r.genericPrice;
        c = c ?? r.genericPrice;
      }
    } else if (priceTargetMode === 'electrician') {
      c = null;
    } else if (priceTargetMode === 'customer') {
      e = null;
    }
    return { e, c };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-6 w-6 text-blue-700" />
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {lang === 'ta'
                ? 'Excel & PDF விலை பட்டியல் பதிவேற்றம் / ஏற்றுமதி'
                : 'Excel & PDF Price List Import / Export'}
            </h1>
            <p className="text-xs text-slate-500">
              {lang === 'ta'
                ? 'எந்தவொரு Excel (.xlsx / .csv) அல்லது PDF விலை பட்டியலைப் பதிவேற்றி விலைகளைப் புதுப்பிக்கவும்'
                : 'Upload any .xlsx, .csv, or .pdf with product names & prices to preview and update your price lists'}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('price-list')}
            className={`rounded-md px-3 py-1.5 ${
              activeTab === 'price-list' ? 'bg-blue-700 text-white' : 'text-slate-700'
            }`}
          >
            {lang === 'ta' ? 'Excel / PDF விலை புதுப்பிப்பு' : 'Excel / PDF Price Updater'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('full')}
            className={`rounded-md px-3 py-1.5 ${
              activeTab === 'full' ? 'bg-blue-700 text-white' : 'text-slate-700'
            }`}
          >
            {lang === 'ta' ? 'முழு Excel இறக்குமதி' : 'Full Catalogue Template'}
          </button>
        </div>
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
          </div>
        </section>
      )}

      {/* TAB 1: Smart Excel / PDF Price List Updater */}
      {activeTab === 'price-list' && canUpdatePriceList && (
        <section className="rounded-xl border border-blue-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {lang === 'ta'
                  ? 'Excel / PDF மூலம் விலை பட்டியல் புதுப்பிப்பு'
                  : 'Update Price Lists from Excel (.xlsx / .csv) or PDF (.pdf)'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'ta'
                  ? 'பொருளின் பெயர் (தமிழ்/English) மற்றும் விலை உள்ள Excel அல்லது PDF கோப்பை பதிவேற்றுங்கள்.'
                  : 'Matches products by SKU or Tamil/English name. Single-column prices can be applied to Electrician or Customer list.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {lang === 'ta'
                  ? 'எந்த விலை பட்டியலைப் புதுப்பிக்க வேண்டும்?'
                  : 'Target Price List to Update'}
              </label>
              <select
                value={priceTargetMode}
                onChange={(e) => setPriceTargetMode(e.target.value as PriceTargetMode)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="auto">
                  {lang === 'ta'
                    ? 'தானியங்கி (கோப்பில் உள்ள தலைப்புப்படி)'
                    : 'Auto (detect Electrician / Customer columns)'}
                </option>
                {canEditElec && (
                  <option value="electrician">
                    {lang === 'ta' ? 'எலக்ட்ரீசியன் விலை மட்டும்' : 'Electrician Price Only'}
                  </option>
                )}
                {canEditCust && (
                  <option value="customer">
                    {lang === 'ta' ? 'வாடிக்கையாளர் விலை மட்டும்' : 'Customer Price Only'}
                  </option>
                )}
                {canEditElec && canEditCust && (
                  <option value="both">
                    {lang === 'ta'
                      ? 'இரண்டு விலைகளும் (ஒற்றை விலை இருந்தால்)'
                      : 'Both Electrician & Customer (when file has 1 price column)'}
                  </option>
                )}
              </select>
            </div>

            <div className="flex items-end">
              <label className="inline-flex w-full sm:w-auto cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                <FileUp className="h-4 w-4" />
                <span>
                  {busy
                    ? t('loading')
                    : lang === 'ta'
                    ? 'Excel (.xlsx / .csv) அல்லது PDF பதிவேற்றவும்'
                    : 'Upload .xlsx, .csv, or .pdf for Preview'}
                </span>
                <input
                  type="file"
                  accept=".xlsx,.csv,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handlePriceListUploadPreview(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {plPreview && (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold uppercase">
                  {plPreview.fileType}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">
                  Rows: {plPreview.totalRows}
                </span>
                <span className="rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-800">
                  Matched: {plPreview.matchedCount}
                </span>
                <span className="rounded-full bg-amber-100 px-3 py-1 font-semibold text-amber-800">
                  Unmatched: {plPreview.unmatchedCount}
                </span>
                {plPreview.invalidCount > 0 && (
                  <span className="rounded-full bg-rose-100 px-3 py-1 font-semibold text-rose-800">
                    Invalid/No Price: {plPreview.invalidCount}
                  </span>
                )}
              </div>

              {plPreview.detectedGenericPriceColumn && priceTargetMode === 'auto' && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Single generic price column detected. Select{' '}
                  <strong>Electrician Price Only</strong> or <strong>Customer Price Only</strong> above before confirming.
                </div>
              )}

              {plPreview.unmatchedCount > 0 && canCreateProduct && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 space-y-3 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-blue-900">
                    <input
                      type="checkbox"
                      checked={plCreateUnmatched}
                      onChange={(e) => setPlCreateUnmatched(e.target.checked)}
                      className="h-4 w-4 rounded"
                    />
                    <span>
                      {lang === 'ta'
                        ? 'பட்டியலில் இல்லாத பொருட்களை புதிய பொருட்களாக சேர்க்கவும்'
                        : 'Create unmatched products as new items in the catalogue'}
                    </span>
                  </label>
                  {plCreateUnmatched && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
                      <div>
                        <label className="mb-1 block font-medium text-slate-700">
                          Default {t('category')}
                        </label>
                        <select
                          value={plDefaultCategoryId}
                          onChange={(e) => setPlDefaultCategoryId(e.target.value)}
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                        >
                          {categories.map((c) => (
                            <option key={c._id} value={c._id}>
                              {localizedName(c.nameTa, c.nameEn)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-slate-700">
                          Default {t('unit')}
                        </label>
                        <select
                          value={plDefaultUnitId}
                          onChange={(e) => setPlDefaultUnitId(e.target.value)}
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                        >
                          {units.map((u) => (
                            <option key={u._id} value={u._id}>
                              {localizedName(u.nameTa, u.nameEn)} ({u.symbol})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-3 py-2 text-left">Row</th>
                      <th className="px-3 py-2 text-left">Uploaded Name / SKU</th>
                      <th className="px-3 py-2 text-left">Matched Catalogue Item</th>
                      <th className="px-3 py-2 text-right">Elec. Price (Old → New)</th>
                      <th className="px-3 py-2 text-right">Cust. Price (Old → New)</th>
                      <th className="px-3 py-2 text-left">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {plPreview.rows.map((r) => {
                      const nextPrices = effectiveRowPrices(r);
                      const selectedKey = r.matchedProductId
                        ? `${r.matchedProductId}::${r.matchedVariationId || ''}`
                        : '';
                      return (
                        <tr
                          key={r.rowNumber}
                          className={
                            r.errors.length > 0
                              ? 'bg-rose-50/70'
                              : r.action === 'skip'
                              ? 'opacity-55 bg-slate-50'
                              : ''
                          }
                        >
                          <td className="px-3 py-2">{r.rowNumber}</td>
                          <td className="px-3 py-2">
                            <p className="font-semibold text-slate-900">{r.displayName}</p>
                            {r.sku && <p className="font-mono text-[11px] text-slate-500">SKU: {r.sku}</p>}
                          </td>
                          <td className="px-3 py-2 min-w-[220px]">
                            <select
                              value={selectedKey}
                              onChange={(e) => updatePreviewRowTarget(r.rowNumber, e.target.value)}
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="">-- Unmatched (New / Skip) --</option>
                              {plPreview.targetCandidates.map((cand) => (
                                <option key={cand.key} value={cand.key}>
                                  {cand.sku} - {cand.nameTa}
                                  {cand.size ? ` (${cand.size})` : ''}
                                </option>
                              ))}
                            </select>
                            {r.matchType !== 'unmatched' && (
                              <span className="mt-0.5 inline-block text-[10px] text-emerald-700 font-medium">
                                Auto-matched ({r.matchType})
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            <span className="text-slate-400">
                              {r.currentElectricianPrice ?? '-'}
                            </span>{' '}
                            →{' '}
                            <span className="font-bold text-blue-700">
                              {nextPrices.e ?? '-'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            <span className="text-slate-400">
                              {r.currentCustomerPrice ?? '-'}
                            </span>{' '}
                            →{' '}
                            <span className="font-bold text-emerald-700">
                              {nextPrices.c ?? '-'}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            {r.errors.length > 0 ? (
                              <span className="text-rose-700 font-medium">{r.errors.join('; ')}</span>
                            ) : (
                              <select
                                value={r.action}
                                onChange={(e) =>
                                  updatePreviewRowAction(
                                    r.rowNumber,
                                    e.target.value as ParsedPriceListRow['action']
                                  )
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                              >
                                {r.matchedProductId && <option value="update">Update Price</option>}
                                {!r.matchedProductId && canCreateProduct && (
                                  <option value="create_new">Create New</option>
                                )}
                                <option value="skip">Skip</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPlPreview(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  disabled={
                    busy ||
                    (plPreview.detectedGenericPriceColumn && priceTargetMode === 'auto') ||
                    plPreview.rows.every((r) => r.action === 'skip' || r.errors.length > 0)
                  }
                  onClick={handlePriceListCommit}
                  className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {lang === 'ta'
                    ? 'விலை பட்டியலை உறுதிசெய்து புதுப்பிக்கவும்'
                    : 'Confirm & Update Price List'}
                </button>
              </div>
            </div>
          )}

          {plCommitResult && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm space-y-2">
              <p className="font-bold text-emerald-900">
                Price List Updated: {plCommitResult.updatedCount} updated, {plCommitResult.createdCount} created,{' '}
                {plCommitResult.skippedCount} skipped, {plCommitResult.failedCount} failed
              </p>
              {plCommitResult.failedRows.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-rose-800">
                  {plCommitResult.failedRows.map((fr) => (
                    <li key={fr.rowNumber}>
                      Row {fr.rowNumber} ({fr.label}): {fr.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Full Template Import */}
      {activeTab === 'full' && canImport && (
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
