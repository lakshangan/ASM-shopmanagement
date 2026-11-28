import { supabase } from '@/lib/supabase'
import type { Customer, Supplier } from '@/types/database'

export async function listCustomers(search = ''): Promise<Customer[]> {
  let query = supabase.from('customers').select('*').order('created_at', { ascending: false })
  if (search.trim()) {
    const q = search.trim()
    query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%,city.ilike.%${q}%`)
  }
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as Customer[]
}

export async function saveCustomer(
  payload: Omit<Customer, 'id' | 'created_at' | 'updated_at'>,
  id?: string
): Promise<Customer> {
  if (id) {
    const { data, error } = await supabase.from('customers').update(payload).eq('id', id).select().single()
    if (error) throw new Error(error.message)
    return data as Customer
  }
  const { data, error } = await supabase.from('customers').insert(payload).select().single()
  if (error) throw new Error(error.message)
  return data as Customer
}

export async function listSuppliers(search = '', includeArchived = false): Promise<Supplier[]> {
  let query = supabase.from('suppliers').select('*').order('name', { ascending: true })
  if (!includeArchived) query = query.eq('status', 'active')
  if (search.trim()) {
    const q = search.trim()
    query = query.or(`name.ilike.%${q}%,contact_person.ilike.%${q}%,phone.ilike.%${q}%,gstin.ilike.%${q}%`)
  }
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as Supplier[]
}

export async function saveSupplier(
  payload: Omit<Supplier, 'id' | 'created_at' | 'updated_at'>,
  id?: string
): Promise<Supplier> {
  if (id) {
    const { data, error } = await supabase.from('suppliers').update(payload).eq('id', id).select().single()
    if (error) throw new Error(error.message)
    return data as Supplier
  }
  const { data, error } = await supabase.from('suppliers').insert(payload).select().single()
  if (error) throw new Error(error.message)
  return data as Supplier
}
