import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required').max(100),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  parent_id: z.string().uuid().nullable().optional(),
  status: z.enum(['active', 'archived']).default('active'),
})

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(180),
  sku: z
    .string()
    .trim()
    .min(2, 'SKU is required')
    .max(60)
    .regex(/^[A-Za-z0-9\-_]+$/, 'SKU may only contain letters, numbers, hyphens, and underscores'),
  barcode: z.string().trim().max(80).optional().or(z.literal('')),
  category_id: z.string().uuid('Select a category').nullable().optional(),
  subcategory_id: z.string().uuid().nullable().optional(),
  brand: z.string().trim().max(100).optional().or(z.literal('')),
  model: z.string().trim().max(100).optional().or(z.literal('')),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  material: z.string().trim().max(120).optional().or(z.literal('')),
  color: z.string().trim().max(80).optional().or(z.literal('')),
  dimensions: z.string().trim().max(120).optional().or(z.literal('')),
  weight: z.string().trim().max(60).optional().or(z.literal('')),
  purchase_price: z.coerce.number().min(0, 'Purchase price cannot be negative'),
  selling_price: z.coerce.number().min(0, 'Selling price cannot be negative'),
  tax_rate: z.coerce.number().min(0).max(100).default(18),
  current_quantity: z.coerce.number().int().min(0, 'Stock cannot be negative').default(0),
  min_stock_quantity: z.coerce.number().int().min(0).default(5),
  supplier_id: z.string().uuid().nullable().optional(),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
  attributes: z
    .object({
      sofa_type: z.string().optional(),
      bed_size: z.string().optional(),
      wood_type: z.string().optional(),
      finish: z.string().optional(),
      seating_capacity: z.string().optional(),
      storage_type: z.string().optional(),
      table_dimensions: z.string().optional(),
      mattress_size: z.string().optional(),
    })
    .optional(),
})

export const customerSchema = z.object({
  name: z.string().trim().min(2, 'Customer name is required').max(150),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  city: z.string().trim().max(100).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
})

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/

export const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required').max(150),
  contact_person: z.string().trim().max(120).optional().or(z.literal('')),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((val) => val === '' || GSTIN_REGEX.test(val), 'Invalid 15-character GSTIN format')
    .optional()
    .or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  status: z.enum(['active', 'archived']).default('active'),
})

export const stockAdjustmentSchema = z.object({
  product_id: z.string().uuid('Select a product'),
  movement_type: z.enum(['opening', 'adjustment', 'damaged', 'supplier_return']),
  quantity_change: z.coerce.number().int().refine((n) => n !== 0, 'Quantity change cannot be zero'),
  reason: z.string().trim().min(3, 'Provide a reason for this stock movement').max(300),
})

export const expenseSchema = z.object({
  title: z.string().trim().min(2, 'Expense title is required').max(160),
  category_id: z.string().uuid('Select an expense category'),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  payment_method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'other']),
  expense_date: z.string().min(1, 'Date is required'),
  description: z.string().trim().max(500).optional().or(z.literal('')),
})

export const shopSettingsSchema = z.object({
  shop_name: z.string().trim().min(2, 'Shop name is required').max(160),
  address: z.string().trim().min(2, 'Address is required').max(300),
  phone: z.string().trim().min(5, 'Phone is required').max(30),
  email: z.string().trim().email('Invalid email'),
  gst_enabled: z.boolean(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((val) => val === '' || GSTIN_REGEX.test(val), 'Invalid 15-character GSTIN format')
    .optional()
    .or(z.literal('')),
  default_tax_rate: z.coerce.number().min(0).max(100),
  currency_code: z.string().trim().min(3).max(5).default('INR'),
  currency_symbol: z.string().trim().min(1).max(4).default('₹'),
  date_format: z.string().default('DD/MM/YYYY'),
  timezone: z.string().default('Asia/Kolkata'),
  invoice_prefix: z.string().trim().min(1).max(12).default('INV'),
  low_stock_default: z.coerce.number().int().min(0).default(5),
  monthly_expense_budget: z.coerce.number().min(0).default(150000),
})
