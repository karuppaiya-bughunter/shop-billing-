import React, { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Keyboard,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { apiClient, getApiErrorMessage } from '../api/client';
import { VoiceInputButton } from '../components/common/VoiceInputButton';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTamilKeyboard } from '../context/TamilKeyboardContext';
import { Brand, Category, Product, ProductImage, Subcategory, Unit } from '../types';

const moneySchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d+(\.\d{1,4})?$/.test(v), 'Invalid decimal price');

const variationFormSchema = z.object({
  _id: z.string().optional(),
  size: z.string().trim().min(1, 'Size is required'),
  unitId: z.string().min(1, 'Unit is required'),
  sku: z.string().trim().min(1, 'Variation SKU is required'),
  electricianPrice: moneySchema,
  customerPrice: moneySchema,
  stock: z.coerce.number().int().min(0, 'Stock cannot be negative'),
  descriptionTa: z.string().optional(),
  descriptionEn: z.string().optional(),
  isActive: z.boolean().default(true),
});

const productFormSchema = z.object({
  nameTa: z.string().trim().min(1, 'Tamil product name is required'),
  nameEn: z.string().trim().optional(),
  descriptionTa: z.string().trim().optional(),
  descriptionEn: z.string().trim().optional(),
  sku: z.string().trim().min(1, 'SKU is required'),
  modelNumber: z.string().trim().optional(),
  categoryId: z.string().min(1, 'Category is required'),
  subcategoryId: z.string().optional(),
  brandId: z.string().optional(),
  hasVariations: z.boolean(),
  baseUnitId: z.string().optional(),
  baseSize: z.string().optional(),
  baseElectricianPrice: moneySchema,
  baseCustomerPrice: moneySchema,
  baseStock: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  variations: z.array(variationFormSchema),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { lang, t, localizedName } = useLanguage();
  const { openKeyboard } = useTamilKeyboard();

  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  const [aliases, setAliases] = useState<string[]>([]);
  const [aliasInput, setAliasInput] = useState('');

  const [existingImages, setExistingImages] = useState<ProductImage[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [serverError, setServerError] = useState('');
  const [loadingInitial, setLoadingInitial] = useState(isEdit);

  const canEditElectrician = hasPermission(PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canEditCustomer = hasPermission(PERMISSIONS.PRICE_EDIT_CUSTOMER);

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      nameTa: '',
      nameEn: '',
      descriptionTa: '',
      descriptionEn: '',
      sku: '',
      modelNumber: '',
      categoryId: '',
      subcategoryId: '',
      brandId: '',
      hasVariations: false,
      baseUnitId: '',
      baseSize: '',
      baseElectricianPrice: '',
      baseCustomerPrice: '',
      baseStock: 0,
      isActive: true,
      variations: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'variations',
  });

  const selectedCategoryId = watch('categoryId');
  const hasVariations = watch('hasVariations');

  // Load dynamic master data from MongoDB
  useEffect(() => {
    (async () => {
      try {
        const [catRes, brandRes, unitRes] = await Promise.all([
          apiClient.get<{ success: boolean; items: Category[] }>('/master/categories', {
            params: { activeOnly: true },
          }),
          apiClient.get<{ success: boolean; items: Brand[] }>('/master/brands', {
            params: { activeOnly: true },
          }),
          apiClient.get<{ success: boolean; items: Unit[] }>('/master/units', {
            params: { activeOnly: true },
          }),
        ]);
        setCategories(catRes.data.items);
        setBrands(brandRes.data.items);
        setUnits(unitRes.data.items);
      } catch (err) {
        setServerError(getApiErrorMessage(err));
      }
    })();
  }, []);

  // Load subcategories dynamically whenever selected category changes
  useEffect(() => {
    if (!selectedCategoryId) {
      setSubcategories([]);
      return;
    }
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean; items: Subcategory[] }>(
          '/master/subcategories',
          { params: { categoryId: selectedCategoryId, activeOnly: true } }
        );
        setSubcategories(res.data.items);
      } catch {
        setSubcategories([]);
      }
    })();
  }, [selectedCategoryId]);

  // Load existing product when editing
  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean; item: Product }>(`/products/${id}`);
        const p = res.data.item;
        const catId = typeof p.categoryId === 'object' ? p.categoryId._id : p.categoryId;
        const subId =
          p.subcategoryId && typeof p.subcategoryId === 'object'
            ? p.subcategoryId._id
            : p.subcategoryId || '';
        const bId =
          p.brandId && typeof p.brandId === 'object' ? p.brandId._id : p.brandId || '';
        const uId =
          p.baseUnitId && typeof p.baseUnitId === 'object'
            ? p.baseUnitId._id
            : p.baseUnitId || '';

        reset({
          nameTa: p.nameTa,
          nameEn: p.nameEn || '',
          descriptionTa: p.descriptionTa || '',
          descriptionEn: p.descriptionEn || '',
          sku: p.sku,
          modelNumber: p.modelNumber || '',
          categoryId: catId,
          subcategoryId: subId,
          brandId: bId,
          hasVariations: p.hasVariations,
          baseUnitId: uId,
          baseSize: p.baseSize || '',
          baseElectricianPrice: p.baseElectricianPrice ?? '',
          baseCustomerPrice: p.baseCustomerPrice ?? '',
          baseStock: p.baseStock ?? 0,
          isActive: p.isActive,
          variations: (p.variations || []).map((v) => ({
            _id: v._id,
            size: v.size,
            unitId: typeof v.unitId === 'object' ? v.unitId._id : v.unitId,
            sku: v.sku,
            electricianPrice: v.electricianPrice ?? '',
            customerPrice: v.customerPrice ?? '',
            stock: v.stock ?? 0,
            descriptionTa: v.descriptionTa || '',
            descriptionEn: v.descriptionEn || '',
            isActive: v.isActive,
          })),
        });
        setAliases(p.searchAliases || []);
        setExistingImages(p.images || []);
      } catch (err) {
        setServerError(getApiErrorMessage(err));
      } finally {
        setLoadingInitial(false);
      }
    })();
  }, [id, reset]);

  const handleAddAlias = () => {
    const trimmed = aliasInput.trim();
    if (!trimmed || aliases.includes(trimmed)) return;
    setAliases((prev) => [...prev, trimmed]);
    setAliasInput('');
  };

  const handlePendingFilesChange = (files: FileList | null) => {
    if (!files) return;
    const arr = Array.from(files);
    setPendingFiles((prev) => [...prev, ...arr]);
    const urls = arr.map((f) => URL.createObjectURL(f));
    setPendingPreviews((prev) => [...prev, ...urls]);
  };

  const handleSetPrimaryExisting = async (imgId: string) => {
    if (!id) return;
    try {
      await apiClient.patch(`/products/${id}/images/${imgId}/primary`);
      setExistingImages((prev) =>
        prev.map((img) => ({ ...img, isPrimary: img._id === imgId }))
      );
    } catch (err) {
      setServerError(getApiErrorMessage(err));
    }
  };

  const handleDeleteExistingImage = async (imgId: string) => {
    if (!id) return;
    try {
      await apiClient.delete(`/products/${id}/images/${imgId}`);
      setExistingImages((prev) => prev.filter((img) => img._id !== imgId));
    } catch (err) {
      setServerError(getApiErrorMessage(err));
    }
  };

  const handleMoveExistingImage = async (idx: number, dir: -1 | 1) => {
    if (!id) return;
    const target = idx + dir;
    if (target < 0 || target >= existingImages.length) return;
    const reordered = [...existingImages];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(target, 0, moved);
    setExistingImages(reordered);
    try {
      await apiClient.post(`/products/${id}/images/reorder`, {
        orderedImageIds: reordered.map((i) => i._id),
      });
    } catch (err) {
      setServerError(getApiErrorMessage(err));
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
    setServerError('');
    try {
      const payload = {
        ...values,
        subcategoryId: values.subcategoryId || null,
        brandId: values.brandId || null,
        baseUnitId: values.hasVariations ? null : values.baseUnitId || null,
        baseElectricianPrice:
          !values.hasVariations && canEditElectrician
            ? values.baseElectricianPrice || null
            : undefined,
        baseCustomerPrice:
          !values.hasVariations && canEditCustomer ? values.baseCustomerPrice || null : undefined,
        searchAliases: aliases,
        variations: values.hasVariations
          ? values.variations.map((v, idx) => ({
              ...v,
              electricianPrice: canEditElectrician ? v.electricianPrice || null : undefined,
              customerPrice: canEditCustomer ? v.customerPrice || null : undefined,
              sortOrder: idx,
            }))
          : [],
      };

      let savedId = id;
      if (isEdit && id) {
        await apiClient.patch(`/products/${id}`, payload);
      } else {
        const res = await apiClient.post<{ success: boolean; item: Product }>('/products', payload);
        savedId = res.data.item._id;
      }

      if (savedId && pendingFiles.length > 0) {
        const formData = new FormData();
        for (const file of pendingFiles) {
          formData.append('images', file);
        }
        await apiClient.post(`/products/${savedId}/images`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      navigate(`/products/${savedId}`);
    } catch (err) {
      setServerError(getApiErrorMessage(err));
    }
  };

  if (loadingInitial) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        {t('loading')}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">
          {isEdit
            ? lang === 'ta'
              ? 'பொருள் விவரம் திருத்து'
              : 'Edit Product'
            : t('addProduct')}
        </h1>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
        >
          {t('cancel')}
        </button>
      </div>

      {serverError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {serverError}
        </div>
      )}

      {/* 1. Basic Information */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h2 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2">
          1. {lang === 'ta' ? 'அடிப்படை பொருள் விவரம்' : 'Basic Product Information'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                {lang === 'ta' ? 'தமிழ் பெயர் *' : 'Tamil Product Name *'}
              </label>
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                En→த Auto
              </span>
            </div>
            <div className="relative">
              <input
                type="text"
                data-tamil-input="true"
                {...register('nameTa')}
                placeholder="எ.கா. காப்பர் வயர் (type 'copper wire')"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-28 text-sm"
              />
              <div className="absolute right-2 top-1.5 flex items-center gap-1">
                <VoiceInputButton
                  defaultVoiceLang="ta-IN"
                  onResult={(spoken) => setValue('nameTa', spoken, { shouldDirty: true, shouldValidate: true })}
                  size="sm"
                />
                <button
                  type="button"
                  onClick={(e) =>
                    openKeyboard(e.currentTarget.closest('.relative')?.querySelector('input'))
                  }
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <Keyboard className="h-4 w-4" />
                </button>
              </div>
            </div>
            {errors.nameTa && <p className="mt-1 text-xs text-rose-600">{errors.nameTa.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {lang === 'ta' ? 'ஆங்கில பெயர்' : 'English Product Name'}
            </label>
            <div className="relative">
              <input
                type="text"
                {...register('nameEn')}
                placeholder="e.g. Copper Wire"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 text-sm"
              />
              <div className="absolute right-2 top-1.5">
                <VoiceInputButton
                  defaultVoiceLang="en-IN"
                  onResult={(spoken) => setValue('nameEn', spoken, { shouldDirty: true })}
                  size="sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">{t('sku')} *</label>
            <input
              type="text"
              data-no-translit="true"
              {...register('sku')}
              placeholder="e.g. CW-001"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
            {errors.sku && <p className="mt-1 text-xs text-rose-600">{errors.sku.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Model Number</label>
            <input
              type="text"
              data-no-translit="true"
              {...register('modelNumber')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                {lang === 'ta' ? 'தமிழ் விளக்கம்' : 'Tamil Description'}
              </label>
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                En→த Auto
              </span>
            </div>
            <div className="relative">
              <textarea
                rows={2}
                data-tamil-input="true"
                {...register('descriptionTa')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-28 text-sm"
              />
              <div className="absolute right-2 top-1.5 flex items-center gap-1">
                <VoiceInputButton
                  defaultVoiceLang="ta-IN"
                  onResult={(spoken) =>
                    setValue('descriptionTa', spoken, { shouldDirty: true })
                  }
                  size="sm"
                />
                <button
                  type="button"
                  onClick={(e) =>
                    openKeyboard(e.currentTarget.closest('.relative')?.querySelector('textarea'))
                  }
                  className="rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <Keyboard className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {lang === 'ta' ? 'ஆங்கில விளக்கம்' : 'English Description'}
            </label>
            <div className="relative">
              <textarea
                rows={2}
                {...register('descriptionEn')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 text-sm"
              />
              <div className="absolute right-2 top-1.5">
                <VoiceInputButton
                  defaultVoiceLang="en-IN"
                  onResult={(spoken) =>
                    setValue('descriptionEn', spoken, { shouldDirty: true })
                  }
                  size="sm"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Category, Subcategory & Brand (Dynamic from MongoDB) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h2 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2">
          2. {t('category')}, {t('subcategory')} & {t('brand')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {t('category')} *
            </label>
            <select
              {...register('categoryId')}
              onChange={(e) => {
                setValue('categoryId', e.target.value);
                setValue('subcategoryId', '');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">-- Select Category --</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {localizedName(c.nameTa, c.nameEn)}
                </option>
              ))}
            </select>
            {errors.categoryId && (
              <p className="mt-1 text-xs text-rose-600">{errors.categoryId.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {t('subcategory')}
            </label>
            <select
              {...register('subcategoryId')}
              disabled={!selectedCategoryId}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">-- Optional --</option>
              {subcategories.map((s) => (
                <option key={s._id} value={s._id}>
                  {localizedName(s.nameTa, s.nameEn)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">{t('brand')}</label>
            <select
              {...register('brandId')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">-- Optional / No Brand --</option>
              {brands.map((b) => (
                <option key={b._id} value={b._id}>
                  {localizedName(b.nameTa, b.nameEn)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* 3. Search Aliases (Tamil / Tanglish / English) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2">
          3. {lang === 'ta' ? 'தேடல் வார்த்தைகள் (Tamil / Tanglish Aliases)' : 'Search Keywords & Aliases'}
        </h2>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={aliasInput}
              onChange={(e) => setAliasInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddAlias();
                }
              }}
              placeholder="e.g. kaapar wire, copper vair, கம்பி"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 text-sm"
            />
            <div className="absolute right-2 top-1.5">
              <VoiceInputButton
                defaultVoiceLang="ta-IN"
                onResult={(spoken) => setAliasInput(spoken)}
                replaceOnResult
                size="sm"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddAlias}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
          >
            {t('add')}
          </button>
        </div>
        {aliases.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {aliases.map((a) => (
              <span
                key={a}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-medium text-blue-800"
              >
                {a}
                <button
                  type="button"
                  onClick={() => setAliases((prev) => prev.filter((x) => x !== a))}
                  className="text-blue-600 hover:text-rose-700"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* 4. Images */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2">
          4. {lang === 'ta' ? 'பொருள் படங்கள்' : 'Product Images'}
        </h2>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-blue-400 bg-blue-50/50 px-4 py-2.5 text-sm font-medium text-blue-800 hover:bg-blue-50">
          <ImagePlus className="h-4 w-4" />
          <span>{lang === 'ta' ? 'படங்களைத் தேர்ந்தெடுக்கவும்' : 'Select Images (JPG/PNG/WEBP)'}</span>
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handlePendingFilesChange(e.target.files)}
          />
        </label>

        {(existingImages.length > 0 || pendingPreviews.length > 0) && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {existingImages.map((img, idx) => (
              <div key={img._id} className="rounded-lg border border-slate-200 p-2 space-y-2">
                <img src={img.url} alt="" className="h-28 w-full rounded object-cover" />
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => handleSetPrimaryExisting(img._id)}
                    className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                      img.isPrimary ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Star className="inline h-3 w-3 mr-0.5" />
                    {img.isPrimary ? 'Primary' : 'Set Main'}
                  </button>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveExistingImage(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveExistingImage(idx, 1)}
                      disabled={idx === existingImages.length - 1}
                      className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExistingImage(img._id)}
                      className="rounded p-1 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {pendingPreviews.map((url, idx) => (
              <div key={url} className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 space-y-2">
                <img src={url} alt="" className="h-28 w-full rounded object-cover" />
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-blue-700 font-medium">New</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
                      setPendingPreviews((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    className="text-rose-600"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Variations & Independent Prices */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2">
          <h2 className="text-sm font-semibold text-slate-700">
            5. {lang === 'ta' ? 'அளவுகள் & விலைகள்' : 'Variations & Independent Prices'}
          </h2>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              {...register('hasVariations')}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
            />
            <span>
              {lang === 'ta' ? 'பல அளவுகள் (Variations) உள்ளன' : 'Product has multiple variations'}
            </span>
          </label>
        </div>

        {!hasVariations ? (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('size')}</label>
              <input
                type="text"
                {...register('baseSize')}
                placeholder="e.g. Standard"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t('unit')}</label>
              <select
                {...register('baseUnitId')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Unit --</option>
                {units.map((u) => (
                  <option key={u._id} value={u._id}>
                    {localizedName(u.nameTa, u.nameEn)} ({u.symbol || u.nameEn})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-indigo-800">
                {t('electricianPrice')} (₹)
              </label>
              <input
                type="text"
                disabled={!canEditElectrician}
                {...register('baseElectricianPrice')}
                placeholder="Leave blank if unknown"
                className="w-full rounded-lg border border-indigo-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-emerald-800">
                {t('customerPrice')} (₹)
              </label>
              <input
                type="text"
                disabled={!canEditCustomer}
                {...register('baseCustomerPrice')}
                placeholder="Leave blank if unknown"
                className="w-full rounded-lg border border-emerald-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {fields.map((field, idx) => (
              <div
                key={field.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      {t('size')} *
                    </label>
                    <input
                      type="text"
                      {...register(`variations.${idx}.size`)}
                      placeholder="e.g. 1.5 mm"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      {t('unit')} *
                    </label>
                    <select
                      {...register(`variations.${idx}.unitId`)}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="">-- Unit --</option>
                      {units.map((u) => (
                        <option key={u._id} value={u._id}>
                          {localizedName(u.nameTa, u.nameEn)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                      {t('sku')} *
                    </label>
                    <input
                      type="text"
                      {...register(`variations.${idx}.sku`)}
                      placeholder="SKU-VAR"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm uppercase"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-indigo-800">
                      {t('electricianPrice')}
                    </label>
                    <input
                      type="text"
                      disabled={!canEditElectrician}
                      {...register(`variations.${idx}.electricianPrice`)}
                      className="w-full rounded border border-indigo-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-emerald-800">
                      {t('customerPrice')}
                    </label>
                    <input
                      type="text"
                      disabled={!canEditCustomer}
                      {...register(`variations.${idx}.customerPrice`)}
                      className="w-full rounded border border-emerald-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const current = watch(`variations.${idx}`);
                      append({
                        size: current.size,
                        unitId: current.unitId,
                        sku: `${current.sku}-COPY`,
                        electricianPrice: current.electricianPrice,
                        customerPrice: current.customerPrice,
                        stock: 0,
                        isActive: true,
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100"
                  >
                    <Copy className="h-3 w-3" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(idx)}
                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                append({
                  size: '',
                  unitId: units[0]?._id || '',
                  sku: '',
                  electricianPrice: '',
                  customerPrice: '',
                  stock: 0,
                  isActive: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100"
            >
              <Plus className="h-4 w-4" />
              <span>{lang === 'ta' ? 'புதிய அளவு சேர்க்க' : 'Add Variation'}</span>
            </button>
          </div>
        )}
      </section>

      <div className="flex items-center justify-between">
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" {...register('isActive')} className="h-4 w-4 rounded border-slate-300" />
          <span>{t('active')}</span>
        </label>

        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-60"
        >
          {isSubmitting ? t('loading') : t('save')}
        </button>
      </div>
    </form>
  );
}
