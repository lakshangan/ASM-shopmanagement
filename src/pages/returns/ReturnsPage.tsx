import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RotateCcw } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import { listReturns, listSales, processReturn } from '@/services/sales.service'
import { formatDateTimeIN, formatINR } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { PaymentMethod, Sale } from '@/types/database'

export function ReturnsPage() {
  const { hasPermission } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const canWrite = hasPermission('returns.write')

  const [open, setOpen] = React.useState(false)
  const [selectedSaleId, setSelectedSaleId] = React.useState('')
  const [qtys, setQtys] = React.useState<Record<string, number>>({})
  const [reason, setReason] = React.useState('')
  const [refundMethod, setRefundMethod] = React.useState<PaymentMethod>('cash')
  const [restockItems, setRestockItems] = React.useState(true)

  const { data: returns = [], isLoading } = useQuery({
    queryKey: ['returns'],
    queryFn: listReturns,
  })

  const { data: sales = [] } = useQuery({
    queryKey: ['sales-for-return'],
    queryFn: () => listSales(50),
    enabled: open,
  })

  const selectedSale: Sale | undefined = sales.find((s) => s.id === selectedSaleId)

  const returnMut = useMutation({
    mutationFn: () =>
      processReturn({
        saleId: selectedSaleId,
        items: Object.entries(qtys)
          .filter(([, q]) => q > 0)
          .map(([sale_item_id, quantity]) => ({ sale_item_id, quantity })),
        reason,
        refundMethod,
        restockItems,
      }),
    onSuccess: (res) => {
      toast({
        title: `Return ${res.return_number} processed`,
        description: `Refunded ${formatINR(res.total_refund)}.`,
        variant: 'success',
      })
      setOpen(false)
      setSelectedSaleId('')
      setQtys({})
      setReason('')
      qc.invalidateQueries({ queryKey: ['returns'] })
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['sales'] })
    },
    onError: (err: Error) => toast({ title: 'Return failed', description: err.message, variant: 'error' }),
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Returns & Refunds"
        subtitle="Process full or partial returns linked to original sales and restore stock safely."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Returns' }]}
        actions={
          canWrite && (
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Process Return
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="pt-5">
          {isLoading ? (
            <LoadingState />
          ) : returns.length === 0 ? (
            <EmptyState
              icon={RotateCcw}
              title="No returns recorded"
              description="Customer returns and refunds will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-3 font-medium">Return #</th>
                    <th className="py-3 font-medium">Sale #</th>
                    <th className="py-3 font-medium">Customer</th>
                    <th className="py-3 font-medium">Type</th>
                    <th className="py-3 font-medium">Refund</th>
                    <th className="py-3 font-medium">Reason</th>
                    <th className="py-3 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {returns.map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50/70">
                      <td className="py-3 font-semibold text-gray-900">{r.return_number}</td>
                      <td className="py-3 text-gray-700">{r.sale?.sale_number ?? '—'}</td>
                      <td className="py-3 text-gray-700">{r.customer?.name || 'Walk-in'}</td>
                      <td className="py-3">
                        <StatusBadge label={r.return_type} tone="warning" />
                      </td>
                      <td className="py-3 font-semibold tabular-nums text-red-600">
                        {formatINR(r.total_refund_amount)}
                      </td>
                      <td className="py-3 text-gray-600 max-w-xs truncate">{r.reason}</td>
                      <td className="py-3 text-right text-gray-500">{formatDateTimeIN(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen} title="Process Customer Return" maxWidthClass="max-w-xl">
        <div className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-gray-700">Select Sale *</label>
            <Select
              value={selectedSaleId}
              onChange={(e) => {
                setSelectedSaleId(e.target.value)
                setQtys({})
              }}
            >
              <option value="">Choose a completed sale...</option>
              {sales
                .filter((s) => s.status !== 'returned' && s.status !== 'cancelled')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sale_number} — {s.customer?.name || 'Walk-in'} ({formatINR(s.total_amount)})
                  </option>
                ))}
            </Select>
          </div>

          {selectedSale && (
            <div className="space-y-2">
              <p className="font-medium text-gray-700">Items to Return</p>
              {(selectedSale.items ?? []).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 p-2.5"
                >
                  <div>
                    <p className="font-medium text-gray-900">{item.product?.name}</p>
                    <p className="text-[11px] text-gray-500">Sold qty: {item.quantity}</p>
                  </div>
                  <Input
                    type="number"
                    min={0}
                    max={item.quantity}
                    className="w-20"
                    value={qtys[item.id] ?? 0}
                    onChange={(e) =>
                      setQtys((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-gray-700">Refund Method</label>
              <Select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
              </Select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 font-medium text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restockItems}
                  onChange={(e) => setRestockItems(e.target.checked)}
                />
                Restore returned items to stock
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-gray-700">Return Reason *</label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Size mismatch in living room"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !selectedSaleId ||
                !reason.trim() ||
                Object.values(qtys).every((q) => !q || q <= 0) ||
                returnMut.isPending
              }
              onClick={() => returnMut.mutate()}
            >
              {returnMut.isPending ? 'Processing...' : 'Confirm Return & Refund'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
