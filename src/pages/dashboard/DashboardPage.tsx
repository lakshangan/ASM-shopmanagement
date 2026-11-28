import * as React from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  IndianRupee,
  Package,
  Search,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { formatDateTimeIN, formatINR, formatNumberIN, getGreeting } from '@/lib/formatters'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/ui/badge'
import { MetricCard } from '@/components/common/MetricCard'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { Expense, Product, Purchase, Sale } from '@/types/database'

type DatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7'
  | 'last_30'
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'custom'

function getDateRange(preset: DatePreset, customFrom: string, customTo: string) {
  const now = new Date()
  const start = new Date(now)
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)

  switch (preset) {
    case 'today':
      start.setHours(0, 0, 0, 0)
      break
    case 'yesterday':
      start.setDate(start.getDate() - 1)
      start.setHours(0, 0, 0, 0)
      end.setDate(end.getDate() - 1)
      end.setHours(23, 59, 59, 999)
      break
    case 'last_7':
      start.setDate(start.getDate() - 6)
      start.setHours(0, 0, 0, 0)
      break
    case 'last_30':
      start.setDate(start.getDate() - 29)
      start.setHours(0, 0, 0, 0)
      break
    case 'this_month':
      start.setDate(1)
      start.setHours(0, 0, 0, 0)
      break
    case 'last_month':
      start.setMonth(start.getMonth() - 1, 1)
      start.setHours(0, 0, 0, 0)
      end.setDate(0)
      end.setHours(23, 59, 59, 999)
      break
    case 'this_year':
      start.setMonth(0, 1)
      start.setHours(0, 0, 0, 0)
      break
    case 'custom':
      return {
        from: customFrom ? new Date(`${customFrom}T00:00:00`).toISOString() : start.toISOString(),
        to: customTo ? new Date(`${customTo}T23:59:59`).toISOString() : end.toISOString(),
      }
  }
  return { from: start.toISOString(), to: end.toISOString() }
}

export function DashboardPage() {
  const { profile, shopSettings, hasPermission } = useAuth()
  const [preset, setPreset] = React.useState<DatePreset>('this_month')
  const [customFrom, setCustomFrom] = React.useState('')
  const [customTo, setCustomTo] = React.useState('')
  const [activitySearch, setActivitySearch] = React.useState('')

  const range = React.useMemo(
    () => getDateRange(preset, customFrom, customTo),
    [preset, customFrom, customTo]
  )

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', range.from, range.to],
    queryFn: async () => {
      const [productsRes, salesRes, purchasesRes, expensesRes] = await Promise.all([
        supabase.from('products').select('id,name,sku,current_quantity,min_stock_quantity,purchase_price,selling_price,status').neq('status', 'archived'),
        supabase
          .from('sales')
          .select('*, customer:customers(id,name), items:sale_items(quantity,cost_price_snapshot,line_total)')
          .gte('sale_date', range.from)
          .lte('sale_date', range.to)
          .order('sale_date', { ascending: false }),
        supabase
          .from('purchases')
          .select('id,purchase_number,total_amount,paid_amount,status,purchase_date,supplier:suppliers(name)')
          .gte('purchase_date', range.from)
          .lte('purchase_date', range.to)
          .order('purchase_date', { ascending: false }),
        supabase
          .from('expenses')
          .select('id,title,amount,expense_date')
          .gte('expense_date', range.from.slice(0, 10))
          .lte('expense_date', range.to.slice(0, 10)),
      ])

      return {
        products: (productsRes.data ?? []) as unknown as Product[],
        sales: (salesRes.data ?? []) as unknown as Sale[],
        purchases: (purchasesRes.data ?? []) as unknown as Purchase[],
        expenses: (expensesRes.data ?? []) as unknown as Expense[],
      }
    },
  })

  const products = data?.products ?? []
  const sales = data?.sales ?? []
  const purchases = data?.purchases ?? []
  const expenses = data?.expenses ?? []

  const totalProducts = products.length
  const totalStockUnits = products.reduce((s, p) => s + Number(p.current_quantity), 0)
  const inventoryValuation = products.reduce(
    (s, p) => s + Number(p.current_quantity) * Number(p.purchase_price),
    0
  )
  const lowStockCount = products.filter(
    (p) => p.current_quantity > 0 && p.current_quantity <= p.min_stock_quantity
  ).length
  const outOfStockCount = products.filter((p) => p.current_quantity === 0).length

  const totalSalesAmount = sales.reduce((s, x) => s + Number(x.total_amount), 0)
  const totalCogs = sales.reduce(
    (s, sale) =>
      s +
      (sale.items ?? []).reduce(
        (is, it) => is + Number(it.cost_price_snapshot) * Number(it.quantity),
        0
      ),
    0
  )
  const grossProfit = totalSalesAmount - totalCogs
  const totalPurchasesAmount = purchases.reduce((s, x) => s + Number(x.total_amount), 0)
  const totalExpenses = expenses.reduce((s, x) => s + Number(x.amount), 0)
  const netProfit = grossProfit - totalExpenses
  const outstandingReceivables = sales.reduce(
    (s, x) => s + Math.max(Number(x.total_amount) - Number(x.paid_amount), 0),
    0
  )

  const monthlyBudget = Number(shopSettings?.monthly_expense_budget ?? 150000)
  const budgetPct = monthlyBudget > 0 ? Math.min(100, Math.round((totalExpenses / monthlyBudget) * 100)) : 0

  // Chart data grouped by day/month
  const chartData = React.useMemo(() => {
    const map = new Map<string, { label: string; revenue: number; profit: number }>()
    for (const s of [...sales].reverse()) {
      const d = new Date(s.sale_date)
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
      const cogs = (s.items ?? []).reduce(
        (acc, it) => acc + Number(it.cost_price_snapshot) * Number(it.quantity),
        0
      )
      const prev = map.get(label) ?? { label, revenue: 0, profit: 0 }
      prev.revenue += Number(s.total_amount)
      prev.profit += Math.max(Number(s.total_amount) - cogs, 0)
      map.set(label, prev)
    }
    return Array.from(map.values()).slice(-8)
  }, [sales])

  const recentActivities = React.useMemo(() => {
    const rows = sales.map((s) => ({
      id: s.id,
      ref: s.sale_number,
      activity: s.customer?.name ? `Sale to ${s.customer.name}` : 'Walk-in Sale',
      amount: Number(s.total_amount),
      status: s.payment_status,
      date: s.sale_date,
    }))
    if (!activitySearch.trim()) return rows.slice(0, 8)
    const q = activitySearch.toLowerCase()
    return rows
      .filter((r) => r.ref.toLowerCase().includes(q) || r.activity.toLowerCase().includes(q))
      .slice(0, 8)
  }, [sales, activitySearch])

  const firstName = (profile?.full_name || 'Owner').split(' ')[0]

  return (
    <div className="space-y-5">
      {/* Greeting & Date Filter Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-gray-900">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Stay on top of showroom stock, sales velocity, and business margins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={preset}
            onChange={(e) => setPreset(e.target.value as DatePreset)}
            className="w-40 rounded-full text-xs font-medium"
            aria-label="Date range filter"
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="last_7">Last 7 days</option>
            <option value="last_30">Last 30 days</option>
            <option value="this_month">This month</option>
            <option value="last_month">Last month</option>
            <option value="this_year">This year</option>
            <option value="custom">Custom range</option>
          </Select>

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 rounded-full border border-gray-200 bg-white px-3 text-xs"
              />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 rounded-full border border-gray-200 bg-white px-3 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {isLoading ? (
        <LoadingState label="Calculating live showroom metrics..." />
      ) : (
        <>
          {/* Row 1: Bento Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Card: Inventory Valuation & Quick Actions */}
            <Card className="lg:col-span-4 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500">Inventory Valuation</span>
                  <span className="rounded-full border border-gray-200 px-2.5 py-0.5 text-[11px] font-medium text-gray-600">
                    INR (₹)
                  </span>
                </div>
                <div className="mt-2 text-3xl font-bold tracking-tight text-gray-900 tabular-nums">
                  {formatINR(inventoryValuation)}
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  Across {formatNumberIN(totalStockUnits)} units in showroom
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {hasPermission('sales.write') && (
                    <Link to="/sales">
                      <Button className="w-full" size="default">
                        <ArrowUpRight className="h-4 w-4" />
                        New Sale
                      </Button>
                    </Link>
                  )}
                  {hasPermission('inventory.read') && (
                    <Link to="/inventory">
                      <Button variant="outline" className="w-full" size="default">
                        <ArrowDownLeft className="h-4 w-4" />
                        Stock In/Out
                      </Button>
                    </Link>
                  )}
                </div>
              </div>

              {/* Mini Stock Status Cards */}
              <div className="mt-5">
                <p className="mb-2 text-xs font-medium text-gray-500">
                  Catalog <span className="text-gray-400">| {totalProducts} active SKUs</span>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-gray-200/80 bg-[#F9FAFB] p-2.5">
                    <p className="text-[11px] text-gray-500">Products</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">{totalProducts}</p>
                    <span className="mt-1 inline-block text-[10px] font-medium text-emerald-600">Active</span>
                  </div>
                  <div className="rounded-xl border border-gray-200/80 bg-[#F9FAFB] p-2.5">
                    <p className="text-[11px] text-gray-500">Low Stock</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">{lowStockCount}</p>
                    <span className="mt-1 inline-block text-[10px] font-medium text-amber-600">Reorder</span>
                  </div>
                  <div className="rounded-xl border border-gray-200/80 bg-[#F9FAFB] p-2.5">
                    <p className="text-[11px] text-gray-500">Out</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">{outOfStockCount}</p>
                    <span className="mt-1 inline-block text-[10px] font-medium text-red-600">Alert</span>
                  </div>
                </div>
              </div>
            </Card>

            {/* Center 2x2 KPI Cards */}
            <div className="lg:col-span-4 grid grid-cols-2 gap-3">
              <MetricCard
                variant="hero"
                title="Period Sales"
                value={formatINR(totalSalesAmount)}
                subtitle={`${sales.length} invoices`}
                icon={<ShoppingCart className="h-3.5 w-3.5" />}
              />
              <MetricCard
                title="Purchases"
                value={formatINR(totalPurchasesAmount)}
                subtitle={`${purchases.length} orders`}
                icon={<Boxes className="h-3.5 w-3.5" />}
              />
              <MetricCard
                title="Gross Profit"
                value={formatINR(grossProfit)}
                subtitle={hasPermission('reports.financial') ? `Net ${formatINR(netProfit)}` : 'Period margin'}
                icon={<TrendingUp className="h-3.5 w-3.5" />}
              />
              <MetricCard
                title="Outstanding"
                value={formatINR(outstandingReceivables)}
                subtitle="Receivable"
                icon={<IndianRupee className="h-3.5 w-3.5" />}
              />
            </div>

            {/* Right Card: Stacked Bar Chart */}
            <Card className="lg:col-span-4 flex flex-col">
              <CardHeader className="pb-1">
                <div>
                  <CardTitle>Sales & Profit</CardTitle>
                  <p className="text-xs text-gray-500">Revenue vs gross profit by day</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-gray-500">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#111827]" /> Revenue
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#f95b2b]" /> Profit
                  </span>
                </div>
              </CardHeader>
              <CardContent className="flex-1 pt-2">
                {chartData.length === 0 ? (
                  <EmptyState
                    icon={Package}
                    title="No sales in period"
                    description="Record a sale in POS to see revenue and profit trends."
                  />
                ) : (
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} barSize={18}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} width={48} />
                        <Tooltip
                          formatter={(val: unknown) => formatINR(Number(val))}
                          contentStyle={{ borderRadius: 12, border: '1px solid #e5e7eb', fontSize: 12 }}
                        />
                        <Bar dataKey="revenue" stackId="a" fill="#111827" radius={[0, 0, 6, 6]} />
                        <Bar dataKey="profit" stackId="a" fill="#f95b2b" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Row 2: Expense Budget + Recent Activities */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-4 p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900">Operating Expense Limit</h3>
                <span className="text-xs font-medium text-gray-500">{budgetPct}% used</span>
              </div>
              <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-hatched-neutral">
                <div
                  className="h-full rounded-full bg-[#f95b2b] transition-all"
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-gray-900 tabular-nums">
                  {formatINR(totalExpenses)} <span className="font-normal text-gray-500">spent out of</span>
                </span>
                <span className="font-medium text-gray-700 tabular-nums">{formatINR(monthlyBudget)}</span>
              </div>

              <div className="mt-6 border-t border-gray-100 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500">Low-Stock Alerts</span>
                  <Link to="/inventory" className="text-xs font-medium text-[#f95b2b] hover:underline">
                    View all
                  </Link>
                </div>
                <div className="mt-2.5 space-y-2">
                  {products
                    .filter((p) => p.current_quantity <= p.min_stock_quantity)
                    .slice(0, 3)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 truncate">{p.name}</p>
                          <p className="text-[11px] text-gray-500">{p.sku}</p>
                        </div>
                        <StatusBadge
                          label={p.current_quantity === 0 ? 'Out' : `${p.current_quantity} left`}
                          tone={p.current_quantity === 0 ? 'danger' : 'warning'}
                        />
                      </div>
                    ))}
                  {products.filter((p) => p.current_quantity <= p.min_stock_quantity).length === 0 && (
                    <p className="text-xs text-gray-500 py-2">All active products are well stocked.</p>
                  )}
                </div>
              </div>
            </Card>

            {/* Recent Activities Table */}
            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>Recent Activities</CardTitle>
                <div className="relative w-56">
                  <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={activitySearch}
                    onChange={(e) => setActivitySearch(e.target.value)}
                    placeholder="Search order or customer..."
                    className="h-8 w-full rounded-full border border-gray-200 bg-gray-50/60 pl-8 pr-3 text-xs focus:bg-white focus:outline-none"
                  />
                </div>
              </CardHeader>
              <CardContent>
                {recentActivities.length === 0 ? (
                  <EmptyState
                    title="No recent sales"
                    description="Confirmed sales and invoices will appear here."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-gray-100 text-gray-500">
                          <th className="py-2.5 font-medium">Order ID</th>
                          <th className="py-2.5 font-medium">Activity</th>
                          <th className="py-2.5 font-medium">Amount</th>
                          <th className="py-2.5 font-medium">Status</th>
                          <th className="py-2.5 font-medium text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {recentActivities.map((row) => (
                          <tr key={row.id} className="hover:bg-gray-50/70">
                            <td className="py-3 font-medium text-gray-900">{row.ref}</td>
                            <td className="py-3 text-gray-700">{row.activity}</td>
                            <td className="py-3 font-semibold text-gray-900 tabular-nums">
                              {formatINR(row.amount)}
                            </td>
                            <td className="py-3">
                              <StatusBadge
                                label={row.status.replace('_', ' ')}
                                tone={
                                  row.status === 'paid'
                                    ? 'success'
                                    : row.status === 'partially_paid'
                                      ? 'warning'
                                      : row.status === 'refunded'
                                        ? 'neutral'
                                        : 'danger'
                                }
                              />
                            </td>
                            <td className="py-3 text-right text-gray-500">
                              {formatDateTimeIN(row.date)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
