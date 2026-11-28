-- seed.sql
-- Seed roles, permissions, role_permissions, default expense categories, and shop settings

INSERT INTO public.roles (name, label, description) VALUES
  ('owner_admin', 'Owner / Admin', 'Full unrestricted access to all shop modules, financial reports, staff, and security settings'),
  ('manager', 'Manager', 'Operations access to products, inventory, purchases, sales, customers, suppliers, and operational reports'),
  ('sales_staff', 'Sales Staff', 'Point-of-sale billing, invoices, customers, and own sales history'),
  ('inventory_staff', 'Inventory Staff', 'Products, stock movements, adjustments, and inventory alerts')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.permissions (code, module, description) VALUES
  ('dashboard.view', 'dashboard', 'View business dashboard'),
  ('products.read', 'products', 'View products'),
  ('products.write', 'products', 'Create, edit, archive products'),
  ('categories.read', 'categories', 'View categories'),
  ('categories.write', 'categories', 'Manage categories'),
  ('inventory.read', 'inventory', 'View stock levels and movements'),
  ('inventory.adjust', 'inventory', 'Perform stock adjustments and record damaged stock'),
  ('purchases.read', 'purchases', 'View purchase orders'),
  ('purchases.write', 'purchases', 'Create purchases and receive stock'),
  ('sales.read', 'sales', 'View sales'),
  ('sales.write', 'sales', 'Create POS sales'),
  ('invoices.read', 'invoices', 'View and print invoices'),
  ('returns.read', 'returns', 'View returns'),
  ('returns.write', 'returns', 'Process returns and refunds'),
  ('customers.read', 'customers', 'View customers'),
  ('customers.write', 'customers', 'Manage customers'),
  ('suppliers.read', 'suppliers', 'View suppliers'),
  ('suppliers.write', 'suppliers', 'Manage suppliers'),
  ('expenses.read', 'expenses', 'View expenses'),
  ('expenses.write', 'expenses', 'Record expenses'),
  ('reports.sales', 'reports', 'View sales reports'),
  ('reports.inventory', 'reports', 'View inventory reports'),
  ('reports.financial', 'reports', 'View profit & loss and financial reports'),
  ('staff.manage', 'staff', 'Manage staff accounts and roles'),
  ('settings.manage', 'settings', 'Configure shop settings and taxes')
ON CONFLICT (code) DO NOTHING;

-- Assign permissions to Manager
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r, public.permissions p
WHERE r.name = 'manager'
  AND p.code IN (
    'dashboard.view', 'products.read', 'products.write', 'categories.read', 'categories.write',
    'inventory.read', 'inventory.adjust', 'purchases.read', 'purchases.write',
    'sales.read', 'sales.write', 'invoices.read', 'returns.read', 'returns.write',
    'customers.read', 'customers.write', 'suppliers.read', 'suppliers.write',
    'expenses.read', 'expenses.write', 'reports.sales', 'reports.inventory'
  )
ON CONFLICT DO NOTHING;

-- Assign permissions to Sales Staff
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r, public.permissions p
WHERE r.name = 'sales_staff'
  AND p.code IN (
    'dashboard.view', 'products.read', 'categories.read',
    'sales.read', 'sales.write', 'invoices.read',
    'customers.read', 'customers.write'
  )
ON CONFLICT DO NOTHING;

-- Assign permissions to Inventory Staff
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r, public.permissions p
WHERE r.name = 'inventory_staff'
  AND p.code IN (
    'dashboard.view', 'products.read', 'categories.read',
    'inventory.read', 'inventory.adjust', 'reports.inventory'
  )
ON CONFLICT DO NOTHING;

-- Default Expense Categories
INSERT INTO public.expense_categories (name, description) VALUES
  ('Rent', 'Showroom and warehouse rent'),
  ('Electricity', 'Electricity and utility bills'),
  ('Transport', 'Furniture delivery and freight'),
  ('Staff Salary', 'Monthly salaries and wages'),
  ('Maintenance', 'Showroom upkeep and repairs'),
  ('Marketing', 'Advertising and promotions'),
  ('Other', 'Miscellaneous operating expenses')
ON CONFLICT (name) DO NOTHING;

-- Default Shop Settings (India defaults)
INSERT INTO public.shop_settings (
  shop_name, address, phone, email, gst_enabled, default_tax_rate,
  currency_code, currency_symbol, date_format, timezone, invoice_prefix, low_stock_default, monthly_expense_budget
)
SELECT
  'ASM Interiors',
  '124 MG Road, Indiranagar, Bengaluru, Karnataka 560038',
  '+91 98765 43210',
  'hello@asminteriors.in',
  TRUE,
  18.00,
  'INR',
  '₹',
  'DD/MM/YYYY',
  'Asia/Kolkata',
  'INV',
  5,
  150000.00
WHERE NOT EXISTS (SELECT 1 FROM public.shop_settings);
