import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, Trash2, Users } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { Permission, STAFF_ASSIGNABLE_PERMISSIONS } from '../constants/permissions';
import { useLanguage } from '../context/LanguageContext';
import { StaffAccount } from '../types';

export function StaffPage() {
  const { lang, t } = useLanguage();
  const [items, setItems] = useState<StaffAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [permissions, setPermissions] = useState<Permission[]>(
    STAFF_ASSIGNABLE_PERMISSIONS.slice(0, 5).map((p) => p.key)
  );
  const [isActive, setIsActive] = useState(true);

  const loadStaff = useCallback(async () => {
    try {
      const res = await apiClient.get<{ success: boolean; items: StaffAccount[] }>('/staff');
      setItems(res.data.items);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setPermissions(STAFF_ASSIGNABLE_PERMISSIONS.map((p) => p.key));
    setIsActive(true);
  };

  const togglePerm = (perm: Permission) => {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      if (editingId) {
        await apiClient.patch(`/staff/${editingId}`, {
          name,
          phone,
          permissions,
          isActive,
          ...(password.trim() ? { newPassword: password } : {}),
        });
        setSuccess(lang === 'ta' ? 'பணியாளர் கணக்கு புதுப்பிக்கப்பட்டது' : 'Staff account updated');
      } else {
        await apiClient.post('/staff', {
          name,
          email,
          phone,
          password,
          permissions,
          isActive,
        });
        setSuccess(lang === 'ta' ? 'புதிய பணியாளர் கணக்கு உருவாக்கப்பட்டது' : 'Staff account created');
      }
      resetForm();
      await loadStaff();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this staff account?')) return;
    setError('');
    try {
      await apiClient.delete(`/staff/${id}`);
      await loadStaff();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Users className="h-6 w-6 text-blue-700" />
        <h1 className="text-xl font-bold text-slate-900">{t('staffManagement')}</h1>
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
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
      >
        <h2 className="text-sm font-bold text-slate-800">
          {editingId ? 'Edit Staff Account' : 'Create Staff Account'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Email *</label>
            <input
              type="email"
              required={!editingId}
              disabled={Boolean(editingId)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              {editingId ? 'New Password (optional)' : 'Password * (min 8 chars)'}
            </label>
            <input
              type="password"
              required={!editingId}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold text-slate-700">Staff Permissions:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {STAFF_ASSIGNABLE_PERMISSIONS.map((perm) => (
              <label
                key={perm.key}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={permissions.includes(perm.key)}
                  onChange={() => togglePerm(perm.key)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                <span>{lang === 'ta' ? perm.labelTa : perm.labelEn}</span>
              </label>
            ))}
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
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Name</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Email</th>
              <th className="px-4 py-3 text-left font-semibold text-slate-700">Role</th>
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
            ) : (
              items.map((acc) => (
                <tr key={acc._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{acc.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{acc.email}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold uppercase text-blue-800">
                      {acc.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        acc.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {acc.isActive ? t('active') : t('inactive')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {acc.role === 'staff' ? (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(acc._id);
                            setName(acc.name);
                            setEmail(acc.email);
                            setPhone(acc.phone || '');
                            setPassword('');
                            setPermissions(acc.permissions || []);
                            setIsActive(acc.isActive);
                          }}
                          className="rounded border border-slate-200 p-1.5 text-blue-700 hover:bg-blue-50"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(acc._id)}
                          className="rounded border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Protected Admin</span>
                    )}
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
