import { supabase } from '@/lib/supabase'
import type { Invoice, PaymentMethod, Sale, SaleReturn } from '@/types/database'

export async function confirmSale(params: {
  customerId: string | null
  items: Array<{ product_id: string; quantity: number; discount_amount: number }>
  discountAmount: number
  paymentMethod: PaymentMethod
  amountPaid: number
  notes?: string
}): Promise<{
  sale_id: string
  sale_number: string
  invoice_id: string
  invoice_number: string
  total_amount: number
}> {
  const { data, error } = await supabase.rpc('confirm_sale', {
    p_customer_id: params.customerId,
    p_items: params.items,
    p_discount_amount: params.discountAmount,
    p_payment_method: params.paymentMethod,
    p_amount_paid: params.amountPaid,
    p_notes: params.notes || null,
  })
  if (error) throw new Error(error.message)
  return data as {
    sale_id: string
    sale_number: string
    invoice_id: string
    invoice_number: string
    total_amount: number
  }
}

export async function listSales(limit = 50): Promise<Sale[]> {
  const { data, error } = await supabase
    .from('sales')
    .select(
      '*, customer:customers(id,name,phone,city), items:sale_items(*, product:products(id,name,sku,image_url)), invoice:invoices(*)'
    )
    .order('sale_date', { ascending: false })
    .limit(limit)

  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => ({
    ...row,
    invoice: Array.isArray(row.invoice) ? row.invoice[0] ?? null : row.invoice,
  })) as Sale[]
}

export async function listInvoices(search = ''): Promise<Invoice[]> {
  let query = supabase
    .from('invoices')
    .select(
      '*, customer:customers(*), sale:sales(*, items:sale_items(*, product:products(id,name,sku)))'
    )
    .order('issued_at', { ascending: false })

  if (search.trim()) {
    query = query.ilike('invoice_number', `%${search.trim()}%`)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as Invoice[]
}

export async function listReturns(): Promise<SaleReturn[]> {
  const { data, error } = await supabase
    .from('returns')
    .select(
      '*, sale:sales(id,sale_number), customer:customers(id,name), items:return_items(*, product:products(id,name,sku))'
    )
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as SaleReturn[]
}

export async function processReturn(params: {
  saleId: string
  items: Array<{ sale_item_id: string; quantity: number }>
  reason: string
  refundMethod: PaymentMethod
  restockItems: boolean
}): Promise<{ return_id: string; return_number: string; total_refund: number }> {
  const { data, error } = await supabase.rpc('process_return', {
    p_sale_id: params.saleId,
    p_items: params.items,
    p_reason: params.reason,
    p_refund_method: params.refundMethod,
    p_restock_items: params.restockItems,
  })
  if (error) throw new Error(error.message)
  return data as { return_id: string; return_number: string; total_refund: number }
}
