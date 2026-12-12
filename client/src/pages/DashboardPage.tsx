import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  FolderTree,
  Keyboard,
  Layers,
  Package,
  PlusCircle,
  Search,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTamilKeyboard } from '../context/TamilKeyboardContext';
import { DashboardData } from '../types';

interface Suggestion {
  productId: string;
  nameTa: string;
  nameEn: string;
  sku: string;
  primaryImageUrl: string;
}

export function DashboardPage() {
  const { hasPermission, shopSettings } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const { openKeyboard } = useTamilKeyboard();
  const navigate = useNavigate();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean } & DashboardData>('/audit/dashboard');
        if (active) setData(res.data);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.get<{ success: boolean; items: Suggestion[] }>(
          '/products/suggestions',
          { params: { q: trimmed } }
        );
        setSuggestions(res.data.items);
      } catch {
        setSuggestions([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/catalogue?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const currency = shopSettings?.currencySymbol || '₹';

  return (
    <div className="space-y-6">
      {/* Prominent Multilingual Search Bar */}
      <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-700 to-indigo-800 p-5 sm:p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold">{t('dashboard')}</h1>
            <p className="text-xs sm:text-sm text-blue-100">
              {lang === 'ta'
                ? 'தமிழ், Tanglish, English, SKU அல்லது அளவு மூலம் பொருட்களைத் தேடுங்கள்'
                : 'Search products by Tamil, Tanglish, English, SKU, or size'}
            </p>
          </div>
          {hasPermission(PERMISSIONS.PRODUCT_CREATE) && (
            <Link
              to="/products/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-blue-800 hover:bg-blue-50"
            >
              <PlusCircle className="h-4 w-4" />
              <span>{t('addProduct')}</span>
            </Link>
          )}
        </div>

        <form onSubmit={handleSearchSubmit} className="relative">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-5 w-5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchPlaceholder')}
                className="w-full rounded-xl border-0 bg-white py-2.5 pl-11 pr-11 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
              <button
                type="button"
                onClick={(e) => {
                  const input = e.currentTarget.parentElement?.querySelector('input');
                  openKeyboard(input);
                }}
                title={t('tamilKeyboard')}
                className="absolute right-2.5 top-2 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
              >
                <Keyboard className="h-4 w-4" />
              </button>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-900 hover:bg-amber-300"
            >
              {lang === 'ta' ? 'தேடு' : 'Search'}
            </button>
          </div>

          {suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-20 mt-1.5 rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl divide-y divide-slate-100">
              {suggestions.map((s) => (
                <Link
                  key={s.productId}
                  to={`/products/${s.productId}`}
                  className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50"
                >
                  <div>
                    <p className="text-sm font-semibold">{s.nameTa}</p>
                    {s.nameEn && <p className="text-xs text-slate-500">{s.nameEn}</p>}
                  </div>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-mono text-slate-700">
                    {s.sku}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {t('loading')}
        </div>
      ) : data ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
            <StatCard
              icon={Package}
              label={t('totalProducts')}
              value={data.stats.totalProducts}
              tone="blue"
            />
            <StatCard
              icon={FolderTree}
              label={t('totalCategories')}
              value={data.stats.totalCategories}
              tone="indigo"
            />
            <StatCard
              icon={Layers}
              label={t('totalSubcategories')}
              value={data.stats.totalSubcategories}
              tone="slate"
            />
            <StatCard
              icon={TrendingUp}
              label={t('totalVariations')}
              value={data.stats.totalVariations}
              tone="cyan"
            />
            <StatCard
              icon={Tag}
              label={t('totalBrands')}
              value={data.stats.totalBrands}
              tone="emerald"
            />
            <StatCard
              icon={AlertTriangle}
              label={t('lowStock')}
              value={data.stats.lowStockCount}
              tone="amber"
            />
            <StatCard
              icon={AlertTriangle}
              label={t('outOfStock')}
              value={data.stats.outOfStockCount}
              tone="rose"
            />
          </div>

          {/* Quick Lists */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="mb-3 text-sm font-bold text-slate-900">
                {lang === 'ta' ? 'சமீபத்தில் சேர்க்கப்பட்ட பொருட்கள்' : 'Recently Added Products'}
              </h2>
              {data.recentlyAddedProducts.length === 0 ? (
                <p className="text-xs text-slate-500">{t('noResults')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentlyAddedProducts.map((p) => (
                    <li key={p._id} className="py-2">
                      <Link to={`/products/${p._id}`} className="block hover:text-blue-700">
                        <p className="text-sm font-semibold">{localizedName(p.nameTa, p.nameEn)}</p>
                        <p className="text-xs text-slate-500">SKU: {p.sku}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="mb-3 text-sm font-bold text-slate-900">
                {lang === 'ta' ? 'சமீபத்தில் புதுப்பிக்கப்பட்டவை' : 'Recently Updated Products'}
              </h2>
              {data.recentlyUpdatedProducts.length === 0 ? (
                <p className="text-xs text-slate-500">{t('noResults')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentlyUpdatedProducts.map((p) => (
                    <li key={p._id} className="py-2">
                      <Link to={`/products/${p._id}`} className="block hover:text-blue-700">
                        <p className="text-sm font-semibold">{localizedName(p.nameTa, p.nameEn)}</p>
                        <p className="text-xs text-slate-500">SKU: {p.sku}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="mb-3 text-sm font-bold text-slate-900">
                {lang === 'ta' ? 'சமீபத்திய விலை மாற்றங்கள்' : 'Recent Price Changes'}
              </h2>
              {data.recentPriceChanges.length === 0 ? (
                <p className="text-xs text-slate-500">{t('noResults')}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentPriceChanges.map((ph) => (
                    <li key={ph._id} className="py-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">
                          {ph.productId
                            ? localizedName(ph.productId.nameTa, ph.productId.nameEn)
                            : ph.sku}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
                          {ph.sku}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-2 text-slate-600">
                        {ph.newElectricianPrice !== undefined && ph.newElectricianPrice !== null && (
                          <span>
                            {t('electricianPrice')}: {currency}
                            {ph.newElectricianPrice}
                          </span>
                        )}
                        {ph.newCustomerPrice !== undefined && ph.newCustomerPrice !== null && (
                          <span>
                            {t('customerPrice')}: {currency}
                            {ph.newCustomerPrice}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  tone: 'blue' | 'indigo' | 'slate' | 'cyan' | 'emerald' | 'amber' | 'rose';
}) {
  const colors: Record<typeof tone, string> = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    slate: 'bg-slate-50 text-slate-700 border-slate-200',
    cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <div className={`mb-2 inline-flex rounded-lg border p-2 ${colors[tone]}`}>
        <Icon className="h-4 w-4" />
      </div>
      <p className="text-xl font-bold text-slate-900">{value}</p>
      <p className="text-xs font-medium text-slate-600">{label}</p>
    </div>
  );
}
