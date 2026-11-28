import * as React from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText, Printer, Search } from 'lucide-react'
import { listInvoices } from '@/services/sales.service'
import { formatDateTimeIN, formatINR } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { Invoice } from '@/types/database'

export function InvoicesPage() {
  const [search, setSearch] = React.useState('')
  const [selected, setSelected] = React.useState<Invoice | null>(null)

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['invoices', search],
    queryFn: () => listInvoices(search),
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Invoices"
        subtitle="View, print, and download GST-compliant customer invoices."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Invoices' }]}
      />

      <Card className="no-print">
        <CardContent className="pt-5">
          <div className="mb-4 relative max-w-sm">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice number..."
              className="pl-9 rounded-full"
            />
          </div>

          {isLoading ? (
            <LoadingState />
          ) : invoices.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No invoices yet"
              description="Invoices are automatically generated when you confirm a sale in POS."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-3 font-medium">Invoice #</th>
                    <th className="py-3 font-medium">Customer</th>
                    <th className="py-3 font-medium">Date</th>
                    <th className="py-3 font-medium">Grand Total</th>
                    <th className="py-3 font-medium">Paid</th>
                    <th className="py-3 font-medium">Balance</th>
                    <th className="py-3 font-medium">Method</th>
                    <th className="py-3 font-medium text-right">Preview</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-gray-50/70">
                      <td className="py-3 font-semibold text-gray-900">{inv.invoice_number}</td>
                      <td className="py-3 text-gray-700">{inv.customer?.name || 'Walk-in Customer'}</td>
                      <td className="py-3 text-gray-500">{formatDateTimeIN(inv.issued_at)}</td>
                      <td className="py-3 font-semibold tabular-nums">{formatINR(inv.grand_total)}</td>
                      <td className="py-3 tabular-nums text-emerald-700">{formatINR(inv.amount_paid)}</td>
                      <td className="py-3 tabular-nums">
                        <StatusBadge
                          label={inv.outstanding_amount > 0 ? formatINR(inv.outstanding_amount) : 'Paid'}
                          tone={inv.outstanding_amount > 0 ? 'warning' : 'success'}
                        />
                      </td>
                      <td className="py-3 uppercase text-[11px] text-gray-600">{inv.payment_method}</td>
                      <td className="py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setSelected(inv)}>
                          View / Print
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Printable Invoice Modal */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(o) => !o && setSelected(null)}
        title={`Invoice ${selected?.invoice_number ?? ''}`}
        maxWidthClass="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-gray-200 pb-4">
              <div className="flex items-start gap-3">
                <img
                  src="/asm-logo.jpg"
                  alt="ASM Interiors"
                  className="h-11 w-11 rounded-xl object-cover border border-gray-200 shrink-0"
                />
                <div>
                  <h2 className="text-base font-bold text-gray-900">{selected.shop_snapshot.shop_name}</h2>
                  <p className="mt-0.5 text-gray-600">{selected.shop_snapshot.address}</p>
                  <p className="text-gray-600">
                    {selected.shop_snapshot.phone} • {selected.shop_snapshot.email}
                  </p>
                  {selected.gst_enabled && selected.gstin_snapshot && (
                    <p className="mt-1 font-mono text-[11px] text-gray-700">
                      GSTIN: {selected.gstin_snapshot}
                    </p>
                  )}
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-gray-900">{selected.invoice_number}</p>
                <p className="text-gray-500">{formatDateTimeIN(selected.issued_at)}</p>
                <p className="mt-1 font-medium text-gray-800">
                  Bill To: {selected.customer?.name || 'Walk-in Customer'}
                </p>
                {selected.customer?.phone && <p className="text-gray-500">{selected.customer.phone}</p>}
              </div>
            </div>

            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 font-medium text-right">Qty</th>
                  <th className="py-2 font-medium text-right">Unit Price</th>
                  <th className="py-2 font-medium text-right">Tax</th>
                  <th className="py-2 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(selected.sale?.items ?? []).map((it) => (
                  <tr key={it.id}>
                    <td className="py-2 font-medium text-gray-900">
                      {it.product?.name} <span className="text-gray-400">({it.product?.sku})</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">{it.quantity}</td>
                    <td className="py-2 text-right tabular-nums">{formatINR(it.unit_price)}</td>
                    <td className="py-2 text-right tabular-nums">{formatINR(it.tax_amount)}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatINR(it.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="ml-auto max-w-xs space-y-1.5 border-t border-gray-200 pt-3">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(selected.subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Discount</span>
                <span className="tabular-nums">-{formatINR(selected.discount_amount)}</span>
              </div>
              {selected.gst_enabled && (
                <>
                  <div className="flex justify-between text-gray-600">
                    <span>CGST</span>
                    <span className="tabular-nums">{formatINR(selected.tax_breakdown?.cgst ?? 0)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>SGST</span>
                    <span className="tabular-nums">{formatINR(selected.tax_breakdown?.sgst ?? 0)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-bold text-gray-900">
                <span>Grand Total</span>
                <span className="tabular-nums">{formatINR(selected.grand_total)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Amount Paid ({selected.payment_method.toUpperCase()})</span>
                <span className="tabular-nums">{formatINR(selected.amount_paid)}</span>
              </div>
              {selected.outstanding_amount > 0 && (
                <div className="flex justify-between text-amber-700 font-semibold">
                  <span>Outstanding</span>
                  <span className="tabular-nums">{formatINR(selected.outstanding_amount)}</span>
                </div>
              )}
            </div>

            <div className="no-print flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print / Save PDF
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
