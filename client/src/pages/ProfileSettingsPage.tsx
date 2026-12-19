import React, { useCallback, useEffect, useState } from 'react';
import {
  Edit3,
  Globe,
  Mail,
  Phone,
  Shield,
  User as UserIcon,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { ToastBanner } from '../components/common/ToastBanner';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { User } from '../types';

export function ProfileSettingsPage() {
  const { user, activeRole, refreshSession } = useAuth();
  const { lang, setLang, t } = useLanguage();

  const [adminProfile, setAdminProfile] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<User | null>(null);
  const [selectedTab, setSelectedTab] = useState<'admin' | 'staff'>(activeRole);
  const [loadingProfiles, setLoadingProfiles] = useState(true);

  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<'ta' | 'en'>(lang);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadProfiles = useCallback(async () => {
    setLoadingProfiles(true);
    try {
      const res = await apiClient.get<{
        success: boolean;
        adminProfile: User | null;
        staffProfile: User;
      }>('/auth/profiles');
      setAdminProfile(res.data.adminProfile);
      setStaffProfile(res.data.staffProfile);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoadingProfiles(false);
    }
  }, []);

  useEffect(() => {
    setSelectedTab(activeRole);
    setIsEditing(false);
    void loadProfiles();
  }, [activeRole, loadProfiles]);

  const viewingRole: 'admin' | 'staff' = activeRole === 'staff' ? 'staff' : selectedTab;
  const activeProfile: User | null =
    viewingRole === 'admin' ? adminProfile || (activeRole === 'admin' ? user : null) : staffProfile || (activeRole === 'staff' ? user : null);

  useEffect(() => {
    if (!isEditing && activeProfile) {
      setName(activeProfile.name || '');
      setPhone(activeProfile.phone || '');
      setEmail(activeProfile.email || '');
      setPreferredLanguage(activeProfile.preferredLanguage || lang);
    }
  }, [activeProfile, isEditing, lang]);

  const handleOpenEdit = () => {
    if (!activeProfile) return;
    setName(activeProfile.name || '');
    setPhone(activeProfile.phone || '');
    setEmail(activeProfile.email || '');
    setPreferredLanguage(activeProfile.preferredLanguage || lang);
    setError('');
    setSuccess('');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setError('');
    setIsEditing(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiClient.patch<{ success: boolean; profile: User }>(
        `/auth/profiles/${viewingRole}`,
        {
          name: name.trim() || (viewingRole === 'admin' ? 'Shop Administrator' : 'Shop Staff'),
          phone: phone.trim(),
          email: email.trim() || undefined,
          preferredLanguage,
        }
      );

      const saved = res.data.profile;
      if (viewingRole === 'admin') {
        setAdminProfile(saved);
      } else {
        setStaffProfile(saved);
      }

      if (viewingRole === activeRole) {
        setLang(saved.preferredLanguage);
        await refreshSession();
      }

      setIsEditing(false);
      setSuccess(
        viewingRole === 'admin'
          ? lang === 'ta'
            ? 'Admin சுயவிவரம் சேமிக்கப்பட்டது'
            : 'Admin profile saved'
          : lang === 'ta'
          ? 'Staff சுயவிவரம் சேமிக்கப்பட்டது'
          : 'Staff profile saved'
      );
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const isStaffShell = activeRole === 'staff';
  const isViewingStaff = viewingRole === 'staff';
  const savedLanguageLabel =
    (activeProfile?.preferredLanguage || lang) === 'ta' ? 'தமிழ் (Tamil)' : 'English';

  const formattedUpdatedAt = activeProfile?.updatedAt
    ? new Date(activeProfile.updatedAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-2.5">
        <UserCog className={`h-6 w-6 ${isStaffShell ? 'text-indigo-700' : 'text-teal-700'}`} />
        <div>
          <h1 className="text-xl font-semibold text-slate-800">{t('profileSettings')}</h1>
          <p className="text-xs text-slate-500">
            {activeRole === 'admin'
              ? lang === 'ta'
                ? 'Admin மற்றும் Staff சுயவிவரங்கள் தனித்தனியாக நிர்வகிக்கப்படுகின்றன'
                : 'Admin and Staff maintain separate saved profiles — view, edit, or switch role below'
              : lang === 'ta'
              ? 'பணியாளர் (Staff) சுயவிவர விவரங்கள் மற்றும் பயன்முறை மாற்றம்'
              : 'View and edit your separate Staff profile details'}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          {error}
        </div>
      )}
      <ToastBanner message={success} onClose={() => setSuccess('')} />

      {/* 1. Separate Admin / Staff Saved Profile View + Inline Edit */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-5">
        {/* Role Profile Selector Tabs (Admin sees both Admin Profile & Staff Profile separately; Staff sees only Staff Profile) */}
        {activeRole === 'admin' && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setSelectedTab('admin');
                setIsEditing(false);
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 text-xs sm:text-sm font-semibold transition-all ${
                selectedTab === 'admin'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              <Shield className="h-4 w-4" />
              <span>{lang === 'ta' ? 'Admin சுயவிவரம்' : 'Admin Profile'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedTab('staff');
                setIsEditing(false);
                setError('');
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 text-xs sm:text-sm font-semibold transition-all ${
                selectedTab === 'staff'
                  ? 'bg-slate-900 text-amber-300 shadow-xs'
                  : 'text-slate-600 hover:bg-white'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>{lang === 'ta' ? 'Staff சுயவிவரம்' : 'Staff Profile'}</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-800">
              {isViewingStaff
                ? lang === 'ta'
                  ? 'சேமிக்கப்பட்ட Staff சுயவிவர விவரங்கள்'
                  : 'Saved Staff Profile Details'
                : lang === 'ta'
                ? 'சேமிக்கப்பட்ட Admin சுயவிவர விவரங்கள்'
                : 'Saved Admin Profile Details'}
            </h2>
            {formattedUpdatedAt && (
              <p className="mt-0.5 text-[11px] text-slate-500">
                {lang === 'ta' ? 'கடைசியாக சேமிக்கப்பட்டது:' : 'Last saved:'} {formattedUpdatedAt}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold uppercase ${
                isViewingStaff
                  ? 'bg-slate-900 text-amber-300'
                  : 'bg-teal-100 text-teal-800'
              }`}
            >
              {isViewingStaff ? <UserCheck className="h-3 w-3" /> : <Shield className="h-3 w-3" />}
              {viewingRole}
            </span>

            {!isEditing && !loadingProfiles && (
              <button
                type="button"
                onClick={handleOpenEdit}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                  isViewingStaff
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                    : 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100'
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{lang === 'ta' ? 'திருத்து' : 'Edit Profile'}</span>
              </button>
            )}
          </div>
        </div>

        {loadingProfiles ? (
          <div className="py-6 text-center text-sm text-slate-500">{t('loading')}</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <UserIcon
                  className={`h-3.5 w-3.5 ${isViewingStaff ? 'text-indigo-700' : 'text-teal-700'}`}
                />
                <span>{lang === 'ta' ? 'பெயர்' : 'Display Name'}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-800 break-words">
                {activeProfile?.name || (isViewingStaff ? 'Shop Staff' : 'Shop Administrator')}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Phone
                  className={`h-3.5 w-3.5 ${isViewingStaff ? 'text-indigo-700' : 'text-teal-700'}`}
                />
                <span>{lang === 'ta' ? 'தொலைபேசி எண்' : 'Phone Number'}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-800 break-words">
                {activeProfile?.phone?.trim()
                  ? activeProfile.phone
                  : lang === 'ta'
                  ? 'சேர்க்கப்படவில்லை'
                  : 'Not set'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Mail
                  className={`h-3.5 w-3.5 ${isViewingStaff ? 'text-indigo-700' : 'text-teal-700'}`}
                />
                <span>{t('email')}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-800 break-all">
                {activeProfile?.email || (isViewingStaff ? 'staff@shop.local' : 'admin@shop.local')}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Globe
                  className={`h-3.5 w-3.5 ${isViewingStaff ? 'text-indigo-700' : 'text-teal-700'}`}
                />
                <span>{lang === 'ta' ? 'விருப்ப மொழி' : 'Preferred Language'}</span>
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-800">{savedLanguageLabel}</p>
            </div>
          </div>
        )}

        {/* Inline Edit Section Directly Below Saved Details */}
        {isEditing && (
          <form
            onSubmit={handleSaveProfile}
            className={`rounded-xl border p-4 space-y-4 ${
              isViewingStaff
                ? 'border-indigo-200 bg-indigo-50/30'
                : 'border-teal-200 bg-teal-50/30'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200/70 pb-2.5">
              <h3
                className={`text-sm font-semibold ${
                  isViewingStaff ? 'text-indigo-950' : 'text-teal-900'
                }`}
              >
                {isViewingStaff
                  ? lang === 'ta'
                    ? 'Staff சுயவிவரத்தைத் திருத்தவும்'
                    : 'Edit Staff Profile'
                  : lang === 'ta'
                  ? 'Admin சுயவிவரத்தைத் திருத்தவும்'
                  : 'Edit Admin Profile'}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {lang === 'ta' ? 'பெயர்' : 'Display Name'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {lang === 'ta' ? 'தொலைபேசி எண்' : 'Phone Number'}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t('email')}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {lang === 'ta' ? 'விருப்ப மொழி' : 'Preferred Language'}
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as 'ta' | 'en')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ta">தமிழ் (Tamil)</option>
                  <option value="en">English</option>
                </select>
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
                className={`rounded-xl px-5 py-2 text-sm font-semibold text-white shadow-xs disabled:opacity-50 ${
                  isViewingStaff
                    ? 'bg-slate-900 hover:bg-indigo-900'
                    : 'bg-teal-600 hover:bg-teal-700'
                }`}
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