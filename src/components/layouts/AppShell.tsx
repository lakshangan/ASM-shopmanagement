import * as React from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  LayoutGrid,
  Armchair,
  FolderTree,
  Boxes,
  ShoppingBag,
  ShoppingCart,
  FileText,
  Users,
  Truck,
  Receipt,
  BarChart3,
  ShieldCheck,
  Settings,
  Bell,
  Search,
  LogOut,
  Menu,
  X,
  PanelLeftOpen,
  PanelLeftClose,
  Check,
  RotateCcw,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { listNotifications, markNotificationRead } from '@/services/finance.service'
import { formatDateTimeIN } from '@/lib/formatters'
import { cn } from '@/lib/utils'
import type { PermissionCode } from '@/types/database'

interface NavItem {
  label: string
  to: string
  icon: React.ComponentType<{ className?: string }>
  permission?: PermissionCode
}

const SIDEBAR_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutGrid, permission: 'dashboard.view' },
  { label: 'Products', to: '/products', icon: Armchair, permission: 'products.read' },
  { label: 'Categories', to: '/categories', icon: FolderTree, permission: 'categories.read' },
  { label: 'Inventory', to: '/inventory', icon: Boxes, permission: 'inventory.read' },
  { label: 'Purchases', to: '/purchases', icon: ShoppingBag, permission: 'purchases.read' },
  { label: 'Sales (POS)', to: '/sales', icon: ShoppingCart, permission: 'sales.write' },
  { label: 'Invoices', to: '/invoices', icon: FileText, permission: 'invoices.read' },
  { label: 'Returns', to: '/returns', icon: RotateCcw, permission: 'returns.read' },
  { label: 'Customers', to: '/customers', icon: Users, permission: 'customers.read' },
  { label: 'Suppliers', to: '/suppliers', icon: Truck, permission: 'suppliers.read' },
  { label: 'Expenses', to: '/expenses', icon: Receipt, permission: 'expenses.read' },
  { label: 'Reports & Insights', to: '/reports', icon: BarChart3, permission: 'reports.sales' },
  { label: 'Staff & Roles', to: '/staff', icon: ShieldCheck, permission: 'staff.manage' },
  { label: 'Settings', to: '/settings', icon: Settings, permission: 'settings.manage' },
]

const TOP_PILL_ITEMS: Array<{ label: string; to: string; permission?: PermissionCode }> = [
  { label: 'Overview', to: '/', permission: 'dashboard.view' },
  { label: 'Sales', to: '/sales', permission: 'sales.write' },
  { label: 'Inventory', to: '/inventory', permission: 'inventory.read' },
  { label: 'Purchases', to: '/purchases', permission: 'purchases.read' },
  { label: 'Invoices', to: '/invoices', permission: 'invoices.read' },
  { label: 'Reports', to: '/reports', permission: 'reports.sales' },
]

export function AppShell() {
  const { profile, roles, shopSettings, hasPermission, signOut } = useAuth()
  const [sidebarExpanded, setSidebarExpanded] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [notifOpen, setNotifOpen] = React.useState(false)
  const [globalSearch, setGlobalSearch] = React.useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()

  const visibleSidebar = SIDEBAR_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission)
  )
  const visibleTopPills = TOP_PILL_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission)
  )

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: listNotifications,
    refetchInterval: 60_000,
  })

  const markReadMut = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const unreadCount = notifications.filter((n) => !n.is_read).length

  const initials = (profile?.full_name || 'User')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!globalSearch.trim()) return
    navigate(`/products?q=${encodeURIComponent(globalSearch.trim())}`)
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#111827]">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-gray-200/70 bg-[#F4F5F7]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 lg:px-6">
          {/* Left: Mobile menu + Brand */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2.5">
              <img
                src="/asm-logo.jpg"
                alt="ASM Interiors"
                className="h-9 w-9 rounded-full object-cover border border-gray-200 shadow-xs"
              />
              <span className="text-base font-semibold tracking-tight text-gray-900 hidden sm:inline">
                {shopSettings?.shop_name || 'ASM Interiors'}
              </span>
            </div>
          </div>

          {/* Center: Pill Segmented Nav (matching reference UI) */}
          <nav
            aria-label="Primary quick navigation"
            className="hidden md:flex items-center gap-1 rounded-full bg-white p-1 border border-gray-200/80 shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
          >
            {visibleTopPills.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to)
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'rounded-full px-4 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'bg-[#111827] text-white'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100/70'
                  )}
                >
                  {item.label}
                </NavLink>
              )
            })}
          </nav>

          {/* Right: Search, Notifications, Profile */}
          <div className="flex items-center gap-2">
            <form onSubmit={handleGlobalSearchSubmit} className="hidden xl:flex items-center relative">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search SKU or product..."
                className="h-9 w-48 rounded-full border border-gray-200 bg-white pl-8 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-gray-400 focus:outline-none"
              />
            </form>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f95b2b] px-1 text-[10px] font-semibold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-gray-200 bg-white p-3 shadow-xl z-50">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2 mb-2">
                    <span className="text-xs font-semibold text-gray-900">Notifications</span>
                    <span className="text-[11px] text-gray-500">{unreadCount} unread</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1.5">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-gray-500">No notifications yet</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={cn(
                            'rounded-xl p-2.5 text-xs transition-colors',
                            n.is_read ? 'bg-white text-gray-600' : 'bg-orange-50/60 text-gray-900'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-medium">{n.title}</p>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => markReadMut.mutate(n.id)}
                                className="text-gray-400 hover:text-gray-700 cursor-pointer"
                                title="Mark as read"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-gray-500">{n.message}</p>
                          <p className="mt-1 text-[10px] text-gray-400">{formatDateTimeIN(n.created_at)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Pill */}
            <div className="flex items-center gap-2.5 rounded-full border border-gray-200 bg-white py-1 pl-1.5 pr-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#111827] text-[11px] font-semibold text-white">
                {initials}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-medium text-gray-900 truncate max-w-[110px]">
                  {profile?.full_name || 'Staff'}
                </p>
                <p className="text-[10px] text-gray-500 capitalize">
                  {(roles[0] || 'member').replace('_', ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                title="Sign out"
                className="ml-1 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
                aria-label="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="mx-auto flex max-w-[1600px] gap-4 px-4 py-5 lg:px-6">
        {/* Desktop Floating Left Sidebar Rail */}
        <aside
          className={cn(
            'no-print hidden lg:flex flex-col justify-between shrink-0 rounded-3xl border border-gray-200/80 bg-white py-3 shadow-[0_1px_2px_rgba(17,24,39,0.03)] transition-all duration-200 self-start sticky top-21',
            sidebarExpanded ? 'w-56 px-3' : 'w-15 items-center px-2'
          )}
        >
          <div className="space-y-1 w-full">
            <button
              type="button"
              onClick={() => setSidebarExpanded((prev) => !prev)}
              className={cn(
                'mb-2 flex items-center gap-2.5 rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900 w-full cursor-pointer',
                !sidebarExpanded && 'justify-center'
              )}
              title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            >
              {sidebarExpanded ? (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-medium">Collapse</span>
                </>
              ) : (
                <PanelLeftOpen className="h-4 w-4 shrink-0" />
              )}
            </button>

            {visibleSidebar.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  title={item.label}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-full transition-colors',
                      sidebarExpanded ? 'px-3 py-2' : 'h-10 w-10 justify-center mx-auto',
                      isActive
                        ? 'bg-[#111827] text-white shadow-xs'
                        : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {sidebarExpanded && <span className="text-xs font-medium truncate">{item.label}</span>}
                </NavLink>
              )
            })}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 flex lg:hidden">
            <div className="fixed inset-0 bg-gray-900/40" onClick={() => setMobileOpen(false)} />
            <div className="relative z-10 flex w-72 flex-col bg-white p-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-3">
                <div className="flex items-center gap-2">
                  <img
                    src="/asm-logo.jpg"
                    alt="ASM Interiors"
                    className="h-8 w-8 rounded-full object-cover border border-gray-200"
                  />
                  <span className="text-sm font-semibold text-gray-900">
                    {shopSettings?.shop_name || 'ASM Interiors'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto space-y-1">
                {visibleSidebar.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                          isActive
                            ? 'bg-[#111827] text-white'
                            : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  )
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 pb-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
