import { supabase } from '@/lib/supabase'
import type { Product, StockMovement, StockMovementType } from '@/types/database'

export async function listStockMovements(opts: {
  productId?: string
  movementType?: StockMovementType | 'all'
  page?: number
  pageSize?: number
} = {}): Promise<{ items: StockMovement[]; total: number }> {
  const page = opts.page ?? 1
  const pageSize = opts.pageSize ?? 25
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('stock_movements')
    .select('*, product:products(id,name,sku), actor:profiles(id,full_name)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to)

  if (opts.productId) query = query.eq('product_id', opts.productId)
  if (opts.movementType && opts.movementType !== 'all') {
    query = query.eq('movement_type', opts.movementType)
  }

  const { data, error, count } = await query
  if (error) throw new Error(error.message)
  return { items: (data ?? []) as StockMovement[], total: count ?? 0 }
}

export async function adjustStock(params: {
  productId: string
  movementType: 'opening' | 'adjustment' | 'damaged' | 'supplier_return'
  quantityChange: number
  reason: string
}): Promise<{ product_id: string; previous_stock: number; new_stock: number }> {
  const { data, error } = await supabase.rpc('adjust_stock', {
    p_product_id: params.productId,
    p_movement_type: params.movementType,
    p_quantity_change: params.quantityChange,
    p_reason: params.reason,
  })
  if (error) throw new Error(error.message)
  return data as { product_id: string; previous_stock: number; new_stock: number }
}

export async function getInventoryAlerts(): Promise<{
  lowStock: Product[]
  outOfStock: Product[]
  excessStock: Product[]
  totalValuation: number
  totalUnits: number
}> {
  const { data, error } = await supabase
    .from('products')
    .select('*, category:categories!products_category_id_fkey(id,name)')
    .eq('status', 'active')
    .order('current_quantity', { ascending: true })

  if (error) throw new Error(error.message)
  const products = (data ?? []) as Product[]

  const outOfStock = products.filter((p) => p.current_quantity === 0)
  const lowStock = products.filter((p) => p.current_quantity > 0 && p.current_quantity <= p.min_stock_quantity)
  const excessStock = products.filter(
    (p) => p.min_stock_quantity > 0 && p.current_quantity >= p.min_stock_quantity * 5
  )
  const totalValuation = products.reduce(
    (sum, p) => sum + Number(p.purchase_price) * Number(p.current_quantity),
    0
  )
  const totalUnits = products.reduce((sum, p) => sum + Number(p.current_quantity), 0)

  return { lowStock, outOfStock, excessStock, totalValuation, totalUnits }
}
