import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Minus, Plus, Search, ShoppingCart, Trash2, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import { listCategories, listProducts } from '@/services/products.service'
import { listCustomers } from '@/services/parties.service'
import { confirmSale } from '@/services/sales.service'
import { formatINR } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { PaymentMethod, Product } from '@/types/database'

interface CartItem {
  product: Product
  quantity: number
  discount: number
}

export function SalesPosPage() {
  const { shopSettings } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()

  const [search, setSearch] = React.useState('')
  const [categoryId, setCategoryId] = React.useState('')
  const [cart, setCart] = React.useState<CartItem[]>([])
  const [customerId, setCustomerId] = React.useState<string>('')
  const [cartDiscount, setCartDiscount] = React.useState<number>(0)
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('upi')
  const [amountPaid, setAmountPaid] = React.useState<string>('')
  const [notes, setNotes] = React.useState('')

  const { data: productsData, isLoading } = useQuery({
    queryKey: ['pos-products', search, categoryId],
    queryFn: () =>
      listProducts({ search, categoryId: categoryId || undefined, status: 'active', pageSize: 60 }),
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => listCategories(false),
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => listCustomers(''),
  })

  const gstEnabled = shopSettings?.gst_enabled ?? true

  const addToCart = (product: Product) => {
    if (product.current_quantity <= 0) {
      toast({ title: 'Out of stock', description: `${product.name} has 0 units available.`, variant: 'error' })
      return
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id)
      if (existing) {
        if (existing.quantity + 1 > product.current_quantity) {
          toast({ title: 'Stock limit reached', description: `Only ${product.current_quantity} available.`, variant: 'error' })
          return prev
        }
        return prev.map((c) => (c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c))
      }
      return [...prev, { product, quantity: 1, discount: 0 }]
    })
  }

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c
          const next = c.quantity + delta
          if (next <= 0) return null
          if (next > c.product.current_quantity) {
            toast({ title: 'Insufficient stock', variant: 'error' })
            return c
          }
          return { ...c, quantity: next }
        })
        .filter(Boolean) as CartItem[]
    )
  }

  const totals = React.useMemo(() => {
    let subtotal = 0
    let tax = 0
    for (const item of cart) {
      const base = Math.max(item.product.selling_price * item.quantity - item.discount, 0)
      const itemTax = gstEnabled ? Number(((base * item.product.tax_rate) / 100).toFixed(2)) : 0
      subtotal += base
      tax += itemTax
    }
    const grandTotal = Math.max(subtotal - cartDiscount + tax, 0)
    return { subtotal, tax, grandTotal }
  }, [cart, cartDiscount, gstEnabled])

  const effectivePaid = amountPaid === '' ? totals.grandTotal : Math.max(Number(amountPaid) || 0, 0)

  const checkoutMut = useMutation({
    mutationFn: () =>
      confirmSale({
        customerId: customerId || null,
        items: cart.map((c) => ({
          product_id: c.product.id,
          quantity: c.quantity,
          discount_amount: c.discount,
        })),
        discountAmount: cartDiscount,
        paymentMethod,
        amountPaid: effectivePaid,
        notes: notes || undefined,
      }),
    onSuccess: (res) => {
      toast({
        title: `Sale ${res.sale_number} confirmed!`,
        description: `Invoice ${res.invoice_number} generated (${formatINR(res.total_amount)}).`,
        variant: 'success',
      })
      setCart([])
      setCartDiscount(0)
      setAmountPaid('')
      setNotes('')
      qc.invalidateQueries({ queryKey: ['pos-products'] })
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['sales'] })
      qc.invalidateQueries({ queryKey: ['invoices'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/invoices')
    },
    onError: (err: Error) => {
      toast({ title: 'Checkout failed', description: err.message, variant: 'error' })
    },
  })

  const products = productsData?.items ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        title="Point of Sale (POS)"
        subtitle="Select furniture items, apply discounts, and generate GST invoices atomically."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Sales (POS)' }]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Product Catalog */}
        <div className="lg:col-span-7 space-y-3">
          <Card className="p-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search product or SKU..."
                  className="pl-9 rounded-full"
                />
              </div>
              <Select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="sm:w-44 rounded-full text-xs"
              >
                <option value="">All categories</option>
                {categories
                  .filter((c) => !c.parent_id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </Select>
            </div>
          </Card>

          {isLoading ? (
            <LoadingState />
          ) : products.length === 0 ? (
            <EmptyState title="No active products" description="Add products to start selling." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  disabled={p.current_quantity <= 0}
                  className="group text-left rounded-2xl border border-gray-200/80 bg-white p-3.5 transition-all hover:border-gray-300 hover:shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-[10px] text-gray-400">{p.sku}</span>
                    <StatusBadge
                      label={p.current_quantity === 0 ? 'Out' : `${p.current_quantity} in stock`}
                      tone={p.current_quantity === 0 ? 'danger' : p.current_quantity <= p.min_stock_quantity ? 'warning' : 'success'}
                    />
                  </div>
                  <p className="mt-2 text-sm font-medium text-gray-900 line-clamp-1">{p.name}</p>
                  <p className="mt-0.5 text-[11px] text-gray-500 line-clamp-1">
                    {p.material || p.category?.name || 'Furniture'}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm font-bold text-gray-900 tabular-nums">
                      {formatINR(p.selling_price)}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 group-hover:bg-[#111827] group-hover:text-white transition-colors">
                      + Add
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Cart & Checkout */}
        <Card className="lg:col-span-5 flex flex-col self-start sticky top-21">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-gray-700" />
                <h3 className="text-sm font-semibold text-gray-900">Current Order</h3>
              </div>
              <span className="text-xs text-gray-500">{cart.length} items</span>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Customer</label>
              <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Walk-in Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </Select>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2">
              {cart.length === 0 ? (
                <p className="py-8 text-center text-xs text-gray-400">
                  Click products on the left to add them to the bill.
                </p>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50/60 p-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-900 truncate">{item.product.name}</p>
                      <p className="text-[11px] text-gray-500 tabular-nums">
                        {formatINR(item.product.selling_price)} × {item.quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 bg-white hover:bg-gray-100 cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center font-semibold tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, 1)}
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-gray-200 bg-white hover:bg-gray-100 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCart((prev) => prev.filter((c) => c.product.id !== item.product.id))
                        }
                        className="ml-1 p-1 text-gray-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="mb-1 block font-medium text-gray-700">Order Discount (₹)</label>
                <Input
                  type="number"
                  min={0}
                  value={cartDiscount}
                  onChange={(e) => setCartDiscount(Math.max(Number(e.target.value) || 0, 0))}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Payment Method</label>
                <Select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="other">Other</option>
                </Select>
              </div>
            </div>

            <div className="text-xs">
              <label className="mb-1 block font-medium text-gray-700">
                Amount Paid (₹) — leave blank for full payment
              </label>
              <Input
                type="number"
                min={0}
                placeholder={String(totals.grandTotal)}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
              />
            </div>

            <div className="space-y-1.5 border-t border-gray-100 pt-3 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Discount</span>
                <span className="tabular-nums">-{formatINR(cartDiscount)}</span>
              </div>
              {gstEnabled && (
                <div className="flex justify-between text-gray-600">
                  <span>GST (Estimated)</span>
                  <span className="tabular-nums">{formatINR(totals.tax)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-100 pt-2 text-sm font-bold text-gray-900">
                <span>Grand Total</span>
                <span className="tabular-nums">{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            <Button
              variant="coral"
              size="lg"
              className="w-full"
              disabled={cart.length === 0 || checkoutMut.isPending}
              onClick={() => checkoutMut.mutate()}
            >
              <CheckCircle2 className="h-4 w-4" />
              {checkoutMut.isPending ? 'Confirming Sale...' : `Confirm Sale • ${formatINR(totals.grandTotal)}`}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
