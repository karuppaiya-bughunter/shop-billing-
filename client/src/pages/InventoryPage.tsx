import React, { useCallback, useEffect, useState } from 'react';
import { Boxes, History, Search } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { InventoryItem, InventoryTransactionItem } from '../types';

export function InventoryPage() {
  const { hasPermission } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransactionItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [q, setQ] = useState('');
  const [threshold, setThreshold] = useState(5);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [adjustModal, setAdjustModal] = useState<{
    item: InventoryItem;
    changeType: 'add' | 'reduce' | 'adjustment';
    quantity: string;
    remarks: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'stock') {
        const res = await apiClient.get<{
          success: boolean;
          lowStockThreshold: number;
          items: InventoryItem[];
        }>('/audit/inventory', {
          params: { status: statusFilter, q: q.trim() || undefined },
        });
        setItems(res.data.items);
        setThreshold(res.data.lowStockThreshold);
      } else {
        const res = await apiClient.get<{
          success: boolean;
          items: InventoryTransactionItem[];
        }>('/audit/inventory/transactions', {
          params: { sku: q.trim() || undefined },
        });
        setTransactions(res.data.items);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter, q]);

  useEffect(() => {
    const timer = setTimeout(() => void loadData(), 200);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    setError('');
    try {
      await apiClient.post(`/products/${adjustModal.item.productId}/stock`, {
        variationId: adjustModal.item.variationId,
        changeType: adjustModal.changeType,
        quantity: Number(adjustModal.quantity),
        remarks: adjustModal.remarks,
        idempotencyKey: `${adjustModal.item.productId}-${adjustModal.item.variationId || 'base'}-${Date.now()}`,
      });
      setAdjustModal(null);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const canAdjust = hasPermission(PERMISSIONS.STOCK_ADJUST);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Boxes className="h-6 w-6 text-blue-700" />
          <div>
            <h1 className="text-xl font-bold text-slate-900">{t('inventory')}</h1>
            <p className="text-xs text-slate-500">
              {lang === 'ta'
                ? `குறைந்த இருப்பு எச்சரிக்கை அளவு: ${threshold}`
                : `Configured low-stock threshold: ${threshold}`}
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'stock' ? 'bg-blue-700 text-white' : 'text-slate-700'
            }`}
          >
            {t('stock')}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'history' ? 'bg-blue-700 text-white' : 'text-slate-700'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="SKU / Product..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-20 py-2 text-sm"
          />
          <div className="absolute right-2 top-1.5">
            <VoiceInputButton
              defaultVoiceLang={lang === 'ta' ? 'ta-IN' : 'en-IN'}
              onResult={(spoken) => setQ(spoken)}
              replaceOnResult
              size="sm"
            />
          </div>
        </div>
        {tab === 'stock' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="in_stock">{t('inStock')}</option>
            <option value="low_stock">{t('lowStock')}</option>
            <option value="out_of_stock">{t('outOfStock')}</option>
          </select>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}

      {tab === 'stock' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('sku')}</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">Product</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('size')}</th>
                <th className="px-4 py-3 text-center font-semibold text-slate-700">{t('stock')}</th>
                <th className="px-4 py-3 text-center font-semibold text-slate-700">Status</th>
                {canAdjust && (
                  <th className="px-4 py-3 text-right font-semibold text-slate-700">{t('actions')}</th>
                )}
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
                items.map((item) => (
                  <tr key={`${item.productId}-${item.variationId || 'base'}`} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {localizedName(item.nameTa, item.nameEn)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {localizedName(item.categoryNameTa, item.categoryNameEn)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.size} {item.unitLabel}
                    </td>
                    <td className="px-4 py-3 text-center font-bold">{item.stock}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.stockState === 'out_of_stock'
                            ? 'bg-rose-100 text-rose-800'
                            : item.stockState === 'low_stock'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {item.stockState === 'out_of_stock'
                          ? t('outOfStock')
                          : item.stockState === 'low_stock'
                          ? t('lowStock')
                          : t('inStock')}
                      </span>
                    </td>
                    {canAdjust && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setAdjustModal({
                              item,
                              changeType: 'add',
                              quantity: '1',
                              remarks: '',
                            })
                          }
                          className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                        >
                          Adjust
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">Date</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('sku')}</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">Type</th>
                <th className="px-4 py-3 text-center font-semibold text-slate-700">Change</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">User</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {new Date(tx.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{tx.sku}</td>
                  <td className="px-4 py-3 text-xs capitalize">{tx.changeType}</td>
                  <td className="px-4 py-3 text-center text-xs font-semibold">
                    {tx.previousStock} → {tx.newStock} ({tx.quantityChange >= 0 ? `+${tx.quantityChange}` : tx.quantityChange})
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{tx.performedBy?.name || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{tx.remarks || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleAdjust}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold">
              {adjustModal.item.sku} — Current Stock: {adjustModal.item.stock}
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium">Action</label>
              <select
                value={adjustModal.changeType}
                onChange={(e) =>
                  setAdjustModal({
                    ...adjustModal,
                    changeType: e.target.value as 'add' | 'reduce' | 'adjustment',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="add">Add (+)</option>
                <option value="reduce">Reduce (-)</option>
                <option value="adjustment">Set Exact (=)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Quantity</label>
              <input
                type="number"
                min={0}
                value={adjustModal.quantity}
                onChange={(e) => setAdjustModal({ ...adjustModal, quantity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Remarks</label>
              <input
                type="text"
                value={adjustModal.remarks}
                onChange={(e) => setAdjustModal({ ...adjustModal, remarks: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
              >
                {t('save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
