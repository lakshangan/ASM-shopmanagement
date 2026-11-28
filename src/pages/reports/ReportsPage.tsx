import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Download, TrendingUp } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { exportToCsv } from '@/lib/csv'
import { formatINR, formatNumberIN } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { MetricCard } from '@/components/common/MetricCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LoadingState } from '@/components/common/StateViews'
import type { Expense, Product, Purchase, Sale } from '@/types/database'

export function ReportsPage() {
  const { hasPermission } = useAuth()
  const canFinancial = hasPermission('reports.financial')

  const [fromDate, setFromDate] = React.useState(() => {
    const d = new Date()
    d.setDate(1)
    return d.toISOString().slice(0, 10)
  })
  const [toDate, setToDate] = React.useState(() => new Date().toISOString().slice(0, 10))

  const { data, isLoading } = useQuery({
    queryKey: ['reports', fromDate, toDate],
    queryFn: async () => {
      const [salesRes, purchasesRes, expensesRes, productsRes] = await Promise.all([
        supabase
          .from('sales')
          .select('*, items:sale_items(*, product:products(id,name,sku,category_id))')
          .gte('sale_date', `${fromDate}T00:00:00`)
          .lte('sale_date', `${toDate}T23:59:59`),
        supabase
          .from('purchases')
          .select('*')
          .gte('purchase_date', `${fromDate}T00:00:00`)
          .lte('purchase_date', `${toDate}T23:59:59`),
        supabase
          .from('expenses')
          .select('*')
          .gte('expense_date', fromDate)
          .lte('expense_date', toDate),
        supabase
          .from('products')
          .select('id,name,sku,current_quantity,purchase_price,selling_price,min_stock_quantity')
          .eq('status', 'active'),
      ])

      return {
        sales: (salesRes.data ?? []) as Sale[],
        purchases: (purchasesRes.data ?? []) as Purchase[],
        expenses: (expensesRes.data ?? []) as Expense[],
        products: (productsRes.data ?? []) as Product[],
      }
    },
  })

  const sales = data?.sales ?? []
  const purchases = data?.purchases ?? []
  const expenses = data?.expenses ?? []
  const products = data?.products ?? []

  const salesRevenue = sales.reduce((s, x) => s + Number(x.total_amount), 0)
  const cogs = sales.reduce(
    (s, sale) =>
      s +
      (sale.items ?? []).reduce(
        (is, it) => is + Number(it.cost_price_snapshot) * Number(it.quantity),
        0
      ),
    0
  )
  const grossProfit = salesRevenue - cogs
  const operatingExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0)
  const netProfit = grossProfit - operatingExpenses
  const grossMarginPct = salesRevenue > 0 ? ((grossProfit / salesRevenue) * 100).toFixed(1) : '0.0'

  const productStats = React.useMemo(() => {
    const map = new Map<string, { name: string; sku: string; qty: number; revenue: number; profit: number }>()
    for (const s of sales) {
      for (const it of s.items ?? []) {
        const key = it.product_id
        const prev = map.get(key) ?? {
          name: it.product?.name ?? 'Product',
          sku: it.product?.sku ?? '',
          qty: 0,
          revenue: 0,
          profit: 0,
        }
        prev.qty += it.quantity
        prev.revenue += Number(it.line_total)
        prev.profit += Number(it.line_total) - Number(it.cost_price_snapshot) * it.quantity
        map.set(key, prev)
      }
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty)
  }, [sales])

  const inventoryValuation = products.reduce(
    (s, p) => s + Number(p.purchase_price) * Number(p.current_quantity),
    0
  )

  const exportPnL = () => {
    exportToCsv(`pnl-report-${fromDate}-to-${toDate}`, [
      { Metric: 'Sales Revenue', Amount: salesRevenue },
      { Metric: 'Cost of Goods Sold (COGS)', Amount: cogs },
      { Metric: 'Gross Profit', Amount: grossProfit },
      { Metric: 'Operating Expenses', Amount: operatingExpenses },
      { Metric: 'Net Profit', Amount: netProfit },
      { Metric: 'Inventory Valuation', Amount: inventoryValuation },
    ])
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Business Insights"
        subtitle="Real-time profit & loss, product velocity, and inventory valuation."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Reports & Insights' }]}
        actions={
          <Button variant="outline" onClick={exportPnL} disabled={isLoading}>
            <Download className="h-4 w-4" />
            Export P&L CSV
          </Button>
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="font-medium text-gray-700">Period:</span>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
          <span className="text-gray-400">to</span>
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
        </div>
      </Card>

      {isLoading ? (
        <LoadingState />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              variant="hero"
              title="Sales Revenue"
              value={formatINR(salesRevenue)}
              subtitle={`${sales.length} sales`}
              icon={<BarChart3 className="h-3.5 w-3.5" />}
            />
            {canFinancial && (
              <>
                <MetricCard
                  title="Gross Profit"
                  value={formatINR(grossProfit)}
                  subtitle={`Margin: ${grossMarginPct}%`}
                  icon={<TrendingUp className="h-3.5 w-3.5" />}
                />
                <MetricCard
                  title="Operating Expenses"
                  value={formatINR(operatingExpenses)}
                  subtitle={`${expenses.length} entries`}
                />
                <MetricCard
                  title="Net Profit"
                  value={formatINR(netProfit)}
                  subtitle="Gross Profit − Expenses"
                />
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Best-Selling & Most Profitable Products</CardTitle>
              </CardHeader>
              <CardContent>
                {productStats.length === 0 ? (
                  <p className="py-6 text-center text-xs text-gray-500">No product sales in this period.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-gray-100 text-gray-500">
                          <th className="py-2 font-medium">Product</th>
                          <th className="py-2 font-medium text-right">Units</th>
                          <th className="py-2 font-medium text-right">Revenue</th>
                          {canFinancial && <th className="py-2 font-medium text-right">Profit</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {productStats.slice(0, 10).map((ps) => (
                          <tr key={ps.sku}>
                            <td className="py-2.5 font-medium text-gray-900">
                              {ps.name} <span className="text-gray-400">({ps.sku})</span>
                            </td>
                            <td className="py-2.5 text-right tabular-nums">{ps.qty}</td>
                            <td className="py-2.5 text-right tabular-nums">{formatINR(ps.revenue)}</td>
                            {canFinancial && (
                              <td className="py-2.5 text-right font-semibold tabular-nums text-emerald-700">
                                {formatINR(ps.profit)}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Financial & Inventory Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex justify-between rounded-xl bg-gray-50 p-3">
                  <span className="text-gray-600">Current Inventory Valuation (Cost)</span>
                  <span className="font-semibold tabular-nums">{formatINR(inventoryValuation)}</span>
                </div>
                <div className="flex justify-between rounded-xl bg-gray-50 p-3">
                  <span className="text-gray-600">Total Purchases in Period</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(purchases.reduce((s, p) => s + Number(p.total_amount), 0))}
                  </span>
                </div>
                <div className="flex justify-between rounded-xl bg-gray-50 p-3">
                  <span className="text-gray-600">Active SKUs in Catalog</span>
                  <span className="font-semibold tabular-nums">{formatNumberIN(products.length)}</span>
                </div>
                {canFinancial && (
                  <div className="flex justify-between rounded-xl bg-gray-50 p-3">
                    <span className="text-gray-600">Cost of Goods Sold (COGS)</span>
                    <span className="font-semibold tabular-nums">{formatINR(cogs)}</span>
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
