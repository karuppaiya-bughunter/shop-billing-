import React, { useEffect, useState } from 'react';
import {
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
import { VoiceInputButton } from '../components/common/VoiceInputButton';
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
  const { hasPermission } = useAuth();
  const { lang, t } = useLanguage();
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

  return (
    <div className="space-y-6">
      {/* Prominent Multilingual Search Bar */}
      <div className="rounded-2xl border border-teal-200/70 bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-600 p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h1 className="text-lg sm:text-xl font-semibold text-white">{t('dashboard')}</h1>
            <p className="text-xs sm:text-sm text-teal-50 font-medium">
              {lang === 'ta'
                ? 'தமிழ், Tanglish, English, SKU அல்லது அளவு மூலம் பொருட்களைத் தேடுங்கள்'
                : 'Search products by Tamil, Tanglish, English, SKU, or size'}
            </p>
          </div>
          {hasPermission(PERMISSIONS.PRODUCT_CREATE) && (
            <Link
              to="/products/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3.5 py-2 text-xs sm:text-sm font-semibold text-teal-800 shadow-xs hover:bg-white"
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
                className="w-full rounded-xl border-0 bg-white py-2.5 pl-11 pr-28 text-sm font-medium text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
              <div className="absolute right-2 top-1.5 flex items-center gap-1">
                <VoiceInputButton
                  defaultVoiceLang={lang === 'ta' ? 'ta-IN' : 'en-IN'}
                  onResult={(spoken) => setSearchQuery(spoken)}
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
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                >
                  <Keyboard className="h-4 w-4" />
                </button>
              </div>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-amber-300 px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-xs hover:bg-amber-200"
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
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <StatCard
            icon={Package}
            label={t('totalProducts')}
            value={data.stats.totalProducts}
            tone="teal"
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
        </div>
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
  tone: 'teal' | 'indigo' | 'slate' | 'cyan' | 'emerald';
}) {
  const colors: Record<typeof tone, string> = {
    teal: 'bg-teal-50/90 text-teal-800 border-teal-200',
    indigo: 'bg-indigo-50/90 text-indigo-800 border-indigo-200',
    slate: 'bg-white text-slate-700 border-slate-200',
    cyan: 'bg-cyan-50/90 text-cyan-800 border-cyan-200',
    emerald: 'bg-emerald-50/90 text-emerald-800 border-emerald-200',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <div className={`mb-2 inline-flex rounded-lg border p-2 ${colors[tone]}`}>
        <Icon className="h-4 w-4" />
      </div>
      <p className="text-xl font-semibold text-slate-700">{value}</p>
      <p className="text-xs font-medium text-slate-600">{label}</p>
    </div>
  );
}
