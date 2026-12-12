import React, { useEffect, useState } from 'react';
import { ImagePlus, Settings } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ShopSettings } from '../types';

export function ShopSettingsPage() {
  const { setShopSettings } = useAuth();
  const { lang, t } = useLanguage();
  const [form, setForm] = useState<ShopSettings>({
    shopNameTa: '',
    shopNameEn: '',
    logoUrl: '',
    addressTa: '',
    addressEn: '',
    contactNumber: '',
    email: '',
    currencySymbol: '₹',
    defaultLanguage: 'ta',
    theme: 'light',
    lowStockThreshold: 5,
    allowNegativeStock: false,
    pdfHeaderTa: '',
    pdfHeaderEn: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean; settings: ShopSettings }>('/settings');
        setForm(res.data.settings);
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiClient.patch<{ success: boolean; settings: ShopSettings }>(
        '/settings',
        form
      );
      setForm(res.data.settings);
      setShopSettings(res.data.settings);
      setSuccess(lang === 'ta' ? 'அமைப்புகள் சேமிக்கப்பட்டன' : 'Shop settings saved');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    setError('');
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await apiClient.post<{ success: boolean; settings: ShopSettings }>(
        '/settings/logo',
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setForm(res.data.settings);
      setShopSettings(res.data.settings);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        {t('loading')}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-2">
        <Settings className="h-6 w-6 text-blue-700" />
        <h1 className="text-xl font-bold text-slate-900">{t('shopSettings')}</h1>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-4">
          {form.logoUrl ? (
            <img
              src={form.logoUrl}
              alt="Shop Logo"
              className="h-16 w-16 rounded-lg object-contain border border-slate-200"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">
              No Logo
            </div>
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50">
            <ImagePlus className="h-4 w-4 text-blue-700" />
            <span>Upload Shop Logo</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleLogoUpload(f);
              }}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Shop Name (Tamil)</label>
            <input
              type="text"
              value={form.shopNameTa}
              onChange={(e) => setForm({ ...form, shopNameTa: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Shop Name (English)</label>
            <input
              type="text"
              value={form.shopNameEn}
              onChange={(e) => setForm({ ...form, shopNameEn: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Address (Tamil)</label>
            <input
              type="text"
              value={form.addressTa}
              onChange={(e) => setForm({ ...form, addressTa: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Address (English)</label>
            <input
              type="text"
              value={form.addressEn}
              onChange={(e) => setForm({ ...form, addressEn: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Contact Number</label>
            <input
              type="text"
              value={form.contactNumber}
              onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Currency Symbol</label>
            <input
              type="text"
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Low Stock Threshold</label>
            <input
              type="number"
              min={0}
              value={form.lowStockThreshold}
              onChange={(e) =>
                setForm({ ...form, lowStockThreshold: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Default Language</label>
            <select
              value={form.defaultLanguage}
              onChange={(e) =>
                setForm({ ...form, defaultLanguage: e.target.value as 'ta' | 'en' })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ta">தமிழ் (Tamil)</option>
              <option value="en">English</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Theme</label>
            <select
              value={form.theme}
              onChange={(e) => setForm({ ...form, theme: e.target.value as 'light' | 'slate' })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="light">Light Clean</option>
              <option value="slate">Slate Neutral</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">PDF Header (Tamil)</label>
            <input
              type="text"
              value={form.pdfHeaderTa}
              onChange={(e) => setForm({ ...form, pdfHeaderTa: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">PDF Header (English)</label>
            <input
              type="text"
              value={form.pdfHeaderEn}
              onChange={(e) => setForm({ ...form, pdfHeaderEn: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.allowNegativeStock}
            onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          <span>Allow negative stock adjustments</span>
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-blue-700 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
          >
            {saving ? t('loading') : t('save')}
          </button>
        </div>
      </form>
    </div>
  );
}
