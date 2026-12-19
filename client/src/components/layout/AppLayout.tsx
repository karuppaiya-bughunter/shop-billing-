import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderTree,
  History,
  Keyboard,
  Languages,
  Layers,
  LayoutDashboard,
  Menu,
  Package,
  PlusCircle,
  Ruler,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  staffOnly?: boolean;
}

interface NavGroup {
  id: 'catalogue' | 'tools';
  labelTa: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
}

const ADMIN_MAIN_NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', labelKey: 'dashboard', icon: LayoutDashboard, adminOnly: true },
  {
    to: '/electrician-price-list',
    labelKey: 'electricianPriceList',
    icon: ShieldCheck,
    adminOnly: true,
    permission: PERMISSIONS.PRICE_VIEW_ELECTRICIAN,
  },
  {
    to: '/customer-price-list',
    labelKey: 'customerPriceList',
    icon: UserCheck,
    adminOnly: true,
    permission: PERMISSIONS.PRICE_VIEW_CUSTOMER,
  },
];

const ADMIN_SUB_GROUPS: NavGroup[] = [
  {
    id: 'catalogue',
    labelTa: 'பொருட்கள் & வகைகள்',
    labelEn: 'Catalogue & Masters',
    icon: Package,
    items: [
      {
        to: '/catalogue',
        labelKey: 'catalogue',
        icon: Package,
        adminOnly: true,
        permission: PERMISSIONS.CATALOGUE_VIEW,
      },
      {
        to: '/products/new',
        labelKey: 'addProduct',
        icon: PlusCircle,
        adminOnly: true,
        permission: PERMISSIONS.PRODUCT_CREATE,
      },
      {
        to: '/categories',
        labelKey: 'categories',
        icon: FolderTree,
        adminOnly: true,
        permission: PERMISSIONS.CATEGORY_MANAGE,
      },
      {
        to: '/subcategories',
        labelKey: 'subcategories',
        icon: Layers,
        adminOnly: true,
        permission: PERMISSIONS.CATEGORY_MANAGE,
      },
      { to: '/brands', labelKey: 'brands', icon: Tag, adminOnly: true, permission: PERMISSIONS.BRAND_MANAGE },
      { to: '/units', labelKey: 'units', icon: Ruler, adminOnly: true, permission: PERMISSIONS.UNIT_MANAGE },
    ],
  },
  {
    id: 'tools',
    labelTa: 'கருவிகள் & அமைப்புகள்',
    labelEn: 'Tools & Settings',
    icon: SlidersHorizontal,
    items: [
      {
        to: '/price-history',
        labelKey: 'priceHistory',
        icon: History,
        adminOnly: true,
        permission: PERMISSIONS.PRICE_HISTORY_VIEW,
      },
      {
        to: '/excel',
        labelKey: 'excelTools',
        icon: FileSpreadsheet,
        adminOnly: true,
        permission: PERMISSIONS.EXCEL_EXPORT,
      },
      {
        to: '/pdfs',
        labelKey: 'pdfDownloads',
        icon: FileText,
        adminOnly: true,
        permission: PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN,
      },
      { to: '/settings', labelKey: 'shopSettings', icon: Settings, adminOnly: true },
      { to: '/profile', labelKey: 'profileSettings', icon: UserCog },
    ],
  },
];

const STAFF_NAV_ITEMS: NavItem[] = [
  { to: '/staff-price-list', labelKey: 'staffPriceList', icon: Tag, staffOnly: true },
  { to: '/profile', labelKey: 'profileSettings', icon: UserCog },
];

export function AppLayout() {
  const { user, activeRole, switchRole, shopSettings, hasPermission } = useAuth();
  const { lang, setLang, t, localizedName } = useLanguage();
  const { isOpen: kbOpen, toggleKeyboard, translitMode, setTranslitMode } = useTamilKeyboard();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const navigate = useNavigate();
  const location = useLocation();

  const canAccessNavItem = (item: NavItem): boolean => {
    if (item.staffOnly && activeRole !== 'staff') return false;
    if (item.adminOnly && activeRole !== 'admin') return false;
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
  };

  useEffect(() => {
    if (activeRole !== 'admin') return;
    for (const group of ADMIN_SUB_GROUPS) {
      const matchesRoute = group.items.some(
        (item) =>
          location.pathname === item.to ||
          (item.to === '/catalogue' && location.pathname.startsWith('/products/') && location.pathname !== '/products/new')
      );
      if (matchesRoute) {
        setOpenGroups((prev) => ({ ...prev, [group.id]: true }));
      }
    }
  }, [location.pathname, activeRole]);

  const handleRoleSwitch = async (nextRole: 'admin' | 'staff') => {
    await switchRole(nextRole);
    setMobileOpen(false);
    if (nextRole === 'staff') {
      navigate('/staff-price-list', { replace: true });
    } else if (location.pathname === '/staff-price-list') {
      navigate('/dashboard', { replace: true });
    }
  };

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const visibleMainItems = (
    activeRole === 'staff' ? STAFF_NAV_ITEMS : ADMIN_MAIN_NAV_ITEMS
  ).filter(canAccessNavItem);

  const visibleSubGroups =
    activeRole === 'admin'
      ? ADMIN_SUB_GROUPS.map((group) => ({
          ...group,
          items: group.items.filter(canAccessNavItem),
        })).filter((group) => group.items.length > 0)
      : [];

  const renderSidebarNav = (closeDrawerOnClick: boolean) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
      {visibleMainItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={closeDrawerOnClick ? () => setMobileOpen(false) : undefined}
            className={({ isActive }) =>
              isStaffMode
                ? `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-500/35 to-amber-500/15 text-amber-200 border border-amber-400/35 shadow-xs'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                : `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                      : 'text-slate-600 hover:bg-teal-50/60 hover:text-teal-800'
                  }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="truncate">{t(item.labelKey)}</span>
          </NavLink>
        );
      })}

      {visibleSubGroups.length > 0 && (
        <div className="pt-3 mt-3 border-t border-teal-100 space-y-1.5">
          <p className="px-3 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {lang === 'ta' ? 'துணை தாவல்கள்' : 'Sub Tabs'}
          </p>
          {visibleSubGroups.map((group) => {
            const GroupIcon = group.icon;
            const isExpanded = Boolean(openGroups[group.id]);
            const hasActiveChild = group.items.some(
              (item) =>
                location.pathname === item.to ||
                (item.to === '/catalogue' &&
                  location.pathname.startsWith('/products/') &&
                  location.pathname !== '/products/new')
            );

            return (
              <div key={group.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                    hasActiveChild
                      ? 'bg-teal-50/80 text-teal-900 border border-teal-200/80'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <GroupIcon className="h-4 w-4 shrink-0 text-teal-700" />
                    <span className="truncate">
                      {lang === 'ta' ? group.labelTa : group.labelEn}
                    </span>
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                </button>

                {isExpanded && (
                  <div className="ml-3 border-l-2 border-teal-100 pl-2.5 space-y-0.5">
                    {group.items.map((item) => {
                      const SubIcon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={closeDrawerOnClick ? () => setMobileOpen(false) : undefined}
                          className={({ isActive }) =>
                            `flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-teal-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-teal-50 hover:text-teal-800'
                            }`
                          }
                        >
                          <SubIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{t(item.labelKey)}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </nav>
  );

  const shopDisplay = localizedName(
    shopSettings?.shopNameTa || 'REK Shop',
    shopSettings?.shopNameEn || 'REK Shop'
  );

  const isSlateTheme = shopSettings?.theme === 'slate';
  const isStaffMode = activeRole === 'staff';

  return (
    <div
      className={`min-h-screen flex ${
        isStaffMode
          ? 'bg-[#f5f6fb] text-slate-700'
          : isSlateTheme
          ? 'bg-slate-100 text-slate-700'
          : 'bg-[#f1f5f7] text-slate-700'
      }`}
    >
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 shadow-xs ${
          isStaffMode
            ? 'border-r border-indigo-950 bg-gradient-to-b from-slate-900 via-[#151e38] to-[#0f172a] text-slate-200'
            : 'border-r border-teal-100 bg-white'
        }`}
      >
        <div
          className={`flex h-16 items-center gap-3 px-4 ${
            isStaffMode
              ? 'border-b border-white/10 bg-white/5'
              : 'border-b border-teal-100 bg-gradient-to-r from-teal-50/70 to-emerald-50/40'
          }`}
        >
          {shopSettings?.logoUrl ? (
            <img
              src={shopSettings.logoUrl}
              alt="Shop Logo"
              className={`h-9 w-9 rounded-lg object-contain bg-white ${
                isStaffMode ? 'border border-amber-400/50' : 'border border-teal-200'
              }`}
            />
          ) : (
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl font-semibold text-xs tracking-wide shadow-xs ${
                isStaffMode
                  ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950'
                  : 'bg-gradient-to-br from-teal-600 to-emerald-600 text-white'
              }`}
            >
              REK
            </div>
          )}
          <div className="min-w-0">
            <Link
              to={isStaffMode ? '/staff-price-list' : '/dashboard'}
              className={`block truncate text-base font-semibold ${
                isStaffMode ? 'text-white' : 'text-teal-900'
              }`}
            >
              {shopDisplay}
            </Link>
            <p
              className={`truncate text-[11px] font-medium ${
                isStaffMode ? 'text-amber-300/90' : 'text-teal-700/80'
              }`}
            >
              {isStaffMode
                ? lang === 'ta'
                  ? 'பணியாளர் விலை பட்டியல்'
                  : 'Staff Counter Desk'
                : t('appTitle')}
            </p>
          </div>
        </div>

        {renderSidebarNav(false)}

        <div
          className={`p-3 ${
            isStaffMode ? 'border-t border-white/10' : 'border-t border-teal-100'
          }`}
        >
          <div
            data-testid="sidebar-role-switch"
            className={`rounded-xl p-1.5 ${
              isStaffMode
                ? 'border border-white/15 bg-slate-950/60'
                : 'border border-slate-200 bg-slate-50'
            }`}
          >
            <p
              className={`px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wide ${
                isStaffMode ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {t('roleSwitch')}
            </p>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => void handleRoleSwitch('admin')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  activeRole === 'admin'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : isStaffMode
                    ? 'bg-white/10 text-slate-300 hover:bg-white/20'
                    : 'bg-white text-slate-600 hover:bg-teal-50'
                }`}
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => void handleRoleSwitch('staff')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  activeRole === 'staff'
                    ? 'bg-amber-400 text-slate-950 shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-indigo-50'
                }`}
              >
                Staff
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-2xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col shadow-xl ${
              isStaffMode
                ? 'bg-gradient-to-b from-slate-900 via-[#151e38] to-[#0f172a] text-slate-200'
                : 'bg-white'
            }`}
          >
            <div
              className={`flex h-14 items-center justify-between px-4 ${
                isStaffMode
                  ? 'border-b border-white/10 bg-white/5'
                  : 'border-b border-teal-100 bg-teal-50/60'
              }`}
            >
              <span
                className={`truncate text-sm font-semibold ${
                  isStaffMode ? 'text-white' : 'text-teal-900'
                }`}
              >
                {shopDisplay}
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className={`rounded-lg p-1.5 ${
                  isStaffMode
                    ? 'text-slate-300 hover:bg-white/10'
                    : 'text-slate-600 hover:bg-teal-100'
                }`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarNav(true)}
            <div
              className={`p-3 ${
                isStaffMode ? 'border-t border-white/10' : 'border-t border-teal-100'
              }`}
            >
              <div
                className={`grid grid-cols-2 gap-1 rounded-xl p-1 ${
                  isStaffMode
                    ? 'border border-white/15 bg-slate-950/60'
                    : 'border border-slate-200 bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void handleRoleSwitch('admin')}
                  className={`rounded-lg py-1.5 text-xs font-semibold ${
                    activeRole === 'admin'
                      ? 'bg-teal-700 text-white'
                      : isStaffMode
                      ? 'bg-white/10 text-slate-300'
                      : 'bg-white text-slate-600'
                  }`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => void handleRoleSwitch('staff')}
                  className={`rounded-lg py-1.5 text-xs font-semibold ${
                    activeRole === 'staff' ? 'bg-amber-400 text-slate-950' : 'bg-white text-slate-600'
                  }`}
                >
                  Staff
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        <header
          className={`sticky top-0 z-30 flex h-16 items-center justify-between px-4 backdrop-blur ${
            isStaffMode
              ? 'border-b border-indigo-100 bg-white/95'
              : 'border-b border-teal-100 bg-white/95'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className={`rounded-lg border p-2 lg:hidden ${
                isStaffMode
                  ? 'border-indigo-200 text-slate-800 hover:bg-indigo-50'
                  : 'border-teal-200 text-teal-800 hover:bg-teal-50'
              }`}
            >
              <Menu className="h-5 w-5" />
            </button>
            <span
              className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold ${
                isStaffMode
                  ? 'bg-slate-900 text-amber-300 shadow-2xs'
                  : 'bg-teal-50 border border-teal-200 text-teal-800'
              }`}
            >
              {shopDisplay}
            </span>
            <Link
              to="/profile"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                activeRole === 'admin'
                  ? 'bg-teal-100 text-teal-800 border border-teal-200 uppercase'
                  : 'bg-indigo-50 text-indigo-900 border border-indigo-200'
              }`}
            >
              <span className="uppercase">{activeRole}</span>
              {user?.name && (
                <span className="hidden md:inline font-medium text-slate-600">· {user.name}</span>
              )}
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-translit-control="true"
              onClick={() =>
                setTranslitMode(translitMode === 'auto' ? 'on' : translitMode === 'on' ? 'off' : 'auto')
              }
              title={
                lang === 'ta'
                  ? 'ஆங்கிலத்தில் தட்டச்சு செய்தால் தமிழாக மாறும் (En→த)'
                  : 'Type English phonetically to convert into Tamil (En→த)'
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                translitMode === 'on'
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : translitMode === 'auto'
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Languages className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                En→த:{' '}
                {translitMode === 'on'
                  ? 'All'
                  : translitMode === 'auto'
                  ? 'Auto'
                  : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleKeyboard}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                kbOpen
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-teal-50'
              }`}
            >
              <Keyboard className="h-4 w-4" />
              <span className="hidden sm:inline">
                {kbOpen ? t('hideKeyboard') : t('showKeyboard')}
              </span>
            </button>

            <div className="inline-flex rounded-lg border border-teal-200 bg-teal-50/50 p-0.5">
              <button
                type="button"
                onClick={() => setLang('ta')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  lang === 'ta' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                தமிழ்
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  lang === 'en' ? 'bg-teal-700 text-white shadow-xs' : 'text-slate-600'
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
