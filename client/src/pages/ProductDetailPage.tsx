import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Boxes, Edit2, Package, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiClient, getApiErrorMessage } from '../api/client';
import { PERMISSIONS } from '../constants/permissions';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Product } from '../types';

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasPermission, shopSettings } = useAuth();
  const { lang, t, localizedName } = useLanguage();

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedImage, setSelectedImage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Independent price modal state
  const [priceModal, setPriceModal] = useState<{
    variationId: string | null;
    sku: string;
    type: 'electrician' | 'customer';
    value: string;
    reason: string;
  } | null>(null);

  // Stock adjustment modal state
  const [stockModal, setStockModal] = useState<{
    variationId: string | null;
    sku: string;
    currentStock: number;
    changeType: 'add' | 'reduce' | 'adjustment';
    quantity: string;
    remarks: string;
  } | null>(null);

  const loadProduct = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiClient.get<{ success: boolean; item: Product }>(`/products/${id}`);
      setProduct(res.data.item);
      setSelectedImage(
        res.data.item.primaryImageUrl || res.data.item.images?.[0]?.url || ''
      );
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProduct();
  }, [loadProduct]);

  const handleSaveIndependentPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceModal || !product) return;
    setError('');
    setSuccess('');

    try {
      // Strictly send ONLY the edited price type so the other price is untouched
      const payload =
        priceModal.type === 'electrician'
          ? {
              variationId: priceModal.variationId,
              electricianPrice: priceModal.value.trim() === '' ? null : priceModal.value.trim(),
              reason: priceModal.reason,
            }
          : {
              variationId: priceModal.variationId,
              customerPrice: priceModal.value.trim() === '' ? null : priceModal.value.trim(),
              reason: priceModal.reason,
            };

      await apiClient.patch(`/products/${product._id}/prices`, payload);
      setPriceModal(null);
      setSuccess(lang === 'ta' ? 'விலை புதுப்பிக்கப்பட்டது' : 'Price updated successfully');
      await loadProduct();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockModal || !product) return;
    setError('');
    setSuccess('');

    try {
      await apiClient.post(`/products/${product._id}/stock`, {
        variationId: stockModal.variationId,
        changeType: stockModal.changeType,
        quantity: Number(stockModal.quantity),
        remarks: stockModal.remarks,
        idempotencyKey: `${product._id}-${stockModal.variationId || 'base'}-${Date.now()}`,
      });
      setStockModal(null);
      setSuccess(lang === 'ta' ? 'இருப்பு புதுப்பிக்கப்பட்டது' : 'Stock updated successfully');
      await loadProduct();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDeleteProduct = async () => {
    if (!product) return;
    if (!window.confirm(lang === 'ta' ? 'இந்த பொருளை நீக்கவா?' : 'Delete this product permanently?')) {
      return;
    }
    try {
      await apiClient.delete(`/products/${product._id}`);
      navigate('/catalogue');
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

  if (!product) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {error || 'Product not found'}
      </div>
    );
  }

  const currency = shopSettings?.currencySymbol || '₹';
  const cat = typeof product.categoryId === 'object' ? product.categoryId : null;
  const sub =
    product.subcategoryId && typeof product.subcategoryId === 'object'
      ? product.subcategoryId
      : null;
  const brand =
    product.brandId && typeof product.brandId === 'object' ? product.brandId : null;
  const baseUnit =
    product.baseUnitId && typeof product.baseUnitId === 'object' ? product.baseUnitId : null;

  const canViewElec = hasPermission(PERMISSIONS.PRICE_VIEW_ELECTRICIAN);
  const canViewCust = hasPermission(PERMISSIONS.PRICE_VIEW_CUSTOMER);
  const canEditElec = hasPermission(PERMISSIONS.PRICE_EDIT_ELECTRICIAN);
  const canEditCust = hasPermission(PERMISSIONS.PRICE_EDIT_CUSTOMER);
  const canAdjustStock = hasPermission(PERMISSIONS.STOCK_ADJUST);

  const displayMoney = (val?: string | null) =>
    val !== null && val !== undefined ? `${currency}${val}` : t('priceUnavailable');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/catalogue"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('catalogue')}</span>
        </Link>

        <div className="flex items-center gap-2">
          {hasPermission(PERMISSIONS.PRODUCT_EDIT) && (
            <Link
              to={`/products/${product._id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100"
            >
              <Edit2 className="h-4 w-4" />
              <span>{t('edit')}</span>
            </Link>
          )}
          {hasPermission(PERMISSIONS.PRODUCT_DELETE) && (
            <button
              type="button"
              onClick={handleDeleteProduct}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t('delete')}</span>
            </button>
          )}
        </div>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Image Gallery */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="aspect-square w-full rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden">
            {selectedImage ? (
              <img src={selectedImage} alt={product.nameTa} className="h-full w-full object-contain" />
            ) : (
              <Package className="h-14 w-14 text-slate-300" />
            )}
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {product.images.map((img) => (
                <button
                  key={img._id}
                  type="button"
                  onClick={() => setSelectedImage(img.url)}
                  className={`h-16 w-16 shrink-0 rounded-lg border overflow-hidden ${
                    selectedImage === img.url ? 'border-blue-600 ring-2 ring-blue-200' : 'border-slate-200'
                  }`}
                >
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{product.nameTa}</h1>
              {product.nameEn && <p className="text-sm text-slate-600">{product.nameEn}</p>}
            </div>
            <span className="rounded-lg bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-800">
              SKU: {product.sku}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 rounded-lg p-3">
            <div>
              <span className="text-slate-500 block">{t('category')}</span>
              <span className="font-semibold">{cat ? localizedName(cat.nameTa, cat.nameEn) : '-'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">{t('subcategory')}</span>
              <span className="font-semibold">{sub ? localizedName(sub.nameTa, sub.nameEn) : '-'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">{t('brand')}</span>
              <span className="font-semibold">{brand ? localizedName(brand.nameTa, brand.nameEn) : '-'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Model</span>
              <span className="font-semibold">{product.modelNumber || '-'}</span>
            </div>
          </div>

          {(product.descriptionTa || product.descriptionEn) && (
            <div className="space-y-1 text-sm text-slate-700">
              {product.descriptionTa && <p>{product.descriptionTa}</p>}
              {product.descriptionEn && <p className="text-slate-500">{product.descriptionEn}</p>}
            </div>
          )}

          {product.searchAliases.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {product.searchAliases.map((alias) => (
                <span
                  key={alias}
                  className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs text-blue-800"
                >
                  {alias}
                </span>
              ))}
            </div>
          )}

          {/* Standalone Product Pricing & Stock */}
          {!product.hasVariations && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {t('size')}: <strong>{product.baseSize || '-'}</strong> | {t('unit')}:{' '}
                  <strong>{baseUnit ? localizedName(baseUnit.nameTa, baseUnit.nameEn) : '-'}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">
                    {t('stock')}: {product.baseStock}
                  </span>
                  {canAdjustStock && (
                    <button
                      type="button"
                      onClick={() =>
                        setStockModal({
                          variationId: null,
                          sku: product.sku,
                          currentStock: product.baseStock,
                          changeType: 'add',
                          quantity: '1',
                          remarks: '',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                    >
                      <Boxes className="h-3.5 w-3.5" />
                      {t('stock')}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {canViewElec && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-blue-700">{t('electricianPrice')}</p>
                      <p className="text-lg font-bold text-blue-900">
                        {displayMoney(product.baseElectricianPrice)}
                      </p>
                    </div>
                    {canEditElec && (
                      <button
                        type="button"
                        onClick={() =>
                          setPriceModal({
                            variationId: null,
                            sku: product.sku,
                            type: 'electrician',
                            value: product.baseElectricianPrice || '',
                            reason: '',
                          })
                        }
                        className="rounded border border-blue-300 bg-white px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                      >
                        {t('edit')}
                      </button>
                    )}
                  </div>
                )}

                {canViewCust && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-emerald-700">{t('customerPrice')}</p>
                      <p className="text-lg font-bold text-emerald-900">
                        {displayMoney(product.baseCustomerPrice)}
                      </p>
                    </div>
                    {canEditCust && (
                      <button
                        type="button"
                        onClick={() =>
                          setPriceModal({
                            variationId: null,
                            sku: product.sku,
                            type: 'customer',
                            value: product.baseCustomerPrice || '',
                            reason: '',
                          })
                        }
                        className="rounded border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                      >
                        {t('edit')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Variations Table */}
      {product.hasVariations && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-bold text-slate-900">
              {lang === 'ta' ? 'பொருள் அளவுகள் & விலைகள்' : 'Product Variations & Prices'}
            </h2>
          </div>
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('size')}</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('unit')}</th>
                <th className="px-4 py-3 text-left font-semibold text-slate-700">{t('sku')}</th>
                {canViewElec && (
                  <th className="px-4 py-3 text-right font-semibold text-slate-700">
                    {t('electricianPrice')}
                  </th>
                )}
                {canViewCust && (
                  <th className="px-4 py-3 text-right font-semibold text-slate-700">
                    {t('customerPrice')}
                  </th>
                )}
                <th className="px-4 py-3 text-center font-semibold text-slate-700">{t('stock')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {product.variations.map((v) => {
                const u = typeof v.unitId === 'object' ? v.unitId : null;
                return (
                  <tr key={v._id || v.sku} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{v.size}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {u ? localizedName(u.nameTa, u.nameEn) : '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{v.sku}</td>
                    {canViewElec && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-bold text-blue-800">
                            {displayMoney(v.electricianPrice)}
                          </span>
                          {canEditElec && v._id && (
                            <button
                              type="button"
                              onClick={() =>
                                setPriceModal({
                                  variationId: v._id!,
                                  sku: v.sku,
                                  type: 'electrician',
                                  value: v.electricianPrice || '',
                                  reason: '',
                                })
                              }
                              className="rounded border border-blue-200 px-2 py-0.5 text-xs text-blue-700 hover:bg-blue-50"
                            >
                              {t('edit')}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                    {canViewCust && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-bold text-emerald-800">
                            {displayMoney(v.customerPrice)}
                          </span>
                          {canEditCust && v._id && (
                            <button
                              type="button"
                              onClick={() =>
                                setPriceModal({
                                  variationId: v._id!,
                                  sku: v.sku,
                                  type: 'customer',
                                  value: v.customerPrice || '',
                                  reason: '',
                                })
                              }
                              className="rounded border border-emerald-200 px-2 py-0.5 text-xs text-emerald-700 hover:bg-emerald-50"
                            >
                              {t('edit')}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-semibold">{v.stock}</span>
                        {canAdjustStock && v._id && (
                          <button
                            type="button"
                            onClick={() =>
                              setStockModal({
                                variationId: v._id!,
                                sku: v.sku,
                                currentStock: v.stock,
                                changeType: 'add',
                                quantity: '1',
                                remarks: '',
                              })
                            }
                            className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-100"
                          >
                            +/-
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Independent Price Update Modal */}
      {priceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveIndependentPrice}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              {priceModal.type === 'electrician' ? t('electricianPrice') : t('customerPrice')} (
              {priceModal.sku})
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                New Price ({currency}) — leave empty if unavailable
              </label>
              <input
                type="text"
                value={priceModal.value}
                onChange={(e) => setPriceModal({ ...priceModal, value: e.target.value })}
                placeholder="e.g. 245.00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Reason</label>
              <input
                type="text"
                value={priceModal.reason}
                onChange={(e) => setPriceModal({ ...priceModal, reason: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPriceModal(null)}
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

      {/* Stock Adjustment Modal */}
      {stockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveStock}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              {t('stock')} ({stockModal.sku}) — Current: {stockModal.currentStock}
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Action</label>
              <select
                value={stockModal.changeType}
                onChange={(e) =>
                  setStockModal({
                    ...stockModal,
                    changeType: e.target.value as 'add' | 'reduce' | 'adjustment',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="add">Add Stock (+)</option>
                <option value="reduce">Reduce Stock (-)</option>
                <option value="adjustment">Set Exact Stock (=)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Quantity</label>
              <input
                type="number"
                min={0}
                value={stockModal.quantity}
                onChange={(e) => setStockModal({ ...stockModal, quantity: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Remarks</label>
              <input
                type="text"
                value={stockModal.remarks}
                onChange={(e) => setStockModal({ ...stockModal, remarks: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStockModal(null)}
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
