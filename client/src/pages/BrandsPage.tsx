import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Search, Tag, Trash2 } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ToastBanner } from '../components/common/ToastBanner';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { useLanguage } from '../context/LanguageContext';
import { Brand } from '../types';

export function BrandsPage() {
  const { lang, t } = useLanguage();
  const [items, setItems] = useState<Brand[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const loadBrands = useCallback(async () => {
    try {
      const res = await apiClient.get<{ success: boolean; items: Brand[] }>('/master/brands', {
        params: q.trim() ? { q: q.trim() } : {},
      });
      setItems(res.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    const timer = setTimeout(() => void loadBrands(), 200);
    return () => clearTimeout(timer);
  }, [loadBrands]);

  const resetForm = () => {
    setEditingId(null);
    setNameTa('');
    setNameEn('');
    setDescription('');
    setIsActive(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!nameTa.trim()) {
      setError('Brand name is required');
      return;
    }
    try {
      if (editingId) {
        await apiClient.patch(`/master/brands/${editingId}`, {
          nameTa,
          nameEn,
          description,
          isActive,
        });
        setSuccess(lang === 'ta' ? 'பிராண்ட் புதுப்பிக்கப்பட்டது' : 'Brand updated');
      } else {
        await apiClient.post('/master/brands', { nameTa, nameEn, description, isActive });
        setSuccess(lang === 'ta' ? 'பிராண்ட் சேர்க்கப்பட்டது' : 'Brand added');
      }
      resetForm();
      await loadBrands();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    setSuccess('');
    try {
      await apiClient.delete(`/master/brands/${id}`);
      setSuccess(lang === 'ta' ? 'பிராண்ட் நீக்கப்பட்டது' : 'Brand deleted');
      await loadBrands();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Tag className="h-6 w-6 text-blue-700" />
          <h1 className="text-xl font-bold text-slate-900">{t('brands')}</h1>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={lang === 'ta' ? 'பிராண்ட் தேடு...' : 'Search brands...'}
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
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      <ToastBanner message={success} onClose={() => setSuccess('')} />

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700">
                {lang === 'ta' ? 'தமிழ் பெயர் *' : 'Tamil Name *'}
              </label>
              <span className="text-[10px] font-semibold text-blue-700">En→த</span>
            </div>
            <div className="relative">
              <input
                type="text"
                data-tamil-input="true"
                value={nameTa}
                onChange={(e) => setNameTa(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 text-sm"
              />
              <div className="absolute right-2 top-1.5">
                <VoiceInputButton
                  defaultVoiceLang="ta-IN"
                  onResult={(spoken) => setNameTa(spoken)}
                  size="sm"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {lang === 'ta' ? 'ஆங்கில பெயர்' : 'English Name'}
            </label>
            <div className="relative">
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 text-sm"
              />
              <div className="absolute right-2 top-1.5">
                <VoiceInputButton
                  defaultVoiceLang="en-IN"
                  onResult={(spoken) => setNameEn(spoken)}
                  size="sm"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            <span>{t('active')}</span>
          </label>
          <div className="flex gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                {t('cancel')}
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-4 w-4" />
              <span>{editingId ? t('save') : t('add')}</span>
            </button>
          </div>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('brand')}</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Products</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Status</th>
              <th className="px-4 py-3 text-right font-semibold text-slate-700">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  {t('loading')}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  {t('noResults')}
                </td>
              </tr>
            ) : (
              items.map((b) => (
                <tr key={b._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{b.nameTa}</p>
                    {b.nameEn && <p className="text-xs text-slate-500">{b.nameEn}</p>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{b.productCount || 0}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        b.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {b.isActive ? t('active') : t('inactive')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(b._id);
                          setNameTa(b.nameTa);
                          setNameEn(b.nameEn || '');
                          setDescription(b.description || '');
                          setIsActive(b.isActive);
                        }}
                        className="rounded border border-slate-200 p-1.5 text-blue-700 hover:bg-blue-50"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b._id)}
                        className="rounded border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
