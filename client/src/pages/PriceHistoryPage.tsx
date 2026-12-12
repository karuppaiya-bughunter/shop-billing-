import React, { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { PriceHistoryItem } from '../types';

export function PriceHistoryPage() {
  const { shopSettings } = useAuth();
  const { t, localizedName } = useLanguage();
  const [items, setItems] = useState<PriceHistoryItem[]>([]);
  const [sku, setSku] = useState('');
  const [priceTypeChanged, setPriceTypeChanged] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get<{ success: boolean; items: PriceHistoryItem[] }>(
        '/audit/price-history',
        {
          params: {
            sku: sku.trim() || undefined,
            priceTypeChanged: priceTypeChanged || undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
          },
        }
      );
      setItems(res.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [sku, priceTypeChanged, fromDate, toDate]);

  useEffect(() => {
    const timer = setTimeout(() => void loadHistory(), 200);
    return () => clearTimeout(timer);
  }, [loadHistory]);

  const currency = shopSettings?.currencySymbol || '₹';

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <History className="h-6 w-6 text-blue-700" />
        <h1 className="text-xl font-bold text-slate-900">{t('priceHistory')}</h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <input
          type="search"
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          placeholder="Filter by SKU..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={priceTypeChanged}
          onChange={(e) => setPriceTypeChanged(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Price Types</option>
          <option value="electrician">{t('electricianPrice')}</option>
          <option value="customer">{t('customerPrice')}</option>
          <option value="both">Both</option>
          <option value="initial">Initial</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Date</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Product / SKU</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Type</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">
                {t('electricianPrice')}
              </th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">
                {t('customerPrice')}
              </th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Changed By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  {t('loading')}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  {t('noResults')}
                </td>
              </tr>
            ) : (
              items.map((ph) => (
                <tr key={ph._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {new Date(ph.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">
                      {ph.productId
                        ? localizedName(ph.productId.nameTa, ph.productId.nameEn)
                        : 'Product'}
                    </p>
                    <p className="font-mono text-xs text-slate-500">{ph.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize">{ph.priceTypeChanged}</td>
                  <td className="px-4 py-3 text-xs">
                    {ph.newElectricianPrice !== undefined
                      ? `${ph.previousElectricianPrice ? currency + ph.previousElectricianPrice : 'N/A'} → ${
                          ph.newElectricianPrice ? currency + ph.newElectricianPrice : 'N/A'
                        }`
                      : '-'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {ph.newCustomerPrice !== undefined
                      ? `${ph.previousCustomerPrice ? currency + ph.previousCustomerPrice : 'N/A'} → ${
                          ph.newCustomerPrice ? currency + ph.newCustomerPrice : 'N/A'
                        }`
                      : '-'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {ph.changedBy?.name || '-'} ({ph.source})
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
