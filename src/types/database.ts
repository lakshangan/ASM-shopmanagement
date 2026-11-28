export type RoleName = 'owner_admin' | 'manager' | 'sales_staff' | 'inventory_staff'

export type PermissionCode =
  | 'dashboard.view'
  | 'products.read'
  | 'products.write'
  | 'categories.read'
  | 'categories.write'
  | 'inventory.read'
  | 'inventory.adjust'
  | 'purchases.read'
  | 'purchases.write'
  | 'sales.read'
  | 'sales.write'
  | 'invoices.read'
  | 'returns.read'
  | 'returns.write'
  | 'customers.read'
  | 'customers.write'
  | 'suppliers.read'
  | 'suppliers.write'
  | 'expenses.read'
  | 'expenses.write'
  | 'reports.sales'
  | 'reports.inventory'
  | 'reports.financial'
  | 'staff.manage'
  | 'settings.manage'

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other'
export type PaymentStatus = 'paid' | 'partially_paid' | 'unpaid' | 'refunded'
export type PurchaseStatus = 'draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled'
export type ProductStatus = 'active' | 'inactive' | 'archived'
export type StockMovementType =
  | 'opening'
  | 'purchase_received'
  | 'sale'
  | 'adjustment'
  | 'damaged'
  | 'customer_return'
  | 'supplier_return'

export interface Profile {
  id: string
  full_name: string
  email: string
  phone: string | null
  avatar_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Role {
  id: string
  name: RoleName
  label: string
  description: string | null
}

export interface Category {
  id: string
  name: string
  description: string | null
  image_url: string | null
  parent_id: string | null
  status: 'active' | 'archived'
  created_at: string
  updated_at: string
}

export interface Supplier {
  id: string
  name: string
  contact_person: string | null
  phone: string | null
  email: string | null
  address: string | null
  gstin: string | null
  notes: string | null
  status: 'active' | 'archived'
  created_at: string
  updated_at: string
}

export interface FurnitureAttributes {
  sofa_type?: string
  bed_size?: string
  wood_type?: string
  finish?: string
  seating_capacity?: string
  storage_type?: string
  table_dimensions?: string
  mattress_size?: string
}

export interface Product {
  id: string
  name: string
  sku: string
  barcode: string | null
  image_url: string | null
  category_id: string | null
  subcategory_id: string | null
  brand: string | null
  model: string | null
  description: string | null
  material: string | null
  color: string | null
  dimensions: string | null
  weight: string | null
  attributes: FurnitureAttributes
  purchase_price: number
  selling_price: number
  tax_rate: number
  current_quantity: number
  min_stock_quantity: number
  supplier_id: string | null
  status: ProductStatus
  created_at: string
  updated_at: string
  category?: Pick<Category, 'id' | 'name'> | null
  subcategory?: Pick<Category, 'id' | 'name'> | null
  supplier?: Pick<Supplier, 'id' | 'name'> | null
}

export interface Customer {
  id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  city: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface PurchaseItem {
  id: string
  purchase_id: string
  product_id: string
  ordered_quantity: number
  received_quantity: number
  unit_cost: number
  discount_amount: number
  tax_rate: number
  tax_amount: number
  line_total: number
  product?: Pick<Product, 'id' | 'name' | 'sku'> | null
}

export interface Purchase {
  id: string
  purchase_number: string
  supplier_id: string
  status: PurchaseStatus
  subtotal: number
  discount_amount: number
  tax_amount: number
  additional_charges: number
  total_amount: number
  paid_amount: number
  purchase_date: string
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  supplier?: Pick<Supplier, 'id' | 'name' | 'phone' | 'gstin'> | null
  items?: PurchaseItem[]
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string
  quantity: number
  unit_price: number
  cost_price_snapshot: number
  discount_amount: number
  tax_rate: number
  tax_amount: number
  line_total: number
  product?: Pick<Product, 'id' | 'name' | 'sku' | 'image_url'> | null
}

export interface Sale {
  id: string
  sale_number: string
  customer_id: string | null
  status: 'completed' | 'cancelled' | 'returned' | 'partially_returned'
  payment_status: PaymentStatus
  subtotal: number
  discount_amount: number
  tax_amount: number
  total_amount: number
  paid_amount: number
  sale_date: string
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  customer?: Pick<Customer, 'id' | 'name' | 'phone' | 'city'> | null
  items?: SaleItem[]
  invoice?: Invoice | null
}

export interface Invoice {
  id: string
  invoice_number: string
  sale_id: string
  customer_id: string | null
  shop_snapshot: {
    shop_name: string
    address: string
    phone: string
    email: string
    gstin?: string | null
  }
  gst_enabled: boolean
  gstin_snapshot: string | null
  subtotal: number
  discount_amount: number
  tax_breakdown: {
    cgst?: number
    sgst?: number
    total_tax: number
  }
  grand_total: number
  amount_paid: number
  outstanding_amount: number
  payment_method: PaymentMethod
  issued_at: string
  sale?: Sale | null
  customer?: Customer | null
}

export interface Payment {
  id: string
  reference_type: 'sale' | 'purchase' | 'return'
  reference_id: string
  payment_method: PaymentMethod
  amount: number
  direction: 'in' | 'out'
  payment_date: string
  notes: string | null
  created_by: string | null
  created_at: string
}

export interface StockMovement {
  id: string
  product_id: string
  movement_type: StockMovementType
  quantity_change: number
  previous_stock: number
  new_stock: number
  reference_type: string | null
  reference_id: string | null
  reason: string | null
  created_by: string | null
  created_at: string
  product?: Pick<Product, 'id' | 'name' | 'sku'> | null
  actor?: Pick<Profile, 'id' | 'full_name'> | null
}

export interface ReturnItem {
  id: string
  return_id: string
  sale_item_id: string
  product_id: string
  quantity: number
  refund_amount: number
  restocked: boolean
  product?: Pick<Product, 'id' | 'name' | 'sku'> | null
}

export interface SaleReturn {
  id: string
  return_number: string
  sale_id: string
  invoice_id: string | null
  customer_id: string | null
  return_type: 'full' | 'partial'
  reason: string
  total_refund_amount: number
  refund_method: PaymentMethod
  restock_items: boolean
  created_by: string | null
  created_at: string
  items?: ReturnItem[]
  sale?: Pick<Sale, 'id' | 'sale_number'> | null
  customer?: Pick<Customer, 'id' | 'name'> | null
}

export interface ExpenseCategory {
  id: string
  name: string
  description: string | null
  is_active: boolean
}

export interface Expense {
  id: string
  title: string
  category_id: string
  amount: number
  payment_method: PaymentMethod
  expense_date: string
  description: string | null
  receipt_url: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  category?: ExpenseCategory | null
}

export interface AppNotification {
  id: string
  user_id: string | null
  type: 'low_stock' | 'out_of_stock' | 'new_sale' | 'new_purchase' | 'outstanding_payment' | 'stock_adjustment'
  title: string
  message: string
  reference_type: string | null
  reference_id: string | null
  is_read: boolean
  created_at: string
}

export interface AuditLog {
  id: string
  user_id: string | null
  action: string
  table_name: string
  record_id: string | null
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  created_at: string
  actor?: Pick<Profile, 'id' | 'full_name' | 'email'> | null
}

export interface ShopSettings {
  id: string
  shop_name: string
  address: string
  phone: string
  email: string
  gst_enabled: boolean
  gstin: string | null
  default_tax_rate: number
  currency_code: string
  currency_symbol: string
  date_format: string
  timezone: string
  invoice_prefix: string
  low_stock_default: number
  monthly_expense_budget: number
  updated_at: string
}
