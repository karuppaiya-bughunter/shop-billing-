import React, { useCallback, useEffect, useState } from 'react';
import {
  Grid,
  Keyboard,
  List,
  Package,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTamilKeyboard } from '../context/TamilKeyboardContext';
import { Brand, Category, Product, Subcategory } from '../types';

type PriceDisplayFilter = 'both' | 'electrician' | 'customer';

export function StaffPriceListPage() {
  const { user, hasPermission, shopSettings } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const { openKeyboard } = useTamilKeyboard();

  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [priceFilter, setPriceFilter] = useState<PriceDisplayFilter>('both');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('grid');
  const [page, setPage] = useState(1);

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quickProduct, setQuickProduct] = useState<Product | null>(null);

  const canViewElec = hasPermission(PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
  const canViewCust = hasPermission(PERMISSIONS.PRICE_VIEW_CUSTOMER);
  const showElec = canViewElec && (priceFilter === 'both' || priceFilter === 'electrician');
  const showCust = canViewCust && (priceFilter === 'both' || priceFilter === 'customer');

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
          limit: 50,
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
    const timer = setTimeout(() => void loadProducts(), 200);
    return () => clearTimeout(timer);
  }, [loadProducts]);

  const currency = shopSettings?.currencySymbol || '₹';
  const formatPrice = (val?: string | null) =>
    val !== null && val !== undefined ? `${currency}${val}` : t('priceUnavailable');

  const isSearching = q.trim().length > 0;
  const hasFilters = Boolean(q.trim() || categoryId || subcategoryId || brandId);
  const resetFilters = () => {
    setQ('');
    setCategoryId('');
    setSubcategoryId('');
    setBrandId('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Rich Midnight Navy + Indigo + Amber Counter Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-900/20 bg-gradient-to-br from-slate-900 via-[#1a2442] to-[#2b2d6e] p-5 sm:p-6 text-white shadow-lg">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-amber-400/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-36 w-36 rounded-full bg-indigo-400/15 blur-2xl" />

        <div className="relative flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3 w-3" />
              <span>
                {lang === 'ta' ? 'கடை கவுண்டர் விலை பட்டியல்' : 'REK COUNTER PRICE DESK'}
              </span>
            </div>
            <h1 className="mt-2 text-xl sm:text-2xl font-semibold text-white tracking-tight">
              {t('staffPriceList')}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
              {user?.name ? `${user.name} · ` : ''}
              <span className="font-semibold text-amber-200">{total}</span>{' '}
              {lang === 'ta'
                ? 'பொருட்கள் — விரைவு விலை சரிபார்ப்பு'
                : 'products ready for instant counter lookup'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Price Filter Switch */}
            <div className="inline-flex rounded-xl border border-white/15 bg-slate-950/40 p-1 text-xs font-semibold backdrop-blur">
              <button
                type="button"
                onClick={() => setPriceFilter('both')}
                className={`rounded-lg px-3 py-1.5 transition-all ${
                  priceFilter === 'both'
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {lang === 'ta' ? 'இரண்டு விலை' : 'Both Prices'}
              </button>
              {canViewElec && (
                <button
                  type="button"
                  onClick={() => setPriceFilter('electrician')}
                  className={`rounded-lg px-3 py-1.5 transition-all ${
                    priceFilter === 'electrician'
                      ? 'bg-indigo-400 text-slate-950 shadow-xs'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {t('electricianPrice')}
                </button>
              )}
              {canViewCust && (
                <button
                  type="button"
                  onClick={() => setPriceFilter('customer')}
                  className={`rounded-lg px-3 py-1.5 transition-all ${
                    priceFilter === 'customer'
                      ? 'bg-emerald-400 text-slate-950 shadow-xs'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {t('customerPrice')}
                </button>
              )}
            </div>

            {/* Cards / Table View Toggle */}
            <div className="inline-flex rounded-xl border border-white/15 bg-slate-950/40 p-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Price card view"
                title={lang === 'ta' ? 'அட்டை வடிவம்' : 'Card View'}
                className={`rounded-lg p-1.5 transition-all ${
                  viewMode === 'grid'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <Grid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Price table view"
                title={lang === 'ta' ? 'அட்டவணை வடிவம்' : 'Table View'}
                className={`rounded-lg p-1.5 transition-all ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Elevated Counter Search Bar with Voice & Tamil Keyboard */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-3.5 h-5 w-5 text-indigo-500" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="w-full rounded-2xl border-0 bg-white py-3 pl-12 pr-36 text-sm font-medium text-slate-800 shadow-md placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
          <div className="absolute right-2.5 top-2 flex items-center gap-1">
            {isSearching && (
              <button
                type="button"
                onClick={() => {
                  setQ('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <VoiceInputButton
              defaultVoiceLang={lang === 'ta' ? 'ta-IN' : 'en-IN'}
              onResult={(spoken) => {
                setQ(spoken);
                setPage(1);
              }}
              replaceOnResult
              size="sm"
            />
            <button
              type="button"
              onClick={(e) =>
                openKeyboard(e.currentTarget.closest('.relative')?.querySelector('input'))
              }
              title={t('tamilKeyboard')}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <Keyboard className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Quick-Tap Strip + Compact Filters (hidden while actively searching) */}
      {!isSearching && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm space-y-3">
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCategoryId('');
                setSubcategoryId('');
                setPage(1);
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                !categoryId
                  ? 'border-slate-900 bg-slate-900 text-amber-300 shadow-2xs'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50'
              }`}
            >
              {t('allCategories')}
            </button>
            {categories.map((c) => {
              const active = categoryId === c._id;
              const thumb = c.imageUrl || c.sampleProductImages?.[0];
              return (
                <button
                  key={c._id}
                  type="button"
                  onClick={() => {
                    setCategoryId(active ? '' : c._id);
                    setSubcategoryId('');
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-2 rounded-full border pl-1.5 pr-3.5 py-1 text-xs font-semibold transition-all ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-amber-300 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50'
                  }`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50">
                    {thumb ? (
                      <img src={thumb} alt={c.nameTa} className="h-full w-full object-cover" />
                    ) : (
                      <Package className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </span>
                  <span>{localizedName(c.nameTa, c.nameEn)}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <select
            value={subcategoryId}
            onChange={(e) => {
              setSubcategoryId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-[#f8f9fc] px-3 py-2 text-sm font-medium text-slate-700 focus:border-indigo-400 focus:outline-none"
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
            className="rounded-xl border border-slate-200 bg-[#f8f9fc] px-3 py-2 text-sm font-medium text-slate-700 focus:border-indigo-400 focus:outline-none"
          >
            <option value="">{t('allBrands')}</option>
            {brands.map((b) => (
              <option key={b._id} value={b._id}>
                {localizedName(b.nameTa, b.nameEn)}
              </option>
            ))}
          </select>

          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{lang === 'ta' ? 'வடிகட்டிகளை மீட்டமை' : 'Reset Filters'}</span>
            </button>
          ) : (
            <div className="hidden sm:flex items-center justify-end text-xs text-slate-400 px-2">
              {lang === 'ta'
                ? 'விவரம் பார்க்க பொருளைத் தட்டவும்'
                : 'Tap any item for full price view'}
            </div>
          )}
        </div>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-sm">
          {t('loading')}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 shadow-sm">
          {t('noResults')}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
          {products.map((p) => {
            const cat = typeof p.categoryId === 'object' ? p.categoryId : null;
            const brand = p.brandId && typeof p.brandId === 'object' ? p.brandId : null;
            const baseUnit =
              p.baseUnitId && typeof p.baseUnitId === 'object' ? p.baseUnitId : null;

            const allVariations =
              p.hasVariations && p.variations.length > 0 ? p.variations : [];
            const visibleVariations = allVariations.slice(0, 2);
            const hiddenCount = Math.max(0, allVariations.length - visibleVariations.length);
            const totalVariantsCount = allVariations.length > 0 ? allVariations.length : 1;

            return (
              <div
                key={p._id}
                onClick={() => setQuickProduct(p)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setQuickProduct(p);
                  }
                }}
                className="group flex h-full cursor-pointer flex-col rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-sm transition-all hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                {/* Uniform Image Frame */}
                <div className="relative h-44 w-full shrink-0 bg-gradient-to-b from-slate-50 to-[#f4f6fb] flex items-center justify-center overflow-hidden border-b border-slate-100">
                  {p.primaryImageUrl ? (
                    <img
                      src={p.primaryImageUrl}
                      alt={p.nameTa}
                      className="h-full w-full object-contain p-3 transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <Package className="h-12 w-12 text-slate-300" />
                  )}
                  {cat && (
                    <span className="absolute left-3 top-3 max-w-[60%] truncate rounded-full border border-slate-200/80 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-2xs">
                      {localizedName(cat.nameTa, cat.nameEn)}
                    </span>
                  )}
                  <span className="absolute right-3 top-3 rounded-md bg-slate-900/85 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                    {p.sku}
                  </span>
                </div>

                {/* Consistent Title + Brand Header */}
                <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-100">
                  <h2 className="text-base font-semibold text-slate-800 truncate group-hover:text-indigo-800">
                    {p.nameTa}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 truncate min-h-[16px]">
                    {p.nameEn || '\u00A0'}
                  </p>
                  <div className="mt-1.5 min-h-[22px] flex items-center">
                    {brand ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        <Tag className="h-2.5 w-2.5" />
                        {localizedName(brand.nameTa, brand.nameEn)}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">REK Shop</span>
                    )}
                  </div>
                </div>

                {/* Evenly Spaced Price Rows Directly Under Header (No Awkward Middle Gap) */}
                <div className="flex-1 px-4 py-3 space-y-2 text-xs">
                  {allVariations.length > 0 ? (
                    visibleVariations.map((v) => {
                      const u = typeof v.unitId === 'object' ? v.unitId : null;
                      const unitTxt = u?.symbol || (u ? localizedName(u.nameTa, u.nameEn) : '');
                      return (
                        <div
                          key={v._id || v.sku}
                          className="rounded-xl border border-slate-200/70 bg-[#f8f9fc] p-2.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-700 truncate">
                              {v.size} {unitTxt ? `· ${unitTxt}` : ''}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-slate-400">
                              {v.sku}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {showElec && (
                              <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/90 px-2.5 py-1.5">
                                <p className="text-[10px] font-semibold uppercase text-indigo-700">
                                  {lang === 'ta' ? 'எலக்ட்ரீசியன்' : 'Electrician'}
                                </p>
                                <p className="text-sm font-bold tabular-nums text-indigo-950">
                                  {formatPrice(v.electricianPrice)}
                                </p>
                              </div>
                            )}
                            {showCust && (
                              <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1.5">
                                <p className="text-[10px] font-semibold uppercase text-emerald-700">
                                  {lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer'}
                                </p>
                                <p className="text-sm font-bold tabular-nums text-emerald-950">
                                  {formatPrice(v.customerPrice)}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-xl border border-slate-200/70 bg-[#f8f9fc] p-2.5 space-y-1.5">
                      <div className="font-semibold text-slate-700">
                        {p.baseSize || '-'}{' '}
                        {baseUnit
                          ? `· ${baseUnit.symbol || localizedName(baseUnit.nameTa, baseUnit.nameEn)}`
                          : ''}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {showElec && (
                          <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/90 px-2.5 py-1.5">
                            <p className="text-[10px] font-semibold uppercase text-indigo-700">
                              {lang === 'ta' ? 'எலக்ட்ரீசியன்' : 'Electrician'}
                            </p>
                            <p className="text-sm font-bold tabular-nums text-indigo-950">
                              {formatPrice(p.baseElectricianPrice)}
                            </p>
                          </div>
                        )}
                        {showCust && (
                          <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/90 px-2.5 py-1.5">
                            <p className="text-[10px] font-semibold uppercase text-emerald-700">
                              {lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer'}
                            </p>
                            <p className="text-sm font-bold tabular-nums text-emerald-950">
                              {formatPrice(p.baseCustomerPrice)}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {totalVariantsCount === 1 && (p.descriptionTa || p.descriptionEn) && (
                    <p className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] leading-relaxed text-slate-500 line-clamp-2">
                      {lang === 'ta'
                        ? p.descriptionTa || p.descriptionEn
                        : p.descriptionEn || p.descriptionTa}
                    </p>
                  )}
                </div>

                {/* Uniform Card Bottom Action Strip */}
                <div
                  className={`mt-auto flex items-center justify-between border-t px-4 py-2.5 text-[11px] font-semibold ${
                    hiddenCount > 0
                      ? 'border-indigo-100 bg-indigo-50/70 text-indigo-800'
                      : 'border-slate-100 bg-slate-50/80 text-slate-500'
                  }`}
                >
                  <span>
                    {hiddenCount > 0
                      ? lang === 'ta'
                        ? `+${hiddenCount} அளவுகள் மேலும் (மொத்தம் ${totalVariantsCount})`
                        : `+${hiddenCount} more size${hiddenCount > 1 ? 's' : ''} (${totalVariantsCount} total)`
                      : lang === 'ta'
                      ? `${totalVariantsCount} அளவு`
                      : `${totalVariantsCount} size${totalVariantsCount > 1 ? 's' : ''}`}
                  </span>
                  <span className="text-indigo-700 group-hover:underline">
                    {lang === 'ta' ? 'முழு விவரம் →' : 'View details →'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-900 text-amber-100">
              <tr>
                <th className="px-4 py-3.5 text-left font-semibold">Product</th>
                <th className="px-4 py-3.5 text-left font-semibold">{t('category')}</th>
                <th className="px-4 py-3.5 text-left font-semibold">
                  {t('size')} / {t('unit')}
                </th>
                {showElec && (
                  <th className="px-4 py-3.5 text-right font-semibold">{t('electricianPrice')}</th>
                )}
                {showCust && (
                  <th className="px-4 py-3.5 text-right font-semibold">{t('customerPrice')}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.flatMap((p) => {
                const cat = typeof p.categoryId === 'object' ? p.categoryId : null;
                const brand = p.brandId && typeof p.brandId === 'object' ? p.brandId : null;
                const baseUnit =
                  p.baseUnitId && typeof p.baseUnitId === 'object' ? p.baseUnitId : null;

                const rowVariants =
                  p.hasVariations && p.variations.length > 0
                    ? p.variations.map((v) => {
                        const u = typeof v.unitId === 'object' ? v.unitId : null;
                        return {
                          key: `${p._id}-${v._id || v.sku}`,
                          sku: v.sku,
                          size: v.size || '-',
                          unitLabel: u?.symbol || (u ? localizedName(u.nameTa, u.nameEn) : ''),
                          electricianPrice: v.electricianPrice,
                          customerPrice: v.customerPrice,
                        };
                      })
                    : [
                        {
                          key: `${p._id}-base`,
                          sku: p.sku,
                          size: p.baseSize || '-',
                          unitLabel:
                            baseUnit?.symbol ||
                            (baseUnit ? localizedName(baseUnit.nameTa, baseUnit.nameEn) : ''),
                          electricianPrice: p.baseElectricianPrice,
                          customerPrice: p.baseCustomerPrice,
                        },
                      ];

                return rowVariants.map((rv) => (
                  <tr
                    key={rv.key}
                    onClick={() => setQuickProduct(p)}
                    className="cursor-pointer hover:bg-indigo-50/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center">
                          {p.primaryImageUrl ? (
                            <img
                              src={p.primaryImageUrl}
                              alt={p.nameTa}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package className="h-5 w-5 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800">{p.nameTa}</p>
                          {p.nameEn && <p className="text-xs text-slate-500">{p.nameEn}</p>}
                          <p className="font-mono text-[11px] text-slate-400">
                            {rv.sku}
                            {brand ? ` · ${localizedName(brand.nameTa, brand.nameEn)}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600">
                      {cat ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                          {localizedName(cat.nameTa, cat.nameEn)}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {rv.size} {rv.unitLabel ? `(${rv.unitLabel})` : ''}
                    </td>
                    {showElec && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className="inline-block rounded-lg bg-indigo-50 border border-indigo-200/70 px-2.5 py-1 text-sm font-bold tabular-nums text-indigo-900">
                          {formatPrice(rv.electricianPrice)}
                        </span>
                      </td>
                    )}
                    {showCust && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <span className="inline-block rounded-lg bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 text-sm font-bold tabular-nums text-emerald-900">
                          {formatPrice(rv.customerPrice)}
                        </span>
                      </td>
                    )}
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Prev
          </button>
          <span className="rounded-xl bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 border border-slate-200">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* Quick Counter Detail Modal */}
      {quickProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-2xs"
          onClick={() => setQuickProduct(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-slate-900 px-5 py-4 text-white">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  {quickProduct.sku}
                </p>
                <h3 className="truncate text-base font-semibold text-white">
                  {quickProduct.nameTa}
                </h3>
                {quickProduct.nameEn && (
                  <p className="truncate text-xs text-slate-300">{quickProduct.nameEn}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setQuickProduct(null)}
                className="rounded-xl p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {quickProduct.primaryImageUrl && (
                <div className="h-52 w-full rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                  <img
                    src={quickProduct.primaryImageUrl}
                    alt={quickProduct.nameTa}
                    className="h-full w-full object-contain p-3"
                  />
                </div>
              )}

              {(quickProduct.descriptionTa || quickProduct.descriptionEn) && (
                <p className="text-xs text-slate-600 leading-relaxed">
                  {lang === 'ta'
                    ? quickProduct.descriptionTa || quickProduct.descriptionEn
                    : quickProduct.descriptionEn || quickProduct.descriptionTa}
                </p>
              )}

              <div className="space-y-2.5">
                {quickProduct.hasVariations && quickProduct.variations.length > 0 ? (
                  quickProduct.variations.map((v) => {
                    const u = typeof v.unitId === 'object' ? v.unitId : null;
                    const unitTxt = u?.symbol || (u ? localizedName(u.nameTa, u.nameEn) : '');
                    return (
                      <div
                        key={v._id || v.sku}
                        className="rounded-2xl border border-slate-200 bg-[#f8f9fc] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                          <span>
                            {v.size} {unitTxt ? `· ${unitTxt}` : ''}
                          </span>
                          <span className="font-mono text-slate-400">{v.sku}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          {showElec && (
                            <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2">
                              <p className="text-[10px] font-semibold uppercase text-indigo-700">
                                {t('electricianPrice')}
                              </p>
                              <p className="text-lg font-bold tabular-nums text-indigo-950">
                                {formatPrice(v.electricianPrice)}
                              </p>
                            </div>
                          )}
                          {showCust && (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                              <p className="text-[10px] font-semibold uppercase text-emerald-700">
                                {t('customerPrice')}
                              </p>
                              <p className="text-lg font-bold tabular-nums text-emerald-950">
                                {formatPrice(v.customerPrice)}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {showElec && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase text-indigo-700">
                          {t('electricianPrice')}
                        </p>
                        <p className="text-lg font-bold tabular-nums text-indigo-950">
                          {formatPrice(quickProduct.baseElectricianPrice)}
                        </p>
                      </div>
                    )}
                    {showCust && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase text-emerald-700">
                          {t('customerPrice')}
                        </p>
                        <p className="text-lg font-bold tabular-nums text-emerald-950">
                          {formatPrice(quickProduct.baseCustomerPrice)}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}