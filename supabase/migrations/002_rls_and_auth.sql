-- 002_rls_and_auth.sql
-- Auth profile trigger, RBAC helper functions, and Row Level Security policies

-- Auto-create profile on auth.users signup; first user automatically becomes owner_admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_count INTEGER;
  v_owner_role_id UUID;
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  SELECT COUNT(*) INTO v_user_count FROM public.user_roles;
  IF v_user_count = 0 THEN
    SELECT id INTO v_owner_role_id FROM public.roles WHERE name = 'owner_admin' LIMIT 1;
    IF v_owner_role_id IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES (NEW.id, v_owner_role_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Role & Permission Helpers
CREATE OR REPLACE FUNCTION public.has_role(p_role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND p.is_active = TRUE
      AND r.name = p_role
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    LEFT JOIN public.role_permissions rp ON rp.role_id = r.id
    LEFT JOIN public.permissions perm ON perm.id = rp.permission_id
    WHERE ur.user_id = auth.uid()
      AND p.is_active = TRUE
      AND (r.name = 'owner_admin' OR perm.code = p_code)
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.has_permission('staff.manage') OR auth.uid() IS NOT NULL);

CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.has_role('owner_admin'))
  WITH CHECK (id = auth.uid() OR public.has_role('owner_admin'));

-- Roles / Permissions (read-only for authenticated, write only for owner_admin)
CREATE POLICY "roles_read_auth" ON public.roles FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "permissions_read_auth" ON public.permissions FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "role_permissions_read_auth" ON public.role_permissions FOR SELECT USING (auth.uid() IS NOT NULL);

CREATE POLICY "user_roles_read_own_or_admin" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.has_role('owner_admin'));
CREATE POLICY "user_roles_admin_manage" ON public.user_roles
  FOR ALL USING (public.has_role('owner_admin')) WITH CHECK (public.has_role('owner_admin'));

-- Categories
CREATE POLICY "categories_read" ON public.categories
  FOR SELECT USING (public.has_permission('categories.read') OR public.has_permission('products.read') OR public.has_permission('sales.write'));
CREATE POLICY "categories_write" ON public.categories
  FOR ALL USING (public.has_permission('categories.write')) WITH CHECK (public.has_permission('categories.write'));

-- Suppliers
CREATE POLICY "suppliers_read" ON public.suppliers
  FOR SELECT USING (public.has_permission('suppliers.read') OR public.has_permission('products.read'));
CREATE POLICY "suppliers_write" ON public.suppliers
  FOR ALL USING (public.has_permission('suppliers.write')) WITH CHECK (public.has_permission('suppliers.write'));

-- Products
CREATE POLICY "products_read" ON public.products
  FOR SELECT USING (public.has_permission('products.read') OR public.has_permission('sales.write') OR public.has_permission('inventory.read'));
CREATE POLICY "products_write" ON public.products
  FOR ALL USING (public.has_permission('products.write')) WITH CHECK (public.has_permission('products.write'));

-- Customers
CREATE POLICY "customers_read" ON public.customers
  FOR SELECT USING (public.has_permission('customers.read') OR public.has_permission('sales.write'));
CREATE POLICY "customers_write" ON public.customers
  FOR ALL USING (public.has_permission('customers.write')) WITH CHECK (public.has_permission('customers.write'));

-- Purchases & Purchase Items
CREATE POLICY "purchases_read" ON public.purchases
  FOR SELECT USING (public.has_permission('purchases.read'));
CREATE POLICY "purchases_write" ON public.purchases
  FOR ALL USING (public.has_permission('purchases.write')) WITH CHECK (public.has_permission('purchases.write'));

CREATE POLICY "purchase_items_read" ON public.purchase_items
  FOR SELECT USING (public.has_permission('purchases.read'));
CREATE POLICY "purchase_items_write" ON public.purchase_items
  FOR ALL USING (public.has_permission('purchases.write')) WITH CHECK (public.has_permission('purchases.write'));

-- Sales & Sale Items
CREATE POLICY "sales_read" ON public.sales
  FOR SELECT USING (
    public.has_permission('sales.read')
    AND (
      public.has_role('owner_admin')
      OR public.has_role('manager')
      OR created_by = auth.uid()
    )
  );
CREATE POLICY "sales_write" ON public.sales
  FOR INSERT WITH CHECK (public.has_permission('sales.write'));

CREATE POLICY "sale_items_read" ON public.sale_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_items.sale_id
        AND (
          public.has_role('owner_admin')
          OR public.has_role('manager')
          OR s.created_by = auth.uid()
        )
    )
  );

-- Invoices
CREATE POLICY "invoices_read" ON public.invoices
  FOR SELECT USING (public.has_permission('invoices.read') OR public.has_permission('sales.read'));

-- Payments
CREATE POLICY "payments_read" ON public.payments
  FOR SELECT USING (public.has_permission('sales.read') OR public.has_permission('purchases.read') OR public.has_permission('reports.financial'));
CREATE POLICY "payments_insert" ON public.payments
  FOR INSERT WITH CHECK (public.has_permission('sales.write') OR public.has_permission('purchases.write'));

-- Stock Movements (read-only for authorized staff; mutations only via RPC)
CREATE POLICY "stock_movements_read" ON public.stock_movements
  FOR SELECT USING (public.has_permission('inventory.read') OR public.has_permission('products.read'));

-- Returns & Return Items
CREATE POLICY "returns_read" ON public.returns
  FOR SELECT USING (public.has_permission('returns.read'));
CREATE POLICY "return_items_read" ON public.return_items
  FOR SELECT USING (public.has_permission('returns.read'));

-- Expense Categories & Expenses
CREATE POLICY "expense_categories_read" ON public.expense_categories
  FOR SELECT USING (public.has_permission('expenses.read'));
CREATE POLICY "expense_categories_write" ON public.expense_categories
  FOR ALL USING (public.has_role('owner_admin')) WITH CHECK (public.has_role('owner_admin'));

CREATE POLICY "expenses_read" ON public.expenses
  FOR SELECT USING (public.has_permission('expenses.read'));
CREATE POLICY "expenses_write" ON public.expenses
  FOR ALL USING (public.has_permission('expenses.write')) WITH CHECK (public.has_permission('expenses.write'));

-- Notifications
CREATE POLICY "notifications_read" ON public.notifications
  FOR SELECT USING (user_id IS NULL OR user_id = auth.uid());
CREATE POLICY "notifications_update_read" ON public.notifications
  FOR UPDATE USING (user_id IS NULL OR user_id = auth.uid())
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- Audit Logs (Owner/Admin & Manager read-only)
CREATE POLICY "audit_logs_read" ON public.audit_logs
  FOR SELECT USING (public.has_role('owner_admin') OR public.has_permission('staff.manage'));

-- Shop Settings
CREATE POLICY "shop_settings_read" ON public.shop_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "shop_settings_write" ON public.shop_settings
  FOR ALL USING (public.has_permission('settings.manage')) WITH CHECK (public.has_permission('settings.manage'));

-- Storage Buckets
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('expense-receipts', 'expense-receipts', FALSE)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "product_images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'product-images');
CREATE POLICY "product_images_auth_write" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'product-images' AND public.has_permission('products.write'));
CREATE POLICY "product_images_auth_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'product-images' AND public.has_permission('products.write'));

CREATE POLICY "expense_receipts_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'expense-receipts' AND public.has_permission('expenses.read'));
CREATE POLICY "expense_receipts_write" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'expense-receipts' AND public.has_permission('expenses.write'));
