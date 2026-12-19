import React, { useCallback, useEffect, useState } from 'react';
import {
  Grid,
  Keyboard,
  List,
  Package,
  PlusCircle,
  Search,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTamilKeyboard } from '../context/TamilKeyboardContext';
import { Brand, Category, Product, Subcategory } from '../types';

export function CataloguePage() {
  const { hasPermission, shopSettings } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const { openKeyboard } = useTamilKeyboard();
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [subcategoryId, setSubcategoryId] = useState(searchParams.get('subcategoryId') || '');
  const [brandId, setBrandId] = useState(searchParams.get('brandId') || '');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<Product[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [catRes, brandRes] = await Promise.all([
          apiClient.get<{ success: boolean; items: Category[] }>('/master/categories', {
            params: { activeOnly: true },
          }),
          apiClient.get<{ success: boolean; items: Brand[] }>('/master/brands', {
            params: { activeOnly: true },
          }),
        ]);
        setCategories(catRes.data.items);
        setBrands(brandRes.data.items);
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

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get<{
        success: boolean;
        items: Product[];
        pagination: { total: number; page: number; totalPages: number };
      }>('/products', {
        params: {
          q: q.trim() || undefined,
          categoryId: categoryId || undefined,
          subcategoryId: subcategoryId || undefined,
          brandId: brandId || undefined,
          page,
          limit: 24,
        },
      });
      setProducts(res.data.items);
      setTotal(res.data.pagination.total);
      setTotalPages(res.data.pagination.totalPages);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, subcategoryId, brandId, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProducts();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadProducts]);

  const currency = shopSettings?.currencySymbol || '₹';
  const canViewElec = hasPermission(PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
  const canViewCust = hasPermission(PERMISSIONS.PRICE_VIEW_CUSTOMER);

  const formatPrice = (val?: string | null) =>
    val !== null && val !== undefined ? `${currency}${val}` : t('priceUnavailable');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-700">{t('catalogue')}</h1>
          <p className="text-xs font-medium text-slate-500">
            {total} {lang === 'ta' ? 'பொருட்கள்' : 'products'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-teal-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`rounded-lg p-1.5 ${
                viewMode === 'grid' ? 'bg-teal-600 text-white' : 'text-slate-600'
              }`}
            >
              <Grid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`rounded-lg p-1.5 ${
                viewMode === 'list' ? 'bg-teal-600 text-white' : 'text-slate-600'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          {hasPermission(PERMISSIONS.PRODUCT_CREATE) && (
            <Link
              to="/products/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-700"
            >
              <PlusCircle className="h-4 w-4" />
              <span>{t('addProduct')}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              const val = e.target.value;
              setQ(val);
              setPage(1);
              setSearchParams(val ? { q: val } : {});
            }}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="w-full rounded-xl border border-slate-300 pl-9 pr-28 py-2 text-sm font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
          />
          <div className="absolute right-2 top-1.5 flex items-center gap-1">
            <VoiceInputButton
              defaultVoiceLang={lang === 'ta' ? 'ta-IN' : 'en-IN'}
              onResult={(spoken) => {
                setQ(spoken);
                setPage(1);
                setSearchParams(spoken ? { q: spoken } : {});
              }}
              replaceOnResult
              size="sm"
            />
            <button
              type="button"
              onClick={(e) => {
                const input = e.currentTarget.closest('.relative')?.querySelector('input');
                openKeyboard(input);
              }}
              title={t('tamilKeyboard')}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
            >
              <Keyboard className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setSubcategoryId('');
              setPage(1);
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
            onChange={(e) => {
              setSubcategoryId(e.target.value);
              setPage(1);
            }}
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
            onChange={(e) => {
              setBrandId(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
          >
            <option value="">{t('allBrands')}</option>
            {brands.map((b) => (
              <option key={b._id} value={b._id}>
                {localizedName(b.nameTa, b.nameEn)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          {t('loading')}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          {t('noResults')}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {products.map((p) => {
            const cat = typeof p.categoryId === 'object' ? p.categoryId : null;
            const brand = p.brandId && typeof p.brandId === 'object' ? p.brandId : null;
            const firstVar = p.variations?.[0];

            return (
              <Link
                key={p._id}
                to={`/products/${p._id}`}
                className="group flex flex-col rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-sm hover:border-teal-400 hover:shadow-md transition-all"
              >
                <div className="aspect-[4/3] w-full bg-slate-100 flex items-center justify-center overflow-hidden">
                  {p.primaryImageUrl ? (
                    <img
                      src={p.primaryImageUrl}
                      alt={p.nameTa}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <Package className="h-10 w-10 text-slate-300" />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="truncate font-semibold text-teal-700">
                      {cat ? localizedName(cat.nameTa, cat.nameEn) : ''}
                    </span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">
                      {p.sku}
                    </span>
                  </div>
                  <h2 className="mt-1 font-semibold text-slate-700 truncate">{p.nameTa}</h2>
                  <p className="text-xs font-medium text-slate-500 truncate min-h-[16px]">
                    {p.nameEn || '\u00A0'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 truncate min-h-[16px]">
                    {brand ? localizedName(brand.nameTa, brand.nameEn) : '\u00A0'}
                  </p>

                  <div className="mt-auto pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                    {p.hasVariations && p.variations.length > 0 ? (
                      <>
                        <p className="font-semibold text-teal-700 truncate">
                          {p.variations.length} {lang === 'ta' ? 'அளவுகள்' : 'variations'} (
                          {firstVar?.size}...)
                        </p>
                        {canViewElec && (
                          <div className="flex justify-between rounded-lg bg-indigo-50/70 px-2.5 py-1">
                            <span className="text-indigo-700">{t('electricianPrice')}:</span>
                            <span className="font-semibold text-indigo-800">
                              {formatPrice(firstVar?.electricianPrice)}
                            </span>
                          </div>
                        )}
                        {canViewCust && (
                          <div className="flex justify-between rounded-lg bg-emerald-50/70 px-2.5 py-1">
                            <span className="text-emerald-700">{t('customerPrice')}:</span>
                            <span className="font-semibold text-emerald-800">
                              {formatPrice(firstVar?.customerPrice)}
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="font-semibold text-slate-500 truncate">
                          {p.baseSize || (lang === 'ta' ? 'நிலையான அளவு' : 'Standard size')}
                        </p>
                        {canViewElec && (
                          <div className="flex justify-between rounded-lg bg-indigo-50/70 px-2.5 py-1">
                            <span className="text-indigo-700">{t('electricianPrice')}:</span>
                            <span className="font-semibold text-indigo-800">
                              {formatPrice(p.baseElectricianPrice)}
                            </span>
                          </div>
                        )}
                        {canViewCust && (
                          <div className="flex justify-between rounded-lg bg-emerald-50/70 px-2.5 py-1">
                            <span className="text-emerald-700">{t('customerPrice')}:</span>
                            <span className="font-semibold text-emerald-800">
                              {formatPrice(p.baseCustomerPrice)}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-teal-50/80">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-teal-900">Product</th>
                <th className="px-4 py-3 text-left font-semibold text-teal-900">{t('sku')}</th>
                <th className="px-4 py-3 text-left font-semibold text-teal-900">{t('category')}</th>
                {canViewElec && (
                  <th className="px-4 py-3 text-right font-semibold text-indigo-800">
                    {t('electricianPrice')}
                  </th>
                )}
                {canViewCust && (
                  <th className="px-4 py-3 text-right font-semibold text-emerald-800">
                    {t('customerPrice')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => {
                const cat = typeof p.categoryId === 'object' ? p.categoryId : null;
                const firstVar = p.variations?.[0];
                const elecPrice = p.hasVariations
                  ? firstVar?.electricianPrice
                  : p.baseElectricianPrice;
                const custPrice = p.hasVariations ? firstVar?.customerPrice : p.baseCustomerPrice;

                return (
                  <tr key={p._id} className="hover:bg-teal-50/30">
                    <td className="px-4 py-3">
                      <Link
                        to={`/products/${p._id}`}
                        className="font-semibold text-teal-700 hover:underline"
                      >
                        {p.nameTa}
                      </Link>
                      {p.nameEn && <p className="text-xs text-slate-500">{p.nameEn}</p>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.sku}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {cat ? localizedName(cat.nameTa, cat.nameEn) : '-'}
                    </td>
                    {canViewElec && (
                      <td className="px-4 py-3 text-right font-semibold text-indigo-800">
                        {formatPrice(elecPrice)}
                      </td>
                    )}
                    {canViewCust && (
                      <td className="px-4 py-3 text-right font-semibold text-emerald-800">
                        {formatPrice(custPrice)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Prev
          </button>
          <span className="text-sm text-slate-600">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
