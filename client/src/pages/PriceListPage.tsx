import React, { useCallback, useEffect, useState } from 'react';
import { Download, Keyboard, Search, ShieldCheck, UserCheck } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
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
  const [error, setError] = useState('');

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
  const canDownloadPdf =
    mode === 'electrician'
      ? hasPermission(PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN)
      : hasPermission(PERMISSIONS.PDF_DOWNLOAD_CUSTOMER);

  const isElectrician = mode === 'electrician';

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

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-lg border border-slate-300 pl-9 pr-10 py-2 text-sm"
          />
          <button
            type="button"
            onClick={(e) => openKeyboard(e.currentTarget.parentElement?.querySelector('input'))}
            className="absolute right-2 top-1.5 rounded p-1 text-slate-500 hover:bg-slate-100"
          >
            <Keyboard className="h-4 w-4" />
          </button>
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

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className={isElectrician ? 'bg-blue-950 text-white' : 'bg-emerald-950 text-white'}>
            <tr>
              <th className="px-4 py-3 text-left font-semibold">#</th>
              <th className="px-4 py-3 text-left font-semibold">{t('category')}</th>
              <th className="px-4 py-3 text-left font-semibold">Product</th>
              <th className="px-4 py-3 text-left font-semibold">{t('sku')}</th>
              <th className="px-4 py-3 text-left font-semibold">{t('size')}</th>
              <th className="px-4 py-3 text-left font-semibold">{t('unit')}</th>
              <th className="px-4 py-3 text-right font-semibold">
                {isElectrician ? t('electricianPrice') : t('customerPrice')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  {t('loading')}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  {t('noResults')}
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => {
                const priceVal = isElectrician ? r.electricianPrice : r.customerPrice;
                return (
                  <tr key={`${r.productId}-${r.variationId || 'base'}`} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {localizedName(r.categoryNameTa, r.categoryNameEn)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.nameTa}</p>
                      {r.nameEn && <p className="text-xs text-slate-500">{r.nameEn}</p>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{r.sku}</td>
                    <td className="px-4 py-3 font-medium">{r.size}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {r.unitSymbol || localizedName(r.unitNameTa, r.unitNameEn) || '-'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        isElectrician ? 'text-blue-800' : 'text-emerald-800'
                      }`}
                    >
                      {priceVal !== null && priceVal !== undefined
                        ? `${currency}${priceVal}`
                        : t('priceUnavailable')}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
