-- 003_atomic_rpcs.sql
-- Atomic PostgreSQL transactions for Sales, Purchases, Inventory Adjustments, and Returns

-- 1. Atomic Confirm Sale (POS Checkout)
CREATE OR REPLACE FUNCTION public.confirm_sale(
  p_customer_id UUID,
  p_items JSONB, -- [{ "product_id": uuid, "quantity": int, "discount_amount": numeric }]
  p_discount_amount NUMERIC DEFAULT 0,
  p_payment_method TEXT DEFAULT 'cash',
  p_amount_paid NUMERIC DEFAULT 0,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_settings public.shop_settings%ROWTYPE;
  v_sale_id UUID;
  v_sale_number TEXT;
  v_invoice_id UUID;
  v_invoice_number TEXT;
  v_subtotal NUMERIC(14,2) := 0;
  v_total_tax NUMERIC(14,2) := 0;
  v_grand_total NUMERIC(14,2) := 0;
  v_paid NUMERIC(14,2) := GREATEST(COALESCE(p_amount_paid, 0), 0);
  v_discount NUMERIC(14,2) := GREATEST(COALESCE(p_discount_amount, 0), 0);
  v_payment_status TEXT;
  v_item JSONB;
  v_product public.products%ROWTYPE;
  v_qty INTEGER;
  v_item_discount NUMERIC(14,2);
  v_line_base NUMERIC(14,2);
  v_line_tax NUMERIC(14,2);
  v_line_total NUMERIC(14,2);
  v_new_stock INTEGER;
BEGIN
  IF v_user_id IS NULL OR NOT public.has_permission('sales.write') THEN
    RAISE EXCEPTION 'Unauthorized: missing sales.write permission';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Cart cannot be empty';
  END IF;

  SELECT * INTO v_settings FROM public.shop_settings LIMIT 1;

  v_sale_number := 'SAL-' || nextval('public.seq_sale_number');
  v_invoice_number := COALESCE(v_settings.invoice_prefix, 'INV') || '-' || nextval('public.seq_invoice_number');

  -- First pass: lock products in deterministic order to prevent concurrent overselling & deadlocks
  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items) ORDER BY (value->>'product_id')::UUID
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than zero';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = (v_item->>'product_id')::UUID
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', (v_item->>'product_id');
    END IF;

    IF v_product.status <> 'active' THEN
      RAISE EXCEPTION 'Product "%" is not active for sale', v_product.name;
    END IF;

    IF v_product.current_quantity < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for "%". Available: %, Requested: %',
        v_product.name, v_product.current_quantity, v_qty;
    END IF;

    v_item_discount := GREATEST(COALESCE((v_item->>'discount_amount')::NUMERIC, 0), 0);
    v_line_base := GREATEST((v_product.selling_price * v_qty) - v_item_discount, 0);
    IF COALESCE(v_settings.gst_enabled, TRUE) THEN
      v_line_tax := ROUND(v_line_base * (v_product.tax_rate / 100.0), 2);
    ELSE
      v_line_tax := 0;
    END IF;
    v_subtotal := v_subtotal + v_line_base;
    v_total_tax := v_total_tax + v_line_tax;
  END LOOP;

  v_grand_total := GREATEST(v_subtotal - v_discount + v_total_tax, 0);

  IF v_paid >= v_grand_total THEN
    v_payment_status := 'paid';
    v_paid := v_grand_total;
  ELSIF v_paid > 0 THEN
    v_payment_status := 'partially_paid';
  ELSE
    v_payment_status := 'unpaid';
  END IF;

  INSERT INTO public.sales (
    sale_number, customer_id, status, payment_status,
    subtotal, discount_amount, tax_amount, total_amount, paid_amount,
    notes, created_by
  )
  VALUES (
    v_sale_number, p_customer_id, 'completed', v_payment_status,
    v_subtotal, v_discount, v_total_tax, v_grand_total, v_paid,
    p_notes, v_user_id
  )
  RETURNING id INTO v_sale_id;

  -- Second pass: insert sale_items, deduct stock, write stock_movements & alerts
  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items) ORDER BY (value->>'product_id')::UUID
  LOOP
    v_qty := (v_item->>'quantity')::INTEGER;
    v_item_discount := GREATEST(COALESCE((v_item->>'discount_amount')::NUMERIC, 0), 0);

    SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'product_id')::UUID;

    v_line_base := GREATEST((v_product.selling_price * v_qty) - v_item_discount, 0);
    IF COALESCE(v_settings.gst_enabled, TRUE) THEN
      v_line_tax := ROUND(v_line_base * (v_product.tax_rate / 100.0), 2);
    ELSE
      v_line_tax := 0;
    END IF;
    v_line_total := v_line_base + v_line_tax;

    INSERT INTO public.sale_items (
      sale_id, product_id, quantity, unit_price, cost_price_snapshot,
      discount_amount, tax_rate, tax_amount, line_total
    )
    VALUES (
      v_sale_id, v_product.id, v_qty, v_product.selling_price, v_product.purchase_price,
      v_item_discount, CASE WHEN COALESCE(v_settings.gst_enabled, TRUE) THEN v_product.tax_rate ELSE 0 END,
      v_line_tax, v_line_total
    );

    v_new_stock := v_product.current_quantity - v_qty;

    UPDATE public.products
    SET current_quantity = v_new_stock
    WHERE id = v_product.id;

    INSERT INTO public.stock_movements (
      product_id, movement_type, quantity_change, previous_stock, new_stock,
      reference_type, reference_id, reason, created_by
    )
    VALUES (
      v_product.id, 'sale', -v_qty, v_product.current_quantity, v_new_stock,
      'sale', v_sale_id, 'Sale ' || v_sale_number, v_user_id
    );

    IF v_new_stock = 0 THEN
      INSERT INTO public.notifications (type, title, message, reference_type, reference_id)
      VALUES ('out_of_stock', 'Out of stock: ' || v_product.name,
              v_product.name || ' (' || v_product.sku || ') is now out of stock.', 'product', v_product.id);
    ELSIF v_new_stock <= v_product.min_stock_quantity THEN
      INSERT INTO public.notifications (type, title, message, reference_type, reference_id)
      VALUES ('low_stock', 'Low stock: ' || v_product.name,
              v_product.name || ' has ' || v_new_stock || ' units left (min ' || v_product.min_stock_quantity || ').', 'product', v_product.id);
    END IF;
  END LOOP;

  IF v_paid > 0 THEN
    INSERT INTO public.payments (reference_type, reference_id, payment_method, amount, direction, created_by)
    VALUES ('sale', v_sale_id, p_payment_method, v_paid, 'in', v_user_id);
  END IF;

  INSERT INTO public.invoices (
    invoice_number, sale_id, customer_id, shop_snapshot,
    gst_enabled, gstin_snapshot, subtotal, discount_amount,
    tax_breakdown, grand_total, amount_paid, outstanding_amount, payment_method
  )
  VALUES (
    v_invoice_number,
    v_sale_id,
    p_customer_id,
    jsonb_build_object(
      'shop_name', COALESCE(v_settings.shop_name, 'Furniture Shop'),
      'address', COALESCE(v_settings.address, ''),
      'phone', COALESCE(v_settings.phone, ''),
      'email', COALESCE(v_settings.email, ''),
      'gstin', v_settings.gstin
    ),
    COALESCE(v_settings.gst_enabled, TRUE),
    v_settings.gstin,
    v_subtotal,
    v_discount,
    jsonb_build_object(
      'cgst', ROUND(v_total_tax / 2.0, 2),
      'sgst', v_total_tax - ROUND(v_total_tax / 2.0, 2),
      'total_tax', v_total_tax
    ),
    v_grand_total,
    v_paid,
    GREATEST(v_grand_total - v_paid, 0),
    p_payment_method
  )
  RETURNING id INTO v_invoice_id;

  INSERT INTO public.audit_logs (user_id, action, table_name, record_id, new_data)
  VALUES (v_user_id, 'confirm_sale', 'sales', v_sale_id,
          jsonb_build_object('sale_number', v_sale_number, 'invoice_number', v_invoice_number, 'total_amount', v_grand_total));

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'sale_number', v_sale_number,
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'total_amount', v_grand_total
  );
END;
$$;

-- 2. Atomic Receive Purchase Stock
CREATE OR REPLACE FUNCTION public.receive_purchase(
  p_purchase_id UUID,
  p_items JSONB, -- [{ "purchase_item_id": uuid, "receive_qty": int }]
  p_payment_amount NUMERIC DEFAULT 0,
  p_payment_method TEXT DEFAULT 'bank_transfer',
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_purchase public.purchases%ROWTYPE;
  v_item JSONB;
  v_pi public.purchase_items%ROWTYPE;
  v_prod public.products%ROWTYPE;
  v_recv INTEGER;
  v_new_stock INTEGER;
  v_all_received BOOLEAN;
  v_any_received BOOLEAN := FALSE;
  v_pay NUMERIC(14,2) := GREATEST(COALESCE(p_payment_amount, 0), 0);
BEGIN
  IF v_user_id IS NULL OR NOT public.has_permission('purchases.write') THEN
    RAISE EXCEPTION 'Unauthorized: missing purchases.write permission';
  END IF;

  SELECT * INTO v_purchase FROM public.purchases WHERE id = p_purchase_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order not found';
  END IF;

  IF v_purchase.status IN ('cancelled', 'received') THEN
    RAISE EXCEPTION 'Cannot receive stock for a % purchase', v_purchase.status;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_recv := COALESCE((v_item->>'receive_qty')::INTEGER, 0);
    IF v_recv <= 0 THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_pi
    FROM public.purchase_items
    WHERE id = (v_item->>'purchase_item_id')::UUID AND purchase_id = p_purchase_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Purchase item not found';
    END IF;

    IF (v_pi.received_quantity + v_recv) > v_pi.ordered_quantity THEN
      RAISE EXCEPTION 'Cannot receive more than ordered quantity';
    END IF;

    SELECT * INTO v_prod FROM public.products WHERE id = v_pi.product_id FOR UPDATE;
    v_new_stock := v_prod.current_quantity + v_recv;

    UPDATE public.purchase_items
    SET received_quantity = received_quantity + v_recv
    WHERE id = v_pi.id;

    UPDATE public.products
    SET current_quantity = v_new_stock,
        purchase_price = v_pi.unit_cost
    WHERE id = v_prod.id;

    INSERT INTO public.stock_movements (
      product_id, movement_type, quantity_change, previous_stock, new_stock,
      reference_type, reference_id, reason, created_by
    )
    VALUES (
      v_prod.id, 'purchase_received', v_recv, v_prod.current_quantity, v_new_stock,
      'purchase', p_purchase_id, COALESCE(p_notes, 'Received PO ' || v_purchase.purchase_number), v_user_id
    );

    v_any_received := TRUE;
  END LOOP;

  SELECT NOT EXISTS (
    SELECT 1 FROM public.purchase_items
    WHERE purchase_id = p_purchase_id AND received_quantity < ordered_quantity
  ) INTO v_all_received;

  IF v_pay > 0 THEN
    INSERT INTO public.payments (reference_type, reference_id, payment_method, amount, direction, notes, created_by)
    VALUES ('purchase', p_purchase_id, p_payment_method, v_pay, 'out', p_notes, v_user_id);
  END IF;

  UPDATE public.purchases
  SET status = CASE
        WHEN v_all_received THEN 'received'
        WHEN v_any_received THEN 'partially_received'
        ELSE status
      END,
      paid_amount = LEAST(total_amount, paid_amount + v_pay)
  WHERE id = p_purchase_id;

  INSERT INTO public.audit_logs (user_id, action, table_name, record_id, new_data)
  VALUES (v_user_id, 'receive_purchase', 'purchases', p_purchase_id,
          jsonb_build_object('all_received', v_all_received, 'payment_amount', v_pay));

  RETURN jsonb_build_object('purchase_id', p_purchase_id, 'all_received', v_all_received);
END;
$$;

-- 3. Atomic Stock Adjustment
CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_product_id UUID,
  p_movement_type TEXT,
  p_quantity_change INTEGER,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_prod public.products%ROWTYPE;
  v_new_stock INTEGER;
BEGIN
  IF v_user_id IS NULL OR NOT public.has_permission('inventory.adjust') THEN
    RAISE EXCEPTION 'Unauthorized: missing inventory.adjust permission';
  END IF;

  IF p_quantity_change = 0 THEN
    RAISE EXCEPTION 'Quantity change cannot be zero';
  END IF;

  SELECT * INTO v_prod FROM public.products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  v_new_stock := v_prod.current_quantity + p_quantity_change;
  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'Operation would result in negative stock (current: %, change: %)',
      v_prod.current_quantity, p_quantity_change;
  END IF;

  UPDATE public.products SET current_quantity = v_new_stock WHERE id = p_product_id;

  INSERT INTO public.stock_movements (
    product_id, movement_type, quantity_change, previous_stock, new_stock,
    reference_type, reference_id, reason, created_by
  )
  VALUES (
    p_product_id, p_movement_type, p_quantity_change, v_prod.current_quantity, v_new_stock,
    'manual', NULL, p_reason, v_user_id
  );

  INSERT INTO public.audit_logs (user_id, action, table_name, record_id, new_data)
  VALUES (v_user_id, 'adjust_stock', 'products', p_product_id,
          jsonb_build_object('movement_type', p_movement_type, 'change', p_quantity_change, 'new_stock', v_new_stock, 'reason', p_reason));

  RETURN jsonb_build_object('product_id', p_product_id, 'previous_stock', v_prod.current_quantity, 'new_stock', v_new_stock);
END;
$$;

-- 4. Atomic Customer Return & Refund
CREATE OR REPLACE FUNCTION public.process_return(
  p_sale_id UUID,
  p_items JSONB, -- [{ "sale_item_id": uuid, "quantity": int }]
  p_reason TEXT,
  p_refund_method TEXT DEFAULT 'cash',
  p_restock_items BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_sale public.sales%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_return_id UUID;
  v_return_number TEXT;
  v_item JSONB;
  v_si public.sale_items%ROWTYPE;
  v_prod public.products%ROWTYPE;
  v_already_returned INTEGER;
  v_ret_qty INTEGER;
  v_unit_refund NUMERIC(14,2);
  v_line_refund NUMERIC(14,2);
  v_total_refund NUMERIC(14,2) := 0;
  v_new_stock INTEGER;
  v_fully_returned BOOLEAN;
BEGIN
  IF v_user_id IS NULL OR NOT public.has_permission('returns.write') THEN
    RAISE EXCEPTION 'Unauthorized: missing returns.write permission';
  END IF;

  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found';
  END IF;

  SELECT * INTO v_invoice FROM public.invoices WHERE sale_id = p_sale_id;
  v_return_number := 'RET-' || nextval('public.seq_return_number');

  -- Validate returnable quantities first
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_ret_qty := (v_item->>'quantity')::INTEGER;
    IF v_ret_qty IS NULL OR v_ret_qty <= 0 THEN
      RAISE EXCEPTION 'Return quantity must be positive';
    END IF;

    SELECT * INTO v_si FROM public.sale_items
    WHERE id = (v_item->>'sale_item_id')::UUID AND sale_id = p_sale_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Sale item not found';
    END IF;

    SELECT COALESCE(SUM(ri.quantity), 0) INTO v_already_returned
    FROM public.return_items ri
    WHERE ri.sale_item_id = v_si.id;

    IF (v_already_returned + v_ret_qty) > v_si.quantity THEN
      RAISE EXCEPTION 'Return quantity exceeds remaining returnable quantity';
    END IF;

    v_unit_refund := ROUND(v_si.line_total / v_si.quantity, 2);
    v_total_refund := v_total_refund + (v_unit_refund * v_ret_qty);
  END LOOP;

  INSERT INTO public.returns (
    return_number, sale_id, invoice_id, customer_id, return_type,
    reason, total_refund_amount, refund_method, restock_items, created_by
  )
  VALUES (
    v_return_number, p_sale_id, v_invoice.id, v_sale.customer_id, 'partial',
    p_reason, v_total_refund, p_refund_method, p_restock_items, v_user_id
  )
  RETURNING id INTO v_return_id;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_ret_qty := (v_item->>'quantity')::INTEGER;
    SELECT * INTO v_si FROM public.sale_items WHERE id = (v_item->>'sale_item_id')::UUID;
    v_unit_refund := ROUND(v_si.line_total / v_si.quantity, 2);
    v_line_refund := v_unit_refund * v_ret_qty;

    INSERT INTO public.return_items (return_id, sale_item_id, product_id, quantity, refund_amount, restocked)
    VALUES (v_return_id, v_si.id, v_si.product_id, v_ret_qty, v_line_refund, p_restock_items);

    IF p_restock_items THEN
      SELECT * INTO v_prod FROM public.products WHERE id = v_si.product_id FOR UPDATE;
      v_new_stock := v_prod.current_quantity + v_ret_qty;
      UPDATE public.products SET current_quantity = v_new_stock WHERE id = v_prod.id;

      INSERT INTO public.stock_movements (
        product_id, movement_type, quantity_change, previous_stock, new_stock,
        reference_type, reference_id, reason, created_by
      )
      VALUES (
        v_prod.id, 'customer_return', v_ret_qty, v_prod.current_quantity, v_new_stock,
        'return', v_return_id, 'Return ' || v_return_number || ': ' || p_reason, v_user_id
      );
    END IF;
  END LOOP;

  IF v_total_refund > 0 THEN
    INSERT INTO public.payments (reference_type, reference_id, payment_method, amount, direction, notes, created_by)
    VALUES ('return', v_return_id, p_refund_method, v_total_refund, 'out', p_reason, v_user_id);
  END IF;

  SELECT NOT EXISTS (
    SELECT 1 FROM public.sale_items si
    WHERE si.sale_id = p_sale_id
      AND si.quantity > COALESCE((SELECT SUM(ri.quantity) FROM public.return_items ri WHERE ri.sale_item_id = si.id), 0)
  ) INTO v_fully_returned;

  UPDATE public.returns
  SET return_type = CASE WHEN v_fully_returned THEN 'full' ELSE 'partial' END
  WHERE id = v_return_id;

  UPDATE public.sales
  SET status = CASE WHEN v_fully_returned THEN 'returned' ELSE 'partially_returned' END,
      payment_status = CASE WHEN v_fully_returned THEN 'refunded' ELSE payment_status END
  WHERE id = p_sale_id;

  INSERT INTO public.audit_logs (user_id, action, table_name, record_id, new_data)
  VALUES (v_user_id, 'process_return', 'returns', v_return_id,
          jsonb_build_object('return_number', v_return_number, 'total_refund', v_total_refund));

  RETURN jsonb_build_object('return_id', v_return_id, 'return_number', v_return_number, 'total_refund', v_total_refund);
END;
$$;
