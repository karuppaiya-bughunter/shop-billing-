import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppLayout } from './components/layout/AppLayout';
import { PERMISSIONS } from './constants/permissions';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { TamilKeyboardProvider } from './context/TamilKeyboardContext';
import { BrandsPage } from './pages/BrandsPage';
import { CataloguePage } from './pages/CataloguePage';
import { CategoriesPage } from './pages/CategoriesPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExcelPage } from './pages/ExcelPage';
import { PdfDownloadsPage } from './pages/PdfDownloadsPage';
import { PriceHistoryPage } from './pages/PriceHistoryPage';
import { PriceListPage } from './pages/PriceListPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProductFormPage } from './pages/ProductFormPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { ShopSettingsPage } from './pages/ShopSettingsPage';
import { StaffPage } from './pages/StaffPage';
import { StaffPriceListPage } from './pages/StaffPriceListPage';
import { SubcategoriesPage } from './pages/SubcategoriesPage';
import { UnitsPage } from './pages/UnitsPage';

function RoleHomeRedirect() {
  const { activeRole } = useAuth();
  return <Navigate to={activeRole === 'staff' ? '/staff-price-list' : '/dashboard'} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<RoleHomeRedirect />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<RoleHomeRedirect />} />
        <Route path="staff-price-list" element={<StaffPriceListPage />} />
        <Route
          path="dashboard"
          element={
            <ProtectedRoute requiredRole="admin">
              <DashboardPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="catalogue"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.CATALOGUE_VIEW}>
              <CataloguePage />
            </ProtectedRoute>
          }
        />

        <Route
          path="products/new"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.PRODUCT_CREATE}>
              <ProductFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="products/:id"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.CATALOGUE_VIEW}>
              <ProductDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="products/:id/edit"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.PRODUCT_EDIT}>
              <ProductFormPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="categories"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.CATEGORY_MANAGE}>
              <CategoriesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="subcategories"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.CATEGORY_MANAGE}>
              <SubcategoriesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="brands"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.BRAND_MANAGE}>
              <BrandsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="units"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.UNIT_MANAGE}>
              <UnitsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="electrician-price-list"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.PRICE_VIEW_ELECTRICIAN}>
              <PriceListPage mode="electrician" />
            </ProtectedRoute>
          }
        />
        <Route
          path="customer-price-list"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.PRICE_VIEW_CUSTOMER}>
              <PriceListPage mode="customer" />
            </ProtectedRoute>
          }
        />

        <Route path="inventory" element={<RoleHomeRedirect />} />
        <Route
          path="price-history"
          element={
            <ProtectedRoute requiredRole="admin" requiredPermission={PERMISSIONS.PRICE_HISTORY_VIEW}>
              <PriceHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="excel"
          element={
            <ProtectedRoute
              requiredRole="admin"
              requiredAnyPermissions={[PERMISSIONS.EXCEL_EXPORT, PERMISSIONS.EXCEL_IMPORT]}
            >
              <ExcelPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="pdfs"
          element={
            <ProtectedRoute
              requiredRole="admin"
              requiredAnyPermissions={[
                PERMISSIONS.PDF_DOWNLOAD_ELECTRICIAN,
                PERMISSIONS.PDF_DOWNLOAD_CUSTOMER,
              ]}
            >
              <PdfDownloadsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="staff"
          element={
            <ProtectedRoute requiredRole="admin">
              <StaffPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute requiredRole="admin">
              <ShopSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="profile" element={<ProfileSettingsPage />} />
      </Route>

      <Route path="*" element={<RoleHomeRedirect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <LanguageProvider>
          <AuthProvider>
            <TamilKeyboardProvider>
              <AppRoutes />
            </TamilKeyboardProvider>
          </AuthProvider>
        </LanguageProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
