import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiClient,
  getActiveRole,
  setActiveRoleStorage,
  setAuthToken,
} from '../api/client';
import {
  ALL_APP_PERMISSIONS,
  DEFAULT_STAFF_PERMISSIONS,
  Permission,
} from '../constants/permissions';
import { ShopSettings, User } from '../types';
import { useLanguage } from './LanguageContext';

function buildDefaultUser(role: 'admin' | 'staff'): User {
  if (role === 'staff') {
    return {
      id: 'default-staff',
      name: 'Shop Staff',
      email: 'staff@shop.local',
      phone: '',
      role: 'staff',
      permissions: DEFAULT_STAFF_PERMISSIONS,
      preferredLanguage: 'ta',
    };
  }
  return {
    id: 'default-admin',
    name: 'Shop Administrator',
    email: 'admin@shop.local',
    phone: '',
    role: 'admin',
    permissions: ALL_APP_PERMISSIONS,
    preferredLanguage: 'ta',
  };
}

interface AuthContextValue {
  user: User | null;
  activeRole: 'admin' | 'staff';
  shopSettings: ShopSettings | null;
  isLoading: boolean;
  login: (email?: string, password?: string) => Promise<void>;
  logout: () => Promise<void>;
  switchRole: (role: 'admin' | 'staff') => Promise<void>;
  updateProfile: (payload: {
    name: string;
    phone?: string;
    email?: string;
    preferredLanguage: 'ta' | 'en';
  }) => Promise<void>;
  refreshSession: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
  setShopSettings: React.Dispatch<React.SetStateAction<ShopSettings | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [activeRole, setActiveRole] = useState<'admin' | 'staff'>(() => getActiveRole());
  const [user, setUser] = useState<User | null>(() => buildDefaultUser(getActiveRole()));
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { setLang } = useLanguage();

  const refreshSession = useCallback(async () => {
    const role = getActiveRole();
    try {
      const res = await apiClient.get<{
        success: boolean;
        user: User;
        shopSettings: ShopSettings | null;
      }>('/auth/me');
      if (res.data.user) {
        setUser(res.data.user);
      }
      setShopSettings(res.data.shopSettings);
      if (res.data.user?.preferredLanguage && !localStorage.getItem('epc_language')) {
        setLang(res.data.user.preferredLanguage);
      }
    } catch {
      setUser(buildDefaultUser(role));
    } finally {
      setIsLoading(false);
    }
  }, [setLang]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const switchRole = async (role: 'admin' | 'staff') => {
    setAuthToken(null);
    setActiveRoleStorage(role);
    setActiveRole(role);
    setUser(buildDefaultUser(role));
    await refreshSession();
  };

  const updateProfile = async (payload: {
    name: string;
    phone?: string;
    email?: string;
    preferredLanguage: 'ta' | 'en';
  }) => {
    const res = await apiClient.patch<{ success: boolean; user: User }>(
      '/auth/preferences',
      payload
    );
    if (res.data.user) {
      setUser(res.data.user);
    }
    setLang(payload.preferredLanguage);
  };

  const login = async (_email?: string, _password?: string) => {
    await refreshSession();
  };

  const logout = async () => {
    setAuthToken(null);
    await refreshSession();
  };

  const hasPermission = (permission: Permission): boolean => {
    if (!user) return true;
    if (user.role === 'admin') return true;
    return user.permissions.includes(permission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        activeRole,
        shopSettings,
        isLoading,
        login,
        logout,
        switchRole,
        updateProfile,
        refreshSession,
        hasPermission,
        setShopSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
