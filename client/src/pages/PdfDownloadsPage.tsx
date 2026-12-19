import React, { useEffect, useState } from 'react';
import { Download, FileText, FileUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Category } from '../types';

export function PdfDownloadsPage() {
  const { hasPermission } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [pdfLang, setPdfLang] = useState<'ta' | 'en'>(lang);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean; items: Category[] }>(
          '/master/categories',
          { params: { activeOnly: true } }
        );
        setCategories(res.data.items);
      } catch {
        // ignore
      }
    })();
  }, []);

  const downloadPdf = async (type: 'electrician' | 'customer') => {
    setDownloading(type);
    setError('');
    try {
      const res = await apiClient.get(`/exports/pdf/${type}`, {
        params: { lang: pdfLang, categoryId: categoryId || undefined },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${type}-price-list-${pdfLang}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="h-6 w-6 text-blue-700" />
          <h1 className="text-xl font-bold text-slate-900">{t('pdfDownloads')}</h1>
        </div>
        {(hasPermission(PERMISSIONS.EXCEL_IMPORT) ||
          hasPermission(PERMISSIONS.PRICE_EDIT_ELECTRICIAN) ||
          hasPermission(PERMISSIONS.PRICE_EDIT_CUSTOMER)) && (
          <Link
            to="/excel?tab=price-list"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileUp className="h-4 w-4 text-blue-700" />
            <span>{lang === 'ta' ? 'PDF / Excel பதிவேற்றி விலை மாற்றுக' : 'Upload PDF / Excel to Update Prices'}</span>
          </Link>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {t('category')}
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">{t('allCategories')}</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {localizedName(c.nameTa, c.nameEn)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              PDF Language (Noto Sans Tamil)
            </label>
            <select
              value={pdfLang}
              onChange={(e) => setPdfLang(e.target.value as 'ta' | 'en')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ta">தமிழ் (Tamil + English)</option>
              <option value="en">English (with Tamil names)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {hasPermission(PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN) && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
              <h2 className="font-bold text-blue-900">{t('electricianPriceList')}</h2>
              <p className="text-xs text-blue-700">
                Includes Electrician Price only. Customer Price is completely excluded.
              </p>
              <button
                type="button"
                disabled={downloading === 'electrician'}
                onClick={() => downloadPdf('electrician')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Download className="h-4 w-4" />
                <span>{downloading === 'electrician' ? t('loading') : t('downloadPdf')}</span>
              </button>
            </div>
          )}

          {hasPermission(PERMISSIONS.PDF_DOWNLOAD_CUSTOMER) && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <h2 className="font-bold text-emerald-900">{t('customerPriceList')}</h2>
              <p className="text-xs text-emerald-700">
                Includes Customer Price only. Electrician Price is completely excluded.
              </p>
              <button
                type="button"
                disabled={downloading === 'customer'}
                onClick={() => downloadPdf('customer')}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <Download className="h-4 w-4" />
                <span>{downloading === 'customer' ? t('loading') : t('downloadPdf')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
