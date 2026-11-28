import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowUpDown, Boxes, PackageCheck, AlertTriangle } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import { adjustStock, getInventoryAlerts, listStockMovements } from '@/services/inventory.service'
import { listProducts } from '@/services/products.service'
import { stockAdjustmentSchema } from '@/schemas'
import { formatDateTimeIN, formatINR, formatNumberIN } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { MetricCard } from '@/components/common/MetricCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/ui/badge'
import { Pagination } from '@/components/common/Pagination'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { StockMovementType } from '@/types/database'

type AdjustForm = z.infer<typeof stockAdjustmentSchema>

export function InventoryPage() {
  const { hasPermission } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const canAdjust = hasPermission('inventory.adjust')

  const [tab, setTab] = React.useState<'alerts' | 'ledger'>('alerts')
  const [movementFilter, setMovementFilter] = React.useState<StockMovementType | 'all'>('all')
  const [page, setPage] = React.useState(1)
  const [adjustOpen, setAdjustOpen] = React.useState(false)

  const { data: alerts, isLoading: alertsLoading } = useQuery({
    queryKey: ['inventory-alerts'],
    queryFn: getInventoryAlerts,
  })

  const { data: ledger, isLoading: ledgerLoading } = useQuery({
    queryKey: ['stock-movements', movementFilter, page],
    queryFn: () => listStockMovements({ movementType: movementFilter, page, pageSize: 20 }),
  })

  const { data: allProducts } = useQuery({
    queryKey: ['products-select'],
    queryFn: () => listProducts({ pageSize: 200 }),
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<AdjustForm>({
    resolver: zodResolver(stockAdjustmentSchema) as never,
    defaultValues: { movement_type: 'adjustment', quantity_change: 1, reason: '' },
  })

  const adjustMut = useMutation({
    mutationFn: (v: AdjustForm) =>
      adjustStock({
        productId: v.product_id,
        movementType: v.movement_type,
        quantityChange: v.quantity_change,
        reason: v.reason,
      }),
    onSuccess: () => {
      toast({ title: 'Stock updated atomically', variant: 'success' })
      setAdjustOpen(false)
      reset()
      qc.invalidateQueries({ queryKey: ['inventory-alerts'] })
      qc.invalidateQueries({ queryKey: ['stock-movements'] })
      qc.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (err: Error) => toast({ title: 'Adjustment failed', description: err.message, variant: 'error' }),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inventory"
        subtitle="Real-time stock valuation, low-stock alerts, and append-only movement ledger."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Inventory' }]}
        actions={
          canAdjust && (
            <Button onClick={() => setAdjustOpen(true)}>
              <ArrowUpDown className="h-4 w-4" />
              Adjust Stock
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          variant="hero"
          title="Inventory Valuation"
          value={formatINR(alerts?.totalValuation ?? 0)}
          subtitle="At purchase cost"
          icon={<Boxes className="h-3.5 w-3.5" />}
        />
        <MetricCard
          title="Total Stock Units"
          value={formatNumberIN(alerts?.totalUnits ?? 0)}
          subtitle="Active showroom items"
          icon={<PackageCheck className="h-3.5 w-3.5" />}
        />
        <MetricCard
          title="Low-Stock Alerts"
          value={String(alerts?.lowStock.length ?? 0)}
          subtitle="At or below minimum"
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
        />
        <MetricCard
          title="Out of Stock"
          value={String(alerts?.outOfStock.length ?? 0)}
          subtitle="Immediate reorder"
          icon={<AlertTriangle className="h-3.5 w-3.5" />}
        />
      </div>

      {/* Segmented Tab Switch */}
      <div className="inline-flex rounded-full bg-white p-1 border border-gray-200/80">
        <button
          type="button"
          onClick={() => setTab('alerts')}
          className={`rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer ${
            tab === 'alerts' ? 'bg-[#111827] text-white' : 'text-gray-600'
          }`}
        >
          Stock Alerts ({(alerts?.outOfStock.length ?? 0) + (alerts?.lowStock.length ?? 0)})
        </button>
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={`rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer ${
            tab === 'ledger' ? 'bg-[#111827] text-white' : 'text-gray-600'
          }`}
        >
          Movement Ledger
        </button>
      </div>

      {tab === 'alerts' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Out of Stock & Low Stock</CardTitle>
            </CardHeader>
            <CardContent>
              {alertsLoading ? (
                <LoadingState />
              ) : (alerts?.outOfStock.length ?? 0) + (alerts?.lowStock.length ?? 0) === 0 ? (
                <EmptyState title="Healthy stock levels" description="No products are below their minimum threshold." />
              ) : (
                <div className="space-y-2">
                  {[...(alerts?.outOfStock ?? []), ...(alerts?.lowStock ?? [])].map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-gray-900">{p.name}</p>
                        <p className="text-[11px] text-gray-500">
                          {p.sku} • Min threshold: {p.min_stock_quantity}
                        </p>
                      </div>
                      <StatusBadge
                        label={p.current_quantity === 0 ? 'Out of stock' : `${p.current_quantity} left`}
                        tone={p.current_quantity === 0 ? 'danger' : 'warning'}
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Excess Inventory (5x+ Minimum)</CardTitle>
            </CardHeader>
            <CardContent>
              {alertsLoading ? (
                <LoadingState />
              ) : (alerts?.excessStock.length ?? 0) === 0 ? (
                <EmptyState title="No excess inventory" description="Stock quantities are balanced." />
              ) : (
                <div className="space-y-2">
                  {alerts!.excessStock.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium text-gray-900">{p.name}</p>
                        <p className="text-[11px] text-gray-500">{p.sku}</p>
                      </div>
                      <StatusBadge label={`${p.current_quantity} units`} tone="info" />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Stock Movement Ledger</CardTitle>
            <Select
              value={movementFilter}
              onChange={(e) => {
                setMovementFilter(e.target.value as StockMovementType | 'all')
                setPage(1)
              }}
              className="w-44 rounded-full text-xs"
            >
              <option value="all">All movements</option>
              <option value="opening">Opening stock</option>
              <option value="purchase_received">Purchase received</option>
              <option value="sale">Sale</option>
              <option value="adjustment">Adjustment</option>
              <option value="damaged">Damaged</option>
              <option value="customer_return">Customer return</option>
              <option value="supplier_return">Supplier return</option>
            </Select>
          </CardHeader>
          <CardContent>
            {ledgerLoading ? (
              <LoadingState />
            ) : (ledger?.items.length ?? 0) === 0 ? (
              <EmptyState title="No stock movements yet" description="Sales, purchases, and adjustments appear here." />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-100 text-gray-500">
                        <th className="py-3 font-medium">Product</th>
                        <th className="py-3 font-medium">Type</th>
                        <th className="py-3 font-medium">Change</th>
                        <th className="py-3 font-medium">Prev → New</th>
                        <th className="py-3 font-medium">Reason</th>
                        <th className="py-3 font-medium">By</th>
                        <th className="py-3 font-medium text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {ledger!.items.map((m) => (
                        <tr key={m.id} className="hover:bg-gray-50/70">
                          <td className="py-3">
                            <p className="font-medium text-gray-900">{m.product?.name ?? '—'}</p>
                            <p className="text-[11px] text-gray-500">{m.product?.sku}</p>
                          </td>
                          <td className="py-3 capitalize">{m.movement_type.replace('_', ' ')}</td>
                          <td className="py-3 font-semibold tabular-nums">
                            <span className={m.quantity_change > 0 ? 'text-emerald-600' : 'text-red-600'}>
                              {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                            </span>
                          </td>
                          <td className="py-3 tabular-nums text-gray-600">
                            {m.previous_stock} → {m.new_stock}
                          </td>
                          <td className="py-3 text-gray-600 max-w-xs truncate">{m.reason || '—'}</td>
                          <td className="py-3 text-gray-600">{m.actor?.full_name || 'System'}</td>
                          <td className="py-3 text-right text-gray-500">{formatDateTimeIN(m.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} pageSize={20} total={ledger!.total} onPageChange={setPage} />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Adjust Stock Dialog */}
      <Dialog
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        title="Record Stock Adjustment"
        description="Creates an immutable stock movement record and updates current quantity atomically."
      >
        <form onSubmit={handleSubmit((v) => adjustMut.mutate(v))} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Product *</label>
            <Select {...register('product_id')}>
              <option value="">Select product</option>
              {(allProducts?.items ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Current: {p.current_quantity}
                </option>
              ))}
            </Select>
            {errors.product_id && <p className="mt-1 text-xs text-red-600">{errors.product_id.message}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Movement Type *</label>
              <Select {...register('movement_type')}>
                <option value="adjustment">Manual Adjustment</option>
                <option value="opening">Opening Stock</option>
                <option value="damaged">Damaged Stock (-)</option>
                <option value="supplier_return">Supplier Return (-)</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Quantity Change *</label>
              <Input type="number" placeholder="-2 or +5" {...register('quantity_change')} />
              {errors.quantity_change && (
                <p className="mt-1 text-xs text-red-600">{errors.quantity_change.message}</p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Reason *</label>
            <Input placeholder="e.g. Damaged corner during showroom display move" {...register('reason')} />
            {errors.reason && <p className="mt-1 text-xs text-red-600">{errors.reason.message}</p>}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={adjustMut.isPending}>
              {adjustMut.isPending ? 'Updating...' : 'Apply Adjustment'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
