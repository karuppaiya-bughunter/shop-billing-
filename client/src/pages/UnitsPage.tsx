import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Ruler, Trash2 } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ToastBanner } from '../components/common/ToastBanner';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { useLanguage } from '../context/LanguageContext';
import { Unit } from '../types';

export function UnitsPage() {
  const { lang, t } = useLanguage();
  const [items, setItems] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [symbol, setSymbol] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<Unit | null>(null);
  const [reassignToId, setReassignToId] = useState('');

  const loadUnits = useCallback(async () => {
    try {
      const res = await apiClient.get<{ success: boolean; items: Unit[] }>('/master/units');
      setItems(res.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUnits();
  }, [loadUnits]);

  const resetForm = () => {
    setEditingId(null);
    setNameTa('');
    setNameEn('');
    setSymbol('');
    setIsActive(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!nameTa.trim() || !nameEn.trim()) {
      setError('Both Tamil and English unit names are required');
      return;
    }

    try {
      if (editingId) {
        await apiClient.patch(`/master/units/${editingId}`, {
          nameTa,
          nameEn,
          symbol,
          isActive,
        });
        setSuccess(lang === 'ta' ? 'அலகு புதுப்பிக்கப்பட்டது' : 'Unit updated');
      } else {
        await apiClient.post('/master/units', { nameTa, nameEn, symbol, isActive });
        setSuccess(lang === 'ta' ? 'புதிய அலகு சேர்க்கப்பட்டது' : 'Unit added');
      }
      resetForm();
      await loadUnits();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError('');
    try {
      await apiClient.delete(`/master/units/${deleteTarget._id}`, {
        data: reassignToId ? { reassignToId } : {},
      });
      setDeleteTarget(null);
      setReassignToId('');
      setSuccess(lang === 'ta' ? 'அலகு நீக்கப்பட்டது' : 'Unit deleted');
      await loadUnits();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Ruler className="h-6 w-6 text-blue-700" />
        <h1 className="text-xl font-bold text-slate-900">{t('units')}</h1>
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
                {lang === 'ta' ? 'தமிழ் அலகு பெயர் *' : 'Tamil Unit Name *'}
              </label>
              <span className="text-[10px] font-semibold text-blue-700">En→த</span>
            </div>
            <div className="relative">
              <input
                type="text"
                data-tamil-input="true"
                value={nameTa}
                onChange={(e) => setNameTa(e.target.value)}
                placeholder="எ.கா. மீட்டர்"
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
              {lang === 'ta' ? 'ஆங்கில அலகு பெயர் *' : 'English Unit Name *'}
            </label>
            <div className="relative">
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Meter"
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
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {lang === 'ta' ? 'குறியீடு (Symbol)' : 'Short Symbol'}
            </label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="e.g. m / pcs"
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
              <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('unit')}</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Symbol</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Usage</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Status</th>
              <th className="px-4 py-3 text-right font-semibold text-slate-700">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  {t('loading')}
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  {t('noResults')}
                </td>
              </tr>
            ) : (
              items.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{u.nameTa}</p>
                    <p className="text-xs text-slate-500">{u.nameEn}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{u.symbol || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{u.usageCount || 0}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        u.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {u.isActive ? t('active') : t('inactive')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(u._id);
                          setNameTa(u.nameTa);
                          setNameEn(u.nameEn);
                          setSymbol(u.symbol || '');
                          setIsActive(u.isActive);
                        }}
                        className="rounded border border-slate-200 p-1.5 text-blue-700 hover:bg-blue-50"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(u);
                          setReassignToId('');
                        }}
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

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold">
              {deleteTarget.nameTa} ({deleteTarget.nameEn})
            </h3>
            {(deleteTarget.usageCount || 0) > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-amber-800">
                  Reassign {deleteTarget.usageCount} linked product/variation(s) to:
                </label>
                <select
                  value={reassignToId}
                  onChange={(e) => setReassignToId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Select replacement unit --</option>
                  {items
                    .filter((u) => u._id !== deleteTarget._id)
                    .map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.nameTa} ({u.nameEn})
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
