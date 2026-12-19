import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit2,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  Package,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ToastBanner } from '../components/common/ToastBanner';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { useLanguage } from '../context/LanguageContext';
import { Category } from '../types';

export function CategoriesPage() {
  const { lang, t } = useLanguage();
  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [descriptionTa, setDescriptionTa] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [reassignToId, setReassignToId] = useState('');
  const [previewCategory, setPreviewCategory] = useState<Category | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      const res = await apiClient.get<{ success: boolean; items: Category[] }>('/master/categories');
      setItems(res.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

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
    if (!nameTa.trim()) {
      setError(lang === 'ta' ? 'தமிழ் வகைப் பெயர் அவசியம்' : 'Tamil category name is required');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await apiClient.patch(`/master/categories/${editingId}`, {
          nameTa,
          nameEn,
          descriptionTa,
          descriptionEn,
          isActive,
        });
        setSuccess(lang === 'ta' ? 'வகை புதுப்பிக்கப்பட்டது' : 'Category updated');
      } else {
        await apiClient.post('/master/categories', {
          nameTa,
          nameEn,
          descriptionTa,
          descriptionEn,
          sortOrder: items.length,
          isActive,
        });
        setSuccess(lang === 'ta' ? 'புதிய வகை சேர்க்கப்பட்டது' : 'Category added');
      }
      resetForm();
      await loadCategories();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (cat: Category) => {
    setEditingId(cat._id);
    setNameTa(cat.nameTa);
    setNameEn(cat.nameEn || '');
    setDescriptionTa(cat.descriptionTa || '');
    setDescriptionEn(cat.descriptionEn || '');
    setIsActive(cat.isActive);
  };

  const handleImageUpload = async (catId: string, file: File) => {
    setError('');
    try {
      const formData = new FormData();
      formData.append('image', file);
      await apiClient.post(`/master/categories/${catId}/image`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await loadCategories();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setItems(reordered);
    try {
      await apiClient.post('/master/categories/reorder', {
        orderedIds: reordered.map((c) => c._id),
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      await loadCategories();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError('');
    try {
      await apiClient.delete(`/master/categories/${deleteTarget._id}`, {
        data: reassignToId ? { reassignToId } : {},
      });
      setDeleteTarget(null);
      setReassignToId('');
      setSuccess(lang === 'ta' ? 'வகை நீக்கப்பட்டது' : 'Category deleted');
      await loadCategories();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <FolderTree className="h-6 w-6 text-blue-700" />
        <h1 className="text-xl font-bold text-slate-900">{t('categories')}</h1>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      <ToastBanner message={success} onClose={() => setSuccess('')} />

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-800">
          {editingId
            ? lang === 'ta'
              ? 'வகையைத் திருத்து'
              : 'Edit Category'
            : lang === 'ta'
            ? 'புதிய வகை சேர்க்க'
            : 'Add New Category'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                placeholder="எ.கா. மின்சார பொருட்கள்"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 text-sm focus:border-blue-600 focus:outline-none"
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
                placeholder="e.g. Electrical"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 text-sm focus:border-blue-600 focus:outline-none"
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
              {lang === 'ta' ? 'தமிழ் விளக்கம்' : 'Tamil Description'}
            </label>
            <input
              type="text"
              data-tamil-input="true"
              value={descriptionTa}
              onChange={(e) => setDescriptionTa(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {lang === 'ta' ? 'ஆங்கில விளக்கம்' : 'English Description'}
            </label>
            <input
              type="text"
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            <span>{t('active')}</span>
          </label>

          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {t('cancel')}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>{editingId ? t('save') : t('add')}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Categories Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">#</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('category')}</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">
                {lang === 'ta' ? 'பொருட்கள் / துணை' : 'Linked'}
              </th>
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
              items.map((cat, idx) => (
                <tr key={cat._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMove(idx, -1)}
                        disabled={idx === 0}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 1)}
                        disabled={idx === items.length - 1}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {cat.imageUrl || cat.sampleProductImages?.[0] ? (
                        <img
                          src={cat.imageUrl || cat.sampleProductImages?.[0]}
                          alt={cat.nameTa}
                          className="h-11 w-11 rounded-lg object-cover border border-slate-200 bg-white"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                          <ImageIcon className="h-4 w-4" />
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{cat.nameTa}</p>
                        {cat.nameEn && <p className="text-xs text-slate-500">{cat.nameEn}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div className="space-y-1.5">
                      <div>
                        {cat.productCount || 0} products / {cat.subcategoryCount || 0} subcategories
                      </div>
                      {cat.sampleProducts && cat.sampleProducts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewCategory(cat)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 hover:border-teal-300 hover:bg-teal-50/60 transition-colors"
                          title={lang === 'ta' ? 'இந்த வகையின் பொருட்களைப் பார்க்க' : 'View products in this category'}
                        >
                          <div className="flex -space-x-1.5">
                            {cat.sampleProducts.slice(0, 4).map((sp) => (
                              <span
                                key={sp._id}
                                className="inline-flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-white bg-white shadow-2xs"
                              >
                                {sp.imageUrl ? (
                                  <img
                                    src={sp.imageUrl}
                                    alt={sp.nameTa}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Package className="h-3 w-3 text-slate-300" />
                                )}
                              </span>
                            ))}
                          </div>
                          <span className="text-[11px] font-semibold text-teal-700">
                            {lang === 'ta' ? 'படங்கள் பார்' : 'View photos'}
                          </span>
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        cat.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {cat.isActive ? t('active') : t('inactive')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <label className="cursor-pointer rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">
                        <ImageIcon className="inline h-3.5 w-3.5 mr-1" />
                        Img
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleImageUpload(cat._id, f);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleEdit(cat)}
                        className="rounded border border-slate-200 p-1.5 text-blue-700 hover:bg-blue-50"
                        title={t('edit')}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(cat);
                          setReassignToId('');
                        }}
                        className="rounded border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                        title={t('delete')}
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

      {/* Safe Deletion Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {lang === 'ta' ? 'வகையை நீக்க உறுதிப்படுத்தவும்' : 'Confirm Category Deletion'}
            </h3>
            <p className="text-sm text-slate-600">
              {deleteTarget.nameTa} ({deleteTarget.productCount || 0} products,{' '}
              {deleteTarget.subcategoryCount || 0} subcategories)
            </p>
            {((deleteTarget.productCount || 0) > 0 || (deleteTarget.subcategoryCount || 0) > 0) && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-amber-800">
                  {lang === 'ta'
                    ? 'பொருட்களை மாற்ற வேண்டிய புதிய வகையைத் தேர்ந்தெடுக்கவும்:'
                    : 'Reassign linked products & subcategories to:'}
                </label>
                <select
                  value={reassignToId}
                  onChange={(e) => setReassignToId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Select replacement category --</option>
                  {items
                    .filter((c) => c._id !== deleteTarget._id)
                    .map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.nameTa} {c.nameEn ? `(${c.nameEn})` : ''}
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                {t('delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category Products & Photos Modal */}
      {previewCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setPreviewCategory(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {previewCategory.nameTa}
                  {previewCategory.nameEn ? ` (${previewCategory.nameEn})` : ''}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewCategory.productCount || 0}{' '}
                  {lang === 'ta' ? 'பொருட்கள் மற்றும் படங்கள்' : 'products with photos'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to={`/catalogue?categoryId=${previewCategory._id}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{lang === 'ta' ? 'அனைத்தையும் பார்' : 'Open in Catalogue'}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setPreviewCategory(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto">
              {(previewCategory.sampleProducts || []).map((sp) => (
                <Link
                  key={sp._id}
                  to={`/products/${sp._id}`}
                  className="group rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden hover:border-teal-400 transition-colors"
                >
                  <div className="h-28 w-full bg-white flex items-center justify-center overflow-hidden border-b border-slate-100">
                    {sp.imageUrl ? (
                      <img
                        src={sp.imageUrl}
                        alt={sp.nameTa}
                        className="h-full w-full object-contain p-2 group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <Package className="h-8 w-8 text-slate-300" />
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-semibold text-slate-800 truncate">{sp.nameTa}</p>
                    {sp.nameEn && <p className="text-[11px] text-slate-500 truncate">{sp.nameEn}</p>}
                    <p className="mt-0.5 font-mono text-[10px] text-slate-400">{sp.sku}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
