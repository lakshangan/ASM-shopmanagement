import { supabase } from '@/lib/supabase'
import type { Category, Product, ProductStatus } from '@/types/database'

export interface ProductFilters {
  search?: string
  categoryId?: string
  status?: ProductStatus | 'all'
  stockFilter?: 'all' | 'low' | 'out'
  sortBy?: 'created_at' | 'name' | 'selling_price' | 'current_quantity'
  sortDir?: 'asc' | 'desc'
  page?: number
  pageSize?: number
}

export async function listCategories(includeArchived = false): Promise<Category[]> {
  let query = supabase.from('categories').select('*').order('name', { ascending: true })
  if (!includeArchived) {
    query = query.eq('status', 'active')
  }
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as Category[]
}

export async function saveCategory(
  payload: Partial<Category> & { name: string },
  id?: string
): Promise<Category> {
  if (id) {
    const { data, error } = await supabase
      .from('categories')
      .update({
        name: payload.name,
        description: payload.description || null,
        parent_id: payload.parent_id || null,
        status: payload.status ?? 'active',
      })
      .eq('id', id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return data as Category
  }

  const { data, error } = await supabase
    .from('categories')
    .insert({
      name: payload.name,
      description: payload.description || null,
      parent_id: payload.parent_id || null,
      status: payload.status ?? 'active',
    })
    .select()
    .single()
  if (error) throw new Error(error.message)
  return data as Category
}

export async function listProducts(filters: ProductFilters = {}): Promise<{
  items: Product[]
  total: number
}> {
  const page = filters.page ?? 1
  const pageSize = filters.pageSize ?? 20
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  let query = supabase
    .from('products')
    .select(
      '*, category:categories!products_category_id_fkey(id,name), subcategory:categories!products_subcategory_id_fkey(id,name), supplier:suppliers(id,name)',
      { count: 'exact' }
    )

  if (filters.status && filters.status !== 'all') {
    query = query.eq('status', filters.status)
  } else if (!filters.status) {
    query = query.neq('status', 'archived')
  }

  if (filters.categoryId) {
    query = query.eq('category_id', filters.categoryId)
  }

  if (filters.search?.trim()) {
    const q = filters.search.trim()
    query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%,brand.ilike.%${q}%,barcode.ilike.%${q}%`)
  }

  if (filters.stockFilter === 'out') {
    query = query.eq('current_quantity', 0)
  }

  const sortBy = filters.sortBy ?? 'created_at'
  const ascending = (filters.sortDir ?? 'desc') === 'asc'
  query = query.order(sortBy, { ascending }).range(from, to)

  const { data, error, count } = await query
  if (error) throw new Error(error.message)

  let items = (data ?? []) as Product[]
  if (filters.stockFilter === 'low') {
    items = items.filter((p) => p.current_quantity > 0 && p.current_quantity <= p.min_stock_quantity)
  }

  return { items, total: count ?? items.length }
}

export async function getProductById(id: string): Promise<Product> {
  const { data, error } = await supabase
    .from('products')
    .select(
      '*, category:categories!products_category_id_fkey(id,name), subcategory:categories!products_subcategory_id_fkey(id,name), supplier:suppliers(id,name)'
    )
    .eq('id', id)
    .single()
  if (error) throw new Error(error.message)
  return data as Product
}

export async function uploadProductImage(file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowed.includes(file.type)) {
    throw new Error('Only JPG, PNG, and WEBP images are allowed')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image size must be under 5 MB')
  }

  const ext = file.name.split('.').pop() || 'jpg'
  const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  const { error } = await supabase.storage.from('product-images').upload(filePath, file, {
    upsert: false,
    contentType: file.type,
  })
  if (error) throw new Error(error.message)

  const { data } = supabase.storage.from('product-images').getPublicUrl(filePath)
  return data.publicUrl
}

export async function saveProduct(
  payload: Omit<Product, 'id' | 'created_at' | 'updated_at' | 'category' | 'subcategory' | 'supplier'>,
  id?: string
): Promise<Product> {
  if (id) {
    const { data, error } = await supabase
      .from('products')
      .update(payload)
      .eq('id', id)
      .select()
      .single()
    if (error) {
      if (error.code === '23505') throw new Error(`SKU "${payload.sku}" already exists`)
      throw new Error(error.message)
    }
    return data as Product
  }

  const { data, error } = await supabase.from('products').insert(payload).select().single()
  if (error) {
    if (error.code === '23505') throw new Error(`SKU "${payload.sku}" already exists`)
    throw new Error(error.message)
  }
  return data as Product
}

export async function archiveProduct(id: string): Promise<void> {
  const { error } = await supabase.from('products').update({ status: 'archived' }).eq('id', id)
  if (error) throw new Error(error.message)
}
