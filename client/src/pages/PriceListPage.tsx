import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Edit2,
  ExternalLink,
  FileUp,
  Keyboard,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ToastBanner } from '../components/common/ToastBanner';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTamilKeyboard } from '../context/TamilKeyboardContext';
import { Brand, Category, PriceListRow, Subcategory, Unit } from '../types';

export function PriceListPage({ mode }: { mode: 'electrician' | 'customer' }) {
  const { hasPermission, shopSettings } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const { openKeyboard } = useTamilKeyboard();

  const [rows, setRows] = useState<PriceListRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [size, setSize] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editModal, setEditModal] = useState<{
    row: PriceListRow;
    priceValue: string;
    reason: string;
  } | null>(null);

  const [deleteModal, setDeleteModal] = useState<PriceListRow | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [catRes, brandRes, unitRes] = await Promise.all([
          apiClient.get<{ success: boolean; items: Category[] }>('/master/categories', {
            params: { activeOnly: true },
          }),
          apiClient.get<{ success: boolean; items: Brand[] }>('/master/brands', {
            params: { activeOnly: true },
          }),
          apiClient.get<{ success: boolean; items: Unit[] }>('/master/units', {
            params: { activeOnly: true },
          }),
        ]);
        setCategories(catRes.data.items);
        setBrands(brandRes.data.items);
        setUnits(unitRes.data.items);
      } catch {
        // Handled in main fetch
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean; items: Subcategory[] }>(
          '/master/subcategories',
          { params: { ...(categoryId ? { categoryId } : {}), activeOnly: true } }
        );
        setSubcategories(res.data.items);
      } catch {
        setSubcategories([]);
      }
    })();
  }, [categoryId]);

  const loadPriceList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint =
        mode === 'electrician'
          ? '/products/price-list/electrician'
          : '/products/price-list/customer';
      const res = await apiClient.get<{ success: boolean; items: PriceListRow[] }>(endpoint, {
        params: {
          q: q.trim() || undefined,
          categoryId: categoryId || undefined,
          subcategoryId: subcategoryId || undefined,
          brandId: brandId || undefined,
          unitId: unitId || undefined,
          size: size.trim() || undefined,
        },
      });
      setRows(res.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [mode, q, categoryId, subcategoryId, brandId, unitId, size]);

  useEffect(() => {
    const timer = setTimeout(() => void loadPriceList(), 250);
    return () => clearTimeout(timer);
  }, [loadPriceList]);

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setError('');
    try {
      const res = await apiClient.get(`/exports/pdf/${mode}`, {
        params: {
          lang,
          q: q.trim() || undefined,
          categoryId: categoryId || undefined,
          subcategoryId: subcategoryId || undefined,
          brandId: brandId || undefined,
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${mode}-price-list.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setDownloadingPdf(false);
    }
  };

  const currency = shopSettings?.currencySymbol || '₹';
  const isElectrician = mode === 'electrician';
  const canDownloadPdf = isElectrician
    ? hasPermission(PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN)
    : hasPermission(PERMISSIONS.PDF_DOWNLOAD_CUSTOMER);
  const canEditPrice = isElectrician
    ? hasPermission(PERMISSIONS.PRICE_EDIT_ELECTRICIAN)
    : hasPermission(PERMISSIONS.PRICE_EDIT_CUSTOMER);
  const canEditProduct = hasPermission(PERMISSIONS.PRODUCT_EDIT);
  const canDeleteProduct = hasPermission(PERMISSIONS.PRODUCT_DELETE);
  const showActionsCol = canEditPrice || canEditProduct || canDeleteProduct;

  const openEditRow = (row: PriceListRow) => {
    const currentPrice = isElectrician ? row.electricianPrice : row.customerPrice;
    setError('');
    setSuccess('');
    setEditModal({
      row,
      priceValue: currentPrice ?? '',
      reason: '',
    });
  };

  const handleSaveRowPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;
    setSavingEdit(true);
    setError('');
    setSuccess('');
    try {
      const trimmed = editModal.priceValue.trim();
      const payload = isElectrician
        ? {
            variationId: editModal.row.variationId,
            electricianPrice: trimmed === '' ? null : trimmed,
            reason: editModal.reason.trim() || 'Updated from Electrician Price List',
          }
        : {
            variationId: editModal.row.variationId,
            customerPrice: trimmed === '' ? null : trimmed,
            reason: editModal.reason.trim() || 'Updated from Customer Price List',
          };

      await apiClient.patch(`/products/${editModal.row.productId}/prices`, payload);
      setEditModal(null);
      setSuccess(lang === 'ta' ? 'விலை புதுப்பிக்கப்பட்டது' : 'Price updated successfully');
      await loadPriceList();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (scope: 'variation' | 'product') => {
    if (!deleteModal) return;
    setDeleting(true);
    setError('');
    setSuccess('');
    try {
      if (scope === 'variation' && deleteModal.variationId) {
        await apiClient.delete(
          `/products/${deleteModal.productId}/variations/${deleteModal.variationId}`
        );
        setSuccess(lang === 'ta' ? 'மாறுபாடு நீக்கப்பட்டது' : 'Variation deleted successfully');
      } else {
        await apiClient.delete(`/products/${deleteModal.productId}`);
        setSuccess(lang === 'ta' ? 'பொருள் நீக்கப்பட்டது' : 'Product deleted successfully');
      }
      setDeleteModal(null);
      await loadPriceList();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {isElectrician ? (
            <ShieldCheck className="h-6 w-6 text-blue-700" />
          ) : (
            <UserCheck className="h-6 w-6 text-emerald-700" />
          )}
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {isElectrician ? t('electricianPriceList') : t('customerPriceList')}
            </h1>
            <p className="text-xs text-slate-500">
              {isElectrician
                ? lang === 'ta'
                  ? 'எலக்ட்ரீசியன் விலை மட்டும் காண்பிக்கப்படும்'
                  : 'Displays Electrician Price only'
                : lang === 'ta'
                ? 'வாடிக்கையாளர் விலை மட்டும் காண்பிக்கப்படும்'
                : 'Displays Customer Price only'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(hasPermission(PERMISSIONS.EXCEL_IMPORT) ||
            hasPermission(
              isElectrician ? PERMISSIONS.PRICE_EDIT_ELECTRICIAN : PERMISSIONS.PRICE_EDIT_CUSTOMER
            )) && (
            <Link
              to={`/excel?tab=price-list&mode=${mode}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4 text-blue-700" />
              <span>{lang === 'ta' ? 'Excel / PDF விலை பதிவேற்றம்' : 'Update via Excel / PDF'}</span>
            </Link>
          )}
          {canDownloadPdf && (
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                isElectrician
                  ? 'bg-blue-700 hover:bg-blue-800'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              <Download className="h-4 w-4" />
              <span>{downloadingPdf ? t('loading') : t('downloadPdf')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-28 py-2 text-sm"
          />
          <div className="absolute right-2 top-1.5 flex items-center gap-1">
            <VoiceInputButton
              defaultVoiceLang={lang === 'ta' ? 'ta-IN' : 'en-IN'}
              onResult={(spoken) => setQ(spoken)}
              replaceOnResult
              size="sm"
            />
            <button
              type="button"
              onClick={(e) =>
                openKeyboard(e.currentTarget.closest('.relative')?.querySelector('input'))
              }
              className="rounded p-1 text-slate-500 hover:bg-slate-100"
            >
              <Keyboard className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setSubcategoryId('');
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">{t('allCategories')}</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {localizedName(c.nameTa, c.nameEn)}
              </option>
            ))}
          </select>

          <select
            value={subcategoryId}
            onChange={(e) => setSubcategoryId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">{t('allSubcategories')}</option>
            {subcategories.map((s) => (
              <option key={s._id} value={s._id}>
                {localizedName(s.nameTa, s.nameEn)}
              </option>
            ))}
          </select>

          <select
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">{t('allBrands')}</option>
            {brands.map((b) => (
              <option key={b._id} value={b._id}>
                {localizedName(b.nameTa, b.nameEn)}
              </option>
            ))}
          </select>

          <select
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">{t('allUnits')}</option>
            {units.map((u) => (
              <option key={u._id} value={u._id}>
                {localizedName(u.nameTa, u.nameEn)}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={size}
            onChange={(e) => setSize(e.target.value)}
            placeholder={lang === 'ta' ? 'அளவு வடிகட்டி' : 'Filter by size'}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      <ToastBanner message={success} onClose={() => setSuccess('')} />

      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-xs font-medium text-slate-600">
          <span>
            {lang === 'ta'
              ? `மொத்தம் ${rows.length} பொருட்கள்`
              : `Showing ${rows.length} item${rows.length === 1 ? '' : 's'}`}
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              isElectrician
                ? 'bg-indigo-100 text-indigo-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {isElectrician ? t('electricianPrice') : t('customerPrice')} ({currency})
          </span>
        </div>

        {/* Desktop & Tablet Clean 5-Column Table (No Horizontal Scroll) */}
        <div className="hidden md:block">
          <table className="w-full divide-y divide-slate-200 text-sm">
            <thead
              className={
                isElectrician ? 'bg-indigo-800 text-white' : 'bg-emerald-800 text-white'
              }
            >
              <tr>
                <th className="w-10 px-3 py-3 text-center text-xs font-semibold">#</th>
                <th className="px-3 py-3 text-left text-xs font-semibold">
                  {lang === 'ta' ? 'பொருள்' : 'Product'}
                </th>
                <th className="w-36 px-3 py-3 text-left text-xs font-semibold">
                  {t('size')} / {t('unit')}
                </th>
                <th className="w-32 px-3 py-3 text-right text-xs font-semibold">
                  {isElectrician ? t('electricianPrice') : t('customerPrice')}
                </th>
                {showActionsCol && (
                  <th className="w-24 px-3 py-3 text-right text-xs font-semibold">
                    {lang === 'ta' ? 'செயல்கள்' : 'Actions'}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={showActionsCol ? 5 : 4} className="px-4 py-8 text-center text-slate-500">
                    {t('loading')}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={showActionsCol ? 5 : 4} className="px-4 py-8 text-center text-slate-500">
                    {t('noResults')}
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => {
                  const priceVal = isElectrician ? r.electricianPrice : r.customerPrice;
                  const categoryLabel = localizedName(r.categoryNameTa, r.categoryNameEn);
                  const unitLabel = r.unitSymbol || localizedName(r.unitNameTa, r.unitNameEn) || '';

                  return (
                    <tr
                      key={`${r.productId}-${r.variationId || 'base'}`}
                      className={`align-middle transition-colors odd:bg-white even:bg-slate-50/40 ${
                        isElectrician ? 'hover:bg-indigo-50/40' : 'hover:bg-emerald-50/40'
                      }`}
                    >
                      <td className="px-3 py-3 text-center text-xs font-semibold tabular-nums text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3 min-w-0">
                        <p className="font-semibold text-slate-800 leading-snug">{r.nameTa}</p>
                        <p className="mt-0.5 text-xs text-slate-500 leading-snug">
                          {r.nameEn ? `${r.nameEn} · ` : ''}
                          <span className="font-mono text-[11px] text-slate-600">{r.sku}</span>
                          {categoryLabel ? ` · ${categoryLabel}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs font-semibold text-slate-700">
                        <span>{r.size || '-'}</span>
                        {unitLabel && (
                          <span className="ml-1 font-normal text-slate-500">({unitLabel})</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        {priceVal !== null && priceVal !== undefined ? (
                          <span
                            className={`inline-flex items-center justify-end rounded-lg border px-2.5 py-1 text-sm font-bold tabular-nums ${
                              isElectrician
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-900'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            }`}
                          >
                            {currency}
                            {priceVal}
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-slate-400">
                            {t('priceUnavailable')}
                          </span>
                        )}
                      </td>
                      {showActionsCol && (
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {(canEditPrice || canEditProduct) && (
                              <button
                                type="button"
                                onClick={() => openEditRow(r)}
                                title={t('edit')}
                                aria-label={`Edit ${r.nameEn || r.nameTa}`}
                                className="rounded-lg border border-teal-200 bg-teal-50 p-1.5 text-teal-800 hover:bg-teal-100"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDeleteProduct && (
                              <button
                                type="button"
                                onClick={() => setDeleteModal(r)}
                                title={t('delete')}
                                aria-label={`Delete ${r.nameEn || r.nameTa}`}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Simple Card List (No Horizontal Scroll) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {loading ? (
            <div className="p-6 text-center text-sm text-slate-500">{t('loading')}</div>
          ) : rows.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">{t('noResults')}</div>
          ) : (
            rows.map((r) => {
              const priceVal = isElectrician ? r.electricianPrice : r.customerPrice;
              const categoryLabel = localizedName(r.categoryNameTa, r.categoryNameEn);
              const unitLabel = r.unitSymbol || localizedName(r.unitNameTa, r.unitNameEn) || '';
              return (
                <div key={`m-${r.productId}-${r.variationId || 'base'}`} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800">{r.nameTa}</p>
                      {r.nameEn && <p className="text-xs text-slate-500">{r.nameEn}</p>}
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        <span className="font-mono">{r.sku}</span>
                        {categoryLabel ? ` · ${categoryLabel}` : ''}
                      </p>
                    </div>
                    {priceVal !== null && priceVal !== undefined ? (
                      <span
                        className={`shrink-0 rounded-lg border px-2.5 py-1 text-sm font-bold tabular-nums ${
                          isElectrician
                            ? 'border-indigo-200 bg-indigo-50 text-indigo-900'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        }`}
                      >
                        {currency}
                        {priceVal}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">{t('priceUnavailable')}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700">
                      {r.size || '-'} {unitLabel ? `(${unitLabel})` : ''}
                    </span>
                    {showActionsCol && (
                      <div className="flex items-center gap-1.5">
                        {(canEditPrice || canEditProduct) && (
                          <button
                            type="button"
                            onClick={() => openEditRow(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 font-semibold text-teal-800"
                          >
                            <Edit2 className="h-3 w-3" />
                            <span>{t('edit')}</span>
                          </button>
                        )}
                        {canDeleteProduct && (
                          <button
                            type="button"
                            onClick={() => setDeleteModal(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{t('delete')}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Quick Edit Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {lang === 'ta' ? 'விலை / விவரம் திருத்தவும்' : 'Edit Price & Product'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {editModal.row.nameTa}
                  {editModal.row.nameEn ? ` (${editModal.row.nameEn})` : ''} ·{' '}
                  <span className="font-mono">{editModal.row.sku}</span>
                  {editModal.row.size && editModal.row.size !== '-' ? ` · ${editModal.row.size}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {canEditPrice && (
              <form onSubmit={handleSaveRowPrice} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {isElectrician ? t('electricianPrice') : t('customerPrice')} ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editModal.priceValue}
                    onChange={(e) => setEditModal({ ...editModal, priceValue: e.target.value })}
                    placeholder={lang === 'ta' ? 'காலியாக விட்டால் விலை இல்லை' : 'Leave blank if unavailable'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {lang === 'ta' ? 'காரணம் (விருப்பம்)' : 'Reason (optional)'}
                  </label>
                  <input
                    type="text"
                    value={editModal.reason}
                    onChange={(e) => setEditModal({ ...editModal, reason: e.target.value })}
                    placeholder={lang === 'ta' ? 'விலை மாற்றத்திற்கான குறிப்பு' : 'Note for price history'}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {canEditProduct ? (
                    <Link
                      to={`/products/${editModal.row.productId}/edit`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{lang === 'ta' ? 'முழு பொருளையும் திருத்து' : 'Edit Full Product'}</span>
                    </Link>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditModal(null)}
                      className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                        isElectrician
                          ? 'bg-teal-700 hover:bg-teal-800'
                          : 'bg-emerald-700 hover:bg-emerald-800'
                      }`}
                    >
                      {savingEdit ? t('loading') : t('save')}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {!canEditPrice && canEditProduct && (
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModal(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  {t('cancel')}
                </button>
                <Link
                  to={`/products/${editModal.row.productId}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{lang === 'ta' ? 'முழு பொருளையும் திருத்து' : 'Edit Full Product'}</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-rose-800">
                  {lang === 'ta' ? 'நீக்குவதை உறுதிப்படுத்தவும்' : 'Confirm Delete'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {deleteModal.nameTa}
                  {deleteModal.nameEn ? ` (${deleteModal.nameEn})` : ''} ·{' '}
                  <span className="font-mono">{deleteModal.sku}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              {deleteModal.variationId
                ? lang === 'ta'
                  ? `இந்த அளவு (${deleteModal.size}) மாறுபாட்டை மட்டும் நீக்க வேண்டுமா அல்லது முழு பொருளையும் நீக்க வேண்டுமா?`
                  : `Delete only this variation (${deleteModal.size}) or delete the entire product?`
                : lang === 'ta'
                ? 'இந்த பொருளை நிரந்தரமாக நீக்க வேண்டுமா?'
                : 'Are you sure you want to delete this product permanently?'}
            </p>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteModal(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('cancel')}
              </button>
              {deleteModal.variationId && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete('variation')}
                  className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                >
                  {deleting
                    ? t('loading')
                    : lang === 'ta'
                    ? 'இந்த மாறுபாட்டை மட்டும் நீக்கு'
                    : 'Delete Variation Only'}
                </button>
              )}
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete('product')}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
              >
                {deleting
                  ? t('loading')
                  : lang === 'ta'
                  ? 'முழு பொருளையும் நீக்கு'
                  : 'Delete Product'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
