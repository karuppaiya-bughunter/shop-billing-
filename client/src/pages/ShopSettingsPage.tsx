import React, { useEffect, useState } from 'react';
import { Edit3, Globe, ImagePlus, Mail, MapPin, Phone, Settings, Store, X } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ToastBanner } from '../components/common/ToastBanner';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { ShopSettings } from '../types';

const EMPTY_SETTINGS: ShopSettings = {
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
};

export function ShopSettingsPage() {
  const { setShopSettings } = useAuth();
  const { lang, t } = useLanguage();
  const [savedSettings, setSavedSettings] = useState<ShopSettings>(EMPTY_SETTINGS);
  const [form, setForm] = useState<ShopSettings>(EMPTY_SETTINGS);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean; settings: ShopSettings }>('/settings');
        setSavedSettings(res.data.settings);
        setForm(res.data.settings);
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleOpenEdit = () => {
    setForm(savedSettings);
    setError('');
    setSuccess('');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setForm(savedSettings);
    setError('');
    setIsEditing(false);
  };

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
      setSavedSettings(res.data.settings);
      setForm(res.data.settings);
      setShopSettings(res.data.settings);
      setIsEditing(false);
      setSuccess(lang === 'ta' ? 'கடை அமைப்புகள் சேமிக்கப்பட்டன' : 'Shop settings saved');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    setError('');
    setSuccess('');
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await apiClient.post<{ success: boolean; settings: ShopSettings }>(
        '/settings/logo',
        fd,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setSavedSettings(res.data.settings);
      setForm((prev) => ({ ...prev, logoUrl: res.data.settings.logoUrl }));
      setShopSettings(res.data.settings);
      setSuccess(lang === 'ta' ? 'கடை லோகோ புதுப்பிக்கப்பட்டது' : 'Shop logo updated');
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

  const notSet = lang === 'ta' ? 'சேர்க்கப்படவில்லை' : 'Not set';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-2.5">
        <Settings className="h-6 w-6 text-teal-700" />
        <div>
          <h1 className="text-xl font-semibold text-slate-700">{t('shopSettings')}</h1>
          <p className="text-xs text-slate-500">
            {lang === 'ta'
              ? 'சேமிக்கப்பட்ட கடை விவரங்களைப் பார்க்கவும் மற்றும் கீழே திருத்தவும்'
              : 'View your saved shop details and edit settings below'}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      <ToastBanner message={success} onClose={() => setSuccess('')} />

      {/* 1. Saved Shop Settings View Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            {savedSettings.logoUrl ? (
              <img
                src={savedSettings.logoUrl}
                alt="Shop Logo"
                className="h-14 w-14 rounded-xl border border-slate-200 object-contain"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <Store className="h-6 w-6" />
              </div>
            )}
            <div>
              <h2 className="text-sm font-semibold text-slate-700">
                {lang === 'ta' ? 'சேமிக்கப்பட்ட கடை அமைப்புகள்' : 'Saved Shop Settings'}
              </h2>
              <p className="text-xs text-slate-500">
                {savedSettings.shopNameTa || savedSettings.shopNameEn || 'REK Shop'}
              </p>
            </div>
          </div>

          {!isEditing && (
            <button
              type="button"
              onClick={handleOpenEdit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{lang === 'ta' ? 'திருத்து' : 'Edit Settings'}</span>
            </button>
          )}
        </div>

        {/* Saved Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Store className="h-3.5 w-3.5 text-teal-700" />
              <span>{lang === 'ta' ? 'கடை பெயர் (தமிழ் / English)' : 'Shop Name'}</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-800 break-words">
              {savedSettings.shopNameTa || notSet}
            </p>
            <p className="text-xs text-slate-500 break-words">{savedSettings.shopNameEn || notSet}</p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-teal-700" />
              <span>{lang === 'ta' ? 'முகவரி (தமிழ் / English)' : 'Address'}</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-800 break-words">
              {savedSettings.addressTa || notSet}
            </p>
            <p className="text-xs text-slate-500 break-words">{savedSettings.addressEn || notSet}</p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Phone className="h-3.5 w-3.5 text-teal-700" />
              <span>{lang === 'ta' ? 'தொடர்பு எண்' : 'Contact Number'}</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-800 break-words">
              {savedSettings.contactNumber || notSet}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Mail className="h-3.5 w-3.5 text-teal-700" />
              <span>{t('email')}</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-800 break-all">
              {savedSettings.email || notSet}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Globe className="h-3.5 w-3.5 text-teal-700" />
              <span>{lang === 'ta' ? 'நாணயம் / மொழி / தீம்' : 'Currency / Language / Theme'}</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-800">
              {savedSettings.currencySymbol || '₹'} ·{' '}
              {savedSettings.defaultLanguage === 'ta' ? 'தமிழ் (Tamil)' : 'English'} ·{' '}
              {savedSettings.theme === 'slate' ? 'Slate Neutral' : 'Teal Soft Clean'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <Settings className="h-3.5 w-3.5 text-teal-700" />
              <span>{lang === 'ta' ? 'PDF தலைப்பு' : 'PDF Header'}</span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-800 break-words">
              {savedSettings.pdfHeaderTa || notSet}
            </p>
            <p className="text-xs text-slate-500 break-words">{savedSettings.pdfHeaderEn || notSet}</p>
          </div>
        </div>

        {/* 2. Inline Edit Section Directly Below Saved Shop Settings */}
        {isEditing && (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-teal-200 bg-teal-50/30 p-4 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-teal-100 pb-2.5">
              <h3 className="text-sm font-semibold text-teal-900">
                {lang === 'ta' ? 'கடை அமைப்புகளைத் திருத்தவும்' : 'Edit Shop Settings'}
              </h3>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t('cancel')}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 border-b border-teal-100/80 pb-4">
              {form.logoUrl ? (
                <img
                  src={form.logoUrl}
                  alt="Shop Logo"
                  className="h-16 w-16 rounded-lg object-contain border border-slate-200 bg-white"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-white border border-slate-200 text-xs text-slate-500">
                  No Logo
                </div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-50">
                <ImagePlus className="h-4 w-4 text-teal-700" />
                <span>{lang === 'ta' ? 'கடை லோகோ பதிவேற்று' : 'Upload Shop Logo'}</span>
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
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Shop Name (Tamil) · En→த
                </label>
                <input
                  type="text"
                  data-tamil-input="true"
                  value={form.shopNameTa}
                  onChange={(e) => setForm({ ...form, shopNameTa: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Shop Name (English)
                </label>
                <input
                  type="text"
                  value={form.shopNameEn}
                  onChange={(e) => setForm({ ...form, shopNameEn: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Address (Tamil) · En→த
                </label>
                <input
                  type="text"
                  data-tamil-input="true"
                  value={form.addressTa}
                  onChange={(e) => setForm({ ...form, addressTa: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Address (English)
                </label>
                <input
                  type="text"
                  value={form.addressEn}
                  onChange={(e) => setForm({ ...form, addressEn: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Contact Number
                </label>
                <input
                  type="text"
                  value={form.contactNumber}
                  onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Currency Symbol
                </label>
                <input
                  type="text"
                  value={form.currencySymbol}
                  onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Default Language
                </label>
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
                <label className="mb-1 block text-xs font-semibold text-slate-700">Theme</label>
                <select
                  value={form.theme}
                  onChange={(e) => setForm({ ...form, theme: e.target.value as 'light' | 'slate' })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="light">Teal Soft Clean</option>
                  <option value="slate">Slate Neutral</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  PDF Header (Tamil)
                </label>
                <input
                  type="text"
                  data-tamil-input="true"
                  value={form.pdfHeaderTa}
                  onChange={(e) => setForm({ ...form, pdfHeaderTa: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  PDF Header (English)
                </label>
                <input
                  type="text"
                  value={form.pdfHeaderEn}
                  onChange={(e) => setForm({ ...form, pdfHeaderEn: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-teal-600 px-6 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
              >
                {saving ? t('loading') : t('save')}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
