import React, { useState } from 'react';
import {
  Boxes,
  FileSpreadsheet,
  FileText,
  FolderTree,
  History,
  Keyboard,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Ruler,
  Settings,
  ShieldCheck,
  Tag,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { PERMISSIONS, Permission } from '../../constants/permissions';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTamilKeyboard } from '../../context/TamilKeyboardContext';
import { TamilVirtualKeyboard } from '../common/TamilVirtualKeyboard';

interface NavItem {
  to: string;
  labelKey: Parameters<ReturnType<typeof useLanguage>['t']>[0];
  icon: React.ComponentType<{ className?: string }>;
  permission?: Permission;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', labelKey: 'dashboard', icon: LayoutDashboard },
  {
    to: '/catalogue',
    labelKey: 'catalogue',
    icon: Package,
    permission: PERMISSIONS.CATALOGUE_VIEW,
  },
  {
    to: '/products/new',
    labelKey: 'addProduct',
    icon: PlusCircle,
    permission: PERMISSIONS.PRODUCT_CREATE,
  },
  {
    to: '/categories',
    labelKey: 'categories',
    icon: FolderTree,
    permission: PERMISSIONS.CATEGORY_MANAGE,
  },
  {
    to: '/subcategories',
    labelKey: 'subcategories',
    icon: Layers,
    permission: PERMISSIONS.CATEGORY_MANAGE,
  },
  { to: '/brands', labelKey: 'brands', icon: Tag, permission: PERMISSIONS.BRAND_MANAGE },
  { to: '/units', labelKey: 'units', icon: Ruler, permission: PERMISSIONS.UNIT_MANAGE },
  {
    to: '/electrician-price-list',
    labelKey: 'electricianPriceList',
    icon: ShieldCheck,
    permission: PERMISSIONS.PRICE_VIEW_ELECTRICIAN,
  },
  {
    to: '/customer-price-list',
    labelKey: 'customerPriceList',
    icon: UserCheck,
    permission: PERMISSIONS.PRICE_VIEW_CUSTOMER,
  },
  {
    to: '/inventory',
    labelKey: 'inventory',
    icon: Boxes,
    permission: PERMISSIONS.CATALOGUE_VIEW,
  },
  {
    to: '/price-history',
    labelKey: 'priceHistory',
    icon: History,
    permission: PERMISSIONS.PRICE_HISTORY_VIEW,
  },
  {
    to: '/excel',
    labelKey: 'excelTools',
    icon: FileSpreadsheet,
    permission: PERMISSIONS.EXCEL_EXPORT,
  },
  {
    to: '/pdfs',
    labelKey: 'pdfDownloads',
    icon: FileText,
    permission: PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN,
  },
  { to: '/staff', labelKey: 'staffManagement', icon: Users, adminOnly: true },
  { to: '/settings', labelKey: 'shopSettings', icon: Settings, adminOnly: true },
];

export function AppLayout() {
  const { user, shopSettings, logout, hasPermission } = useAuth();
  const { lang, setLang, t, localizedName } = useLanguage();
  const { isOpen: kbOpen, toggleKeyboard } = useTamilKeyboard();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.adminOnly && user?.role !== 'admin') return false;
    if (item.permission) {
      if (item.to === '/excel') {
        return (
          hasPermission(PERMISSIONS.EXCEL_EXPORT) || hasPermission(PERMISSIONS.EXCEL_IMPORT)
        );
      }
      if (item.to === '/pdfs') {
        return (
          hasPermission(PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN) ||
          hasPermission(PERMISSIONS.PDF_DOWNLOAD_CUSTOMER)
        );
      }
      return hasPermission(item.permission);
    }
    return true;
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const shopDisplay = localizedName(
    shopSettings?.shopNameTa || 'மின்சாரம் & குழாய் பொருட்கள் கடை',
    shopSettings?.shopNameEn || 'Electrical & Plumbing Shop'
  );

  const isSlateTheme = shopSettings?.theme === 'slate';

  return (
    <div
      className={`min-h-screen flex ${
        isSlateTheme ? 'bg-slate-100 text-slate-900' : 'bg-gray-50 text-slate-900'
      }`}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-4">
          {shopSettings?.logoUrl ? (
            <img
              src={shopSettings.logoUrl}
              alt="Shop Logo"
              className="h-9 w-9 rounded object-contain border border-slate-200"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white font-bold text-sm">
              EP
            </div>
          )}
          <div className="min-w-0">
            <Link to="/dashboard" className="block truncate text-sm font-bold text-slate-900">
              {shopDisplay}
            </Link>
            <p className="truncate text-[11px] text-slate-500">{t('appTitle')}</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{t(item.labelKey)}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div className="mb-2 rounded-lg bg-slate-50 p-2.5">
            <p className="truncate text-xs font-semibold text-slate-900">{user?.name}</p>
            <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
            <span className="mt-1 inline-block rounded bg-blue-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-800">
              {user?.role}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
          >
            <LogOut className="h-4 w-4" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="truncate text-sm font-bold text-slate-900">{shopDisplay}</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{t(item.labelKey)}</span>
                  </NavLink>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-3">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                <span>{t('logout')}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden sm:inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              {t('internalOnlyBadge')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleKeyboard}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                kbOpen
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Keyboard className="h-4 w-4" />
              <span className="hidden sm:inline">
                {kbOpen ? t('hideKeyboard') : t('showKeyboard')}
              </span>
            </button>

            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setLang('ta')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  lang === 'ta' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-700'
                }`}
              >
                தமிழ்
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  lang === 'en' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-700'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </header>

        <main className={`flex-1 p-4 sm:p-6 ${kbOpen ? 'pb-72' : 'pb-10'}`}>
          <Outlet />
        </main>
      </div>

      <TamilVirtualKeyboard />
    </div>
  );
}
