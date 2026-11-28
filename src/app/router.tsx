import * as React from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppShell } from '@/components/layouts/AppShell'
import { ProtectedRoute } from '@/components/layouts/ProtectedRoute'
import { LoadingState } from '@/components/common/StateViews'
import { LoginPage } from '@/pages/auth/LoginPage'

const DashboardPage = React.lazy(() =>
  import('@/pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
)
const ProductsPage = React.lazy(() =>
  import('@/pages/products/ProductsPage').then((m) => ({ default: m.ProductsPage }))
)
const CategoriesPage = React.lazy(() =>
  import('@/pages/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
)
const InventoryPage = React.lazy(() =>
  import('@/pages/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage }))
)
const PurchasesPage = React.lazy(() =>
  import('@/pages/purchases/PurchasesPage').then((m) => ({ default: m.PurchasesPage }))
)
const SalesPosPage = React.lazy(() =>
  import('@/pages/sales/SalesPosPage').then((m) => ({ default: m.SalesPosPage }))
)
const InvoicesPage = React.lazy(() =>
  import('@/pages/invoices/InvoicesPage').then((m) => ({ default: m.InvoicesPage }))
)
const ReturnsPage = React.lazy(() =>
  import('@/pages/returns/ReturnsPage').then((m) => ({ default: m.ReturnsPage }))
)
const CustomersPage = React.lazy(() =>
  import('@/pages/parties/CustomersPage').then((m) => ({ default: m.CustomersPage }))
)
const SuppliersPage = React.lazy(() =>
  import('@/pages/parties/SuppliersPage').then((m) => ({ default: m.SuppliersPage }))
)
const ExpensesPage = React.lazy(() =>
  import('@/pages/expenses/ExpensesPage').then((m) => ({ default: m.ExpensesPage }))
)
const ReportsPage = React.lazy(() =>
  import('@/pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
)
const StaffPage = React.lazy(() =>
  import('@/pages/staff/StaffPage').then((m) => ({ default: m.StaffPage }))
)
const SettingsPage = React.lazy(() =>
  import('@/pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
)

function withSuspense(node: React.ReactNode) {
  return <React.Suspense fallback={<LoadingState />}>{node}</React.Suspense>
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: (
          <ProtectedRoute permission="dashboard.view">
            {withSuspense(<DashboardPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'products',
        element: (
          <ProtectedRoute permission="products.read">
            {withSuspense(<ProductsPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'categories',
        element: (
          <ProtectedRoute permission="categories.read">
            {withSuspense(<CategoriesPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'inventory',
        element: (
          <ProtectedRoute permission="inventory.read">
            {withSuspense(<InventoryPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'purchases',
        element: (
          <ProtectedRoute permission="purchases.read">
            {withSuspense(<PurchasesPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'sales',
        element: (
          <ProtectedRoute permission="sales.write">
            {withSuspense(<SalesPosPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'invoices',
        element: (
          <ProtectedRoute permission="invoices.read">
            {withSuspense(<InvoicesPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'returns',
        element: (
          <ProtectedRoute permission="returns.read">
            {withSuspense(<ReturnsPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'customers',
        element: (
          <ProtectedRoute permission="customers.read">
            {withSuspense(<CustomersPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'suppliers',
        element: (
          <ProtectedRoute permission="suppliers.read">
            {withSuspense(<SuppliersPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'expenses',
        element: (
          <ProtectedRoute permission="expenses.read">
            {withSuspense(<ExpensesPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'reports',
        element: (
          <ProtectedRoute permission="reports.sales">
            {withSuspense(<ReportsPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'staff',
        element: (
          <ProtectedRoute permission="staff.manage">
            {withSuspense(<StaffPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: 'settings',
        element: (
          <ProtectedRoute permission="settings.manage">
            {withSuspense(<SettingsPage />)}
          </ProtectedRoute>
        ),
      },
      {
        path: '*',
        element: <Navigate to="/" replace />,
      },
    ],
  },
])
