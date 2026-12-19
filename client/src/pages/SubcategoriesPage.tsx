import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit2, Layers, Plus, Trash2 } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ToastBanner } from '../components/common/ToastBanner';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { useLanguage } from '../context/LanguageContext';
import { Category, Subcategory } from '../types';

export function SubcategoriesPage() {
  const { lang, t } = useLanguage();
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Subcategory[]>([]);
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [descriptionTa, setDescriptionTa] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Subcategory | null>(null);
  const [reassignToId, setReassignToId] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [catRes, subRes] = await Promise.all([
        apiClient.get<{ success: boolean; items: Category[] }>('/master/categories'),
        apiClient.get<{ success: boolean; items: Subcategory[] }>('/master/subcategories', {
          params: filterCategoryId ? { categoryId: filterCategoryId } : {},
        }),
      ]);
      setCategories(catRes.data.items);
      setItems(subRes.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filterCategoryId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setNameTa('');
    setNameEn('');
    setDescriptionTa('');
    setDescriptionEn('');
    setIsActive(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!categoryId || !nameTa.trim()) {
      setError(lang === 'ta' ? 'வகை மற்றும் தமிழ் பெயர் அவசியம்' : 'Category and Tamil name are required');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await apiClient.patch(`/master/subcategories/${editingId}`, {
          categoryId,
          nameTa,
          nameEn,
          descriptionTa,
          descriptionEn,
          isActive,
        });
        setSuccess(lang === 'ta' ? 'துணை வகை புதுப்பிக்கப்பட்டது' : 'Subcategory updated');
      } else {
        await apiClient.post('/master/subcategories', {
          categoryId,
          nameTa,
          nameEn,
          descriptionTa,
          descriptionEn,
          sortOrder: items.length,
          isActive,
        });
        setSuccess(lang === 'ta' ? 'துணை வகை சேர்க்கப்பட்டது' : 'Subcategory added');
      }
      resetForm();
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (sub: Subcategory) => {
    setEditingId(sub._id);
    setCategoryId(typeof sub.categoryId === 'string' ? sub.categoryId : sub.categoryId._id);
    setNameTa(sub.nameTa);
    setNameEn(sub.nameEn || '');
    setDescriptionTa(sub.descriptionTa || '');
    setDescriptionEn(sub.descriptionEn || '');
    setIsActive(sub.isActive);
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setItems(reordered);
    try {
      await apiClient.post('/master/subcategories/reorder', {
        orderedIds: reordered.map((s) => s._id),
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      await loadData();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError('');
    try {
      await apiClient.delete(`/master/subcategories/${deleteTarget._id}`, {
        data: reassignToId ? { reassignToId } : {},
      });
      setDeleteTarget(null);
      setReassignToId('');
      setSuccess(lang === 'ta' ? 'துணை வகை நீக்கப்பட்டது' : 'Subcategory deleted');
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="h-6 w-6 text-blue-700" />
          <h1 className="text-xl font-bold text-slate-900">{t('subcategories')}</h1>
        </div>
        <select
          value={filterCategoryId}
          onChange={(e) => setFilterCategoryId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">{t('allCategories')}</option>
          {categories.map((c) => (
            <option key={c._id} value={c._id}>
              {c.nameTa} {c.nameEn ? `(${c.nameEn})` : ''}
            </option>
          ))}
        </select>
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
        <h2 className="text-sm font-bold text-slate-800">
          {editingId
            ? lang === 'ta'
              ? 'துணை வகையைத் திருத்து'
              : 'Edit Subcategory'
            : lang === 'ta'
            ? 'புதிய துணை வகை சேர்க்க'
            : 'Add New Subcategory'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t('category')} *</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">-- Select Category --</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.nameTa} {c.nameEn ? `(${c.nameEn})` : ''}
                </option>
              ))}
            </select>
          </div>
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
        </div>
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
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
              disabled={saving}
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
              <th className="px-4 py-3 text-left font-semibold text-slate-700">#</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('category')}</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('subcategory')}</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Products</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Status</th>
              <th className="px-4 py-3 text-right font-semibold text-slate-700">{t('actions')}</th>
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
              items.map((sub, idx) => {
                const parent = typeof sub.categoryId === 'object' ? sub.categoryId : null;
                return (
                  <tr key={sub._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1 hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, 1)}
                          disabled={idx === items.length - 1}
                          className="rounded p-1 hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600">
                      {parent ? `${parent.nameTa}${parent.nameEn ? ` (${parent.nameEn})` : ''}` : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{sub.nameTa}</p>
                      {sub.nameEn && <p className="text-xs text-slate-500">{sub.nameEn}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{sub.productCount || 0}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          sub.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {sub.isActive ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEdit(sub)}
                          className="rounded border border-slate-200 p-1.5 text-blue-700 hover:bg-blue-50"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(sub);
                            setReassignToId('');
                          }}
                          className="rounded border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold">{deleteTarget.nameTa}</h3>
            {(deleteTarget.productCount || 0) > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-amber-800">
                  Reassign {deleteTarget.productCount} linked product(s) to:
                </label>
                <select
                  value={reassignToId}
                  onChange={(e) => setReassignToId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Select replacement subcategory --</option>
                  {items
                    .filter((s) => s._id !== deleteTarget._id)
                    .map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.nameTa} {s.nameEn ? `(${s.nameEn})` : ''}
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
