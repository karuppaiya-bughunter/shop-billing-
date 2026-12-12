import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, setAuthToken } from '../api/client';
import { Permission } from '../constants/permissions';
import { Language, ShopSettings, User } from '../types';
import { useLanguage } from './LanguageContext';

interface AuthContextValue {
  user: User | null;
  shopSettings: ShopSettings | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
  setShopSettings: React.Dispatch<React.SetStateAction<ShopSettings | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { setLang } = useLanguage();

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiClient.get<{
        success: boolean;
        user: User;
        shopSettings: ShopSettings | null;
      }>('/auth/me');
      setUser(res.data.user);
      setShopSettings(res.data.shopSettings);
      if (res.data.user.preferredLanguage && !localStorage.getItem('epc_language')) {
        setLang(res.data.user.preferredLanguage);
      }
    } catch {
      setUser(null);
      setAuthToken(null);
    } finally {
      setIsLoading(false);
    }
  }, [setLang]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const res = await apiClient.post<{
      success: boolean;
      token: string;
      user: User;
    }>('/auth/login', { email, password });

    setAuthToken(res.data.token);
    setUser(res.data.user);

    try {
      const settingsRes = await apiClient.get<{ success: boolean; settings: ShopSettings }>(
        '/settings'
      );
      setShopSettings(settingsRes.data.settings);
    } catch {
      // Non-fatal
    }

    if (res.data.user.preferredLanguage) {
      const preferred: Language = res.data.user.preferredLanguage;
      if (!localStorage.getItem('epc_language')) {
        setLang(preferred);
      }
    }
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setAuthToken(null);
      setUser(null);
    }
  };

  const hasPermission = (permission: Permission): boolean => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return user.permissions.includes(permission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        shopSettings,
        isLoading,
        login,
        logout,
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
