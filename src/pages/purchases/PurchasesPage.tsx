import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PackagePlus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import {
  cancelPurchase,
  createPurchaseOrder,
  listPurchases,
  receivePurchaseStock,
} from '@/services/purchases.service'
import { listSuppliers } from '@/services/parties.service'
import { listProducts } from '@/services/products.service'
import { formatDateIN, formatINR } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { PaymentMethod, Purchase, PurchaseStatus } from '@/types/database'

export function PurchasesPage() {
  const { hasPermission } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const canWrite = hasPermission('purchases.write')

  const [statusFilter, setStatusFilter] = React.useState<PurchaseStatus | 'all'>('all')
  const [createOpen, setCreateOpen] = React.useState(false)
  const [receivingPO, setReceivingPO] = React.useState<Purchase | null>(null)

  // Create PO state
  const [supplierId, setSupplierId] = React.useState('')
  const [poItems, setPoItems] = React.useState<
    Array<{ product_id: string; ordered_quantity: number; unit_cost: number; tax_rate: number }>
  >([])
  const [discountAmount, setDiscountAmount] = React.useState(0)
  const [additionalCharges, setAdditionalCharges] = React.useState(0)
  const [paidAmount, setPaidAmount] = React.useState(0)
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('bank_transfer')

  // Receive Stock state
  const [receiveQtys, setReceiveQtys] = React.useState<Record<string, number>>({})
  const [recvPayment, setRecvPayment] = React.useState(0)
  const [recvMethod, setRecvMethod] = React.useState<PaymentMethod>('bank_transfer')

  const { data: purchases = [], isLoading } = useQuery({
    queryKey: ['purchases', statusFilter],
    queryFn: () => listPurchases(statusFilter),
  })

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => listSuppliers('', false),
  })

  const { data: productsData } = useQuery({
    queryKey: ['products-select'],
    queryFn: () => listProducts({ pageSize: 200 }),
  })
  const products = productsData?.items ?? []

  const addPoRow = () => {
    if (products.length === 0) return
    const first = products[0]
    setPoItems((prev) => [
      ...prev,
      { product_id: first.id, ordered_quantity: 1, unit_cost: first.purchase_price, tax_rate: first.tax_rate },
    ])
  }

  const createMut = useMutation({
    mutationFn: () =>
      createPurchaseOrder({
        supplier_id: supplierId,
        status: 'ordered',
        discount_amount: discountAmount,
        additional_charges: additionalCharges,
        paid_amount: paidAmount,
        payment_method: paymentMethod,
        items: poItems.map((it) => ({ ...it, discount_amount: 0 })),
      }),
    onSuccess: () => {
      toast({ title: 'Purchase order created', variant: 'success' })
      setCreateOpen(false)
      setPoItems([])
      setSupplierId('')
      qc.invalidateQueries({ queryKey: ['purchases'] })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  const receiveMut = useMutation({
    mutationFn: () =>
      receivePurchaseStock({
        purchaseId: receivingPO!.id,
        items: Object.entries(receiveQtys).map(([purchase_item_id, receive_qty]) => ({
          purchase_item_id,
          receive_qty,
        })),
        paymentAmount: recvPayment,
        paymentMethod: recvMethod,
      }),
    onSuccess: () => {
      toast({ title: 'Stock received & inventory updated', variant: 'success' })
      setReceivingPO(null)
      qc.invalidateQueries({ queryKey: ['purchases'] })
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['inventory-alerts'] })
    },
    onError: (err: Error) => toast({ title: 'Receive failed', description: err.message, variant: 'error' }),
  })

  const cancelMut = useMutation({
    mutationFn: cancelPurchase,
    onSuccess: () => {
      toast({ title: 'Purchase cancelled', variant: 'info' })
      qc.invalidateQueries({ queryKey: ['purchases'] })
    },
  })

  const openReceive = (po: Purchase) => {
    setReceivingPO(po)
    const initial: Record<string, number> = {}
    for (const item of po.items ?? []) {
      initial[item.id] = Math.max(item.ordered_quantity - item.received_quantity, 0)
    }
    setReceiveQtys(initial)
    setRecvPayment(0)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Purchases"
        subtitle="Create supplier purchase orders, receive partial deliveries, and track balances."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Purchases' }]}
        actions={
          canWrite && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Purchase Order
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex items-center justify-between">
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PurchaseStatus | 'all')}
              className="w-48 rounded-full text-xs"
            >
              <option value="all">All statuses</option>
              <option value="ordered">Ordered</option>
              <option value="partially_received">Partially Received</option>
              <option value="received">Received</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>

          {isLoading ? (
            <LoadingState />
          ) : purchases.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No purchase orders"
              description="Create a purchase order to restock furniture from your suppliers."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-3 font-medium">PO Number</th>
                    <th className="py-3 font-medium">Supplier</th>
                    <th className="py-3 font-medium">Date</th>
                    <th className="py-3 font-medium">Total</th>
                    <th className="py-3 font-medium">Paid</th>
                    <th className="py-3 font-medium">Balance</th>
                    <th className="py-3 font-medium">Status</th>
                    {canWrite && <th className="py-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {purchases.map((po) => {
                    const balance = Math.max(Number(po.total_amount) - Number(po.paid_amount), 0)
                    return (
                      <tr key={po.id} className="hover:bg-gray-50/70">
                        <td className="py-3 font-medium text-gray-900">{po.purchase_number}</td>
                        <td className="py-3 text-gray-700">{po.supplier?.name ?? '—'}</td>
                        <td className="py-3 text-gray-500">{formatDateIN(po.purchase_date)}</td>
                        <td className="py-3 font-semibold tabular-nums">{formatINR(po.total_amount)}</td>
                        <td className="py-3 tabular-nums text-emerald-700">{formatINR(po.paid_amount)}</td>
                        <td className="py-3 tabular-nums text-amber-700">{formatINR(balance)}</td>
                        <td className="py-3">
                          <StatusBadge
                            label={po.status.replace('_', ' ')}
                            tone={
                              po.status === 'received'
                                ? 'success'
                                : po.status === 'partially_received'
                                  ? 'warning'
                                  : po.status === 'cancelled'
                                    ? 'danger'
                                    : 'info'
                            }
                          />
                        </td>
                        {canWrite && (
                          <td className="py-3 text-right space-x-1">
                            {(po.status === 'ordered' || po.status === 'partially_received') && (
                              <Button size="sm" variant="outline" onClick={() => openReceive(po)}>
                                <PackagePlus className="h-3.5 w-3.5" />
                                Receive
                              </Button>
                            )}
                            {po.status === 'ordered' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => cancelMut.mutate(po.id)}
                              >
                                Cancel
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Purchase Order Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen} title="New Purchase Order" maxWidthClass="max-w-2xl">
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-gray-700">Supplier *</label>
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Select supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-gray-700">Order Items</span>
              <Button type="button" size="sm" variant="outline" onClick={addPoRow}>
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
            {poItems.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center rounded-xl border border-gray-100 p-2">
                <div className="col-span-5">
                  <Select
                    value={row.product_id}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value)
                      setPoItems((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? {
                                ...x,
                                product_id: e.target.value,
                                unit_cost: prod?.purchase_price ?? x.unit_cost,
                                tax_rate: prod?.tax_rate ?? x.tax_rate,
                              }
                            : x
                        )
                      )
                    }}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-2">
                  <Input
                    type="number"
                    min={1}
                    value={row.ordered_quantity}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, ordered_quantity: Number(e.target.value) } : x
                        )
                      )
                    }
                    placeholder="Qty"
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    value={row.unit_cost}
                    onChange={(e) =>
                      setPoItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, unit_cost: Number(e.target.value) } : x))
                      )
                    }
                    placeholder="Unit cost"
                  />
                </div>
                <div className="col-span-2 text-right">
                  <button
                    type="button"
                    onClick={() => setPoItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-medium text-gray-700">Discount (₹)</label>
              <Input type="number" value={discountAmount} onChange={(e) => setDiscountAmount(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-gray-700">Freight / Charges (₹)</label>
              <Input type="number" value={additionalCharges} onChange={(e) => setAdditionalCharges(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-gray-700">Advance Paid (₹)</label>
              <Input type="number" value={paidAmount} onChange={(e) => setPaidAmount(Number(e.target.value))} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-gray-700">Method</label>
              <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!supplierId || poItems.length === 0 || createMut.isPending}
              onClick={() => createMut.mutate()}
            >
              {createMut.isPending ? 'Saving...' : 'Create Purchase Order'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Receive Stock Dialog */}
      <Dialog
        open={Boolean(receivingPO)}
        onOpenChange={(o) => !o && setReceivingPO(null)}
        title={`Receive Stock — ${receivingPO?.purchase_number ?? ''}`}
        maxWidthClass="max-w-xl"
      >
        {receivingPO && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              {(receivingPO.items ?? []).map((item) => {
                const remaining = item.ordered_quantity - item.received_quantity
                return (
                  <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-2.5">
                    <div>
                      <p className="font-medium text-gray-900">{item.product?.name}</p>
                      <p className="text-[11px] text-gray-500">
                        Ordered: {item.ordered_quantity} • Received: {item.received_quantity} • Remaining: {remaining}
                      </p>
                    </div>
                    <Input
                      type="number"
                      min={0}
                      max={remaining}
                      className="w-24"
                      value={receiveQtys[item.id] ?? 0}
                      onChange={(e) =>
                        setReceiveQtys((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                      }
                    />
                  </div>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-medium text-gray-700">Payment Amount (₹)</label>
                <Input type="number" min={0} value={recvPayment} onChange={(e) => setRecvPayment(Number(e.target.value))} />
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Payment Method</label>
                <Select value={recvMethod} onChange={(e) => setRecvMethod(e.target.value as PaymentMethod)}>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                </Select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReceivingPO(null)}>
                Cancel
              </Button>
              <Button onClick={() => receiveMut.mutate()} disabled={receiveMut.isPending}>
                {receiveMut.isPending ? 'Receiving...' : 'Confirm Receipt & Update Stock'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
