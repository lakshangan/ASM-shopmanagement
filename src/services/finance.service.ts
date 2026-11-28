import { supabase } from '@/lib/supabase'
import type {
  AppNotification,
  AuditLog,
  Expense,
  ExpenseCategory,
  Profile,
  Role,
  RoleName,
  ShopSettings,
} from '@/types/database'

export async function listExpenseCategories(): Promise<ExpenseCategory[]> {
  const { data, error } = await supabase
    .from('expense_categories')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as ExpenseCategory[]
}

export async function createExpenseCategory(name: string, description?: string): Promise<ExpenseCategory> {
  const { data, error } = await supabase
    .from('expense_categories')
    .insert({ name, description: description || null })
    .select()
    .single()
  if (error) throw new Error(error.message)
  return data as ExpenseCategory
}

export async function listExpenses(): Promise<Expense[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select('*, category:expense_categories(*)')
    .order('expense_date', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as Expense[]
}

export async function createExpense(
  payload: Omit<Expense, 'id' | 'created_by' | 'created_at' | 'updated_at' | 'category'>
): Promise<Expense> {
  const { data, error } = await supabase.from('expenses').insert(payload).select().single()
  if (error) throw new Error(error.message)
  return data as Expense
}

export async function uploadExpenseReceipt(file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  if (!allowed.includes(file.type)) {
    throw new Error('Only JPG, PNG, WEBP, or PDF receipts are allowed')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Receipt file must be under 5 MB')
  }
  const ext = file.name.split('.').pop() || 'pdf'
  const path = `receipts/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
  const { error } = await supabase.storage.from('expense-receipts').upload(path, file)
  if (error) throw new Error(error.message)
  return path
}

export async function listNotifications(): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) throw new Error(error.message)
  return (data ?? []) as AppNotification[]
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function listStaffWithRoles(): Promise<
  Array<Profile & { role: Role | null }>
> {
  const [profilesRes, userRolesRes] = await Promise.all([
    supabase.from('profiles').select('*').order('created_at', { ascending: false }),
    supabase.from('user_roles').select('user_id, roles(*)'),
  ])

  if (profilesRes.error) throw new Error(profilesRes.error.message)
  if (userRolesRes.error) throw new Error(userRolesRes.error.message)

  const roleMap = new Map<string, Role>()
  for (const row of userRolesRes.data ?? []) {
    const r = Array.isArray(row.roles) ? row.roles[0] : row.roles
    if (r) roleMap.set(row.user_id as string, r as Role)
  }

  return ((profilesRes.data ?? []) as Profile[]).map((p) => ({
    ...p,
    role: roleMap.get(p.id) ?? null,
  }))
}

export async function listRoles(): Promise<Role[]> {
  const { data, error } = await supabase.from('roles').select('*').order('name', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as Role[]
}

export async function assignUserRole(userId: string, roleName: RoleName): Promise<void> {
  const { data: role, error: roleErr } = await supabase
    .from('roles')
    .select('id')
    .eq('name', roleName)
    .single()
  if (roleErr) throw new Error(roleErr.message)

  const { error: delErr } = await supabase.from('user_roles').delete().eq('user_id', userId)
  if (delErr) throw new Error(delErr.message)

  const { error: insErr } = await supabase.from('user_roles').insert({
    user_id: userId,
    role_id: role.id,
  })
  if (insErr) throw new Error(insErr.message)
}

export async function toggleUserActive(userId: string, isActive: boolean): Promise<void> {
  const { error } = await supabase.from('profiles').update({ is_active: isActive }).eq('id', userId)
  if (error) throw new Error(error.message)
}

export async function listAuditLogs(limit = 40): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*, actor:profiles(id,full_name,email)')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return (data ?? []) as AuditLog[]
}

export async function getShopSettings(): Promise<ShopSettings | null> {
  const { data, error } = await supabase.from('shop_settings').select('*').limit(1).maybeSingle()
  if (error) throw new Error(error.message)
  return data as ShopSettings | null
}

export async function updateShopSettings(id: string, payload: Partial<ShopSettings>): Promise<ShopSettings> {
  const { data, error } = await supabase
    .from('shop_settings')
    .update(payload)
    .eq('id', id)
    .select()
    .single()
  if (error) throw new Error(error.message)
  return data as ShopSettings
}
