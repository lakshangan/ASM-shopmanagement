import { supabase } from '@/lib/supabase'
import type { PaymentMethod, Purchase, PurchaseStatus } from '@/types/database'

export async function listPurchases(status?: PurchaseStatus | 'all'): Promise<Purchase[]> {
  let query = supabase
    .from('purchases')
    .select('*, supplier:suppliers(id,name,phone,gstin), items:purchase_items(*, product:products(id,name,sku))')
    .order('created_at', { ascending: false })

  if (status && status !== 'all') {
    query = query.eq('status', status)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as Purchase[]
}

export async function createPurchaseOrder(payload: {
  supplier_id: string
  status: 'draft' | 'ordered'
  discount_amount: number
  additional_charges: number
  paid_amount: number
  payment_method: PaymentMethod
  notes?: string
  items: Array<{
    product_id: string
    ordered_quantity: number
    unit_cost: number
    discount_amount: number
    tax_rate: number
  }>
}): Promise<Purchase> {
  if (payload.items.length === 0) {
    throw new Error('Add at least one product to the purchase order')
  }

  let subtotal = 0
  let totalTax = 0
  const computedItems = payload.items.map((item) => {
    const base = Math.max(item.ordered_quantity * item.unit_cost - item.discount_amount, 0)
    const tax = Number(((base * item.tax_rate) / 100).toFixed(2))
    subtotal += base
    totalTax += tax
    return {
      ...item,
      tax_amount: tax,
      line_total: base + tax,
    }
  })

  const totalAmount = Math.max(
    subtotal - payload.discount_amount + totalTax + payload.additional_charges,
    0
  )
  const purchaseNumber = `PO-${Date.now().toString().slice(-6)}`

  const { data: purchase, error } = await supabase
    .from('purchases')
    .insert({
      purchase_number: purchaseNumber,
      supplier_id: payload.supplier_id,
      status: payload.status,
      subtotal,
      discount_amount: payload.discount_amount,
      tax_amount: totalTax,
      additional_charges: payload.additional_charges,
      total_amount: totalAmount,
      paid_amount: Math.min(payload.paid_amount, totalAmount),
      notes: payload.notes || null,
    })
    .select()
    .single()

  if (error) throw new Error(error.message)

  const { error: itemsErr } = await supabase.from('purchase_items').insert(
    computedItems.map((it) => ({
      purchase_id: purchase.id,
      product_id: it.product_id,
      ordered_quantity: it.ordered_quantity,
      unit_cost: it.unit_cost,
      discount_amount: it.discount_amount,
      tax_rate: it.tax_rate,
      tax_amount: it.tax_amount,
      line_total: it.line_total,
    }))
  )

  if (itemsErr) throw new Error(itemsErr.message)

  if (payload.paid_amount > 0) {
    await supabase.from('payments').insert({
      reference_type: 'purchase',
      reference_id: purchase.id,
      payment_method: payload.payment_method,
      amount: Math.min(payload.paid_amount, totalAmount),
      direction: 'out',
      notes: `Initial payment for ${purchaseNumber}`,
    })
  }

  return purchase as Purchase
}

export async function receivePurchaseStock(params: {
  purchaseId: string
  items: Array<{ purchase_item_id: string; receive_qty: number }>
  paymentAmount: number
  paymentMethod: PaymentMethod
  notes?: string
}): Promise<{ purchase_id: string; all_received: boolean }> {
  const { data, error } = await supabase.rpc('receive_purchase', {
    p_purchase_id: params.purchaseId,
    p_items: params.items,
    p_payment_amount: params.paymentAmount,
    p_payment_method: params.paymentMethod,
    p_notes: params.notes || null,
  })
  if (error) throw new Error(error.message)
  return data as { purchase_id: string; all_received: boolean }
}

export async function cancelPurchase(purchaseId: string): Promise<void> {
  const { error } = await supabase
    .from('purchases')
    .update({ status: 'cancelled' })
    .eq('id', purchaseId)
    .in('status', ['draft', 'ordered'])
  if (error) throw new Error(error.message)
}
