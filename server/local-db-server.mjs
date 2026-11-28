import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const PORT = Number(process.env.LOCAL_DB_PORT || 54321)
const ROOT = path.resolve(import.meta.dirname, '..')
const DB_PATH = path.join(import.meta.dirname, 'asm-local.db')
const UPLOAD_DIR = path.join(import.meta.dirname, 'uploads')

fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const db = new DatabaseSync(DB_PATH)
db.exec('PRAGMA foreign_keys = ON;')

// ---------- Helpers ----------
const uuid = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()
const hashPw = (pw) => crypto.createHash('sha256').update(pw).digest('hex')

function makeJwt(userId, email) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const header = b64({ alg: 'HS256', typ: 'JWT' })
  const payload = b64({
    sub: userId,
    email,
    role: 'authenticated',
    aud: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  })
  return `${header}.${payload}.local-dev-sig`
}

function getUserFromAuth(req) {
  const auth = req.headers.authorization || ''
  const token = auth.replace(/^Bearer\s+/i, '').trim()
  if (!token || token === 'placeholder-anon-key') return null
  const parts = token.split('.')
  if (parts.length < 2) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return payload.sub ? { id: payload.sub, email: payload.email } : null
  } catch {
    return null
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Expose-Headers': 'Content-Range',
    ...extraHeaders,
  })
  res.end(body)
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks)
  return raw
}

// ---------- Schema & Seed ----------
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      avatar_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS roles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS permissions (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      module TEXT NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id TEXT NOT NULL,
      permission_id TEXT NOT NULL,
      PRIMARY KEY (role_id, permission_id)
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      user_id TEXT NOT NULL,
      role_id TEXT NOT NULL,
      assigned_by TEXT,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, role_id)
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      image_url TEXT,
      parent_id TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      contact_person TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      gstin TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sku TEXT NOT NULL UNIQUE,
      barcode TEXT,
      image_url TEXT,
      category_id TEXT,
      subcategory_id TEXT,
      brand TEXT,
      model TEXT,
      description TEXT,
      material TEXT,
      color TEXT,
      dimensions TEXT,
      weight TEXT,
      attributes TEXT NOT NULL DEFAULT '{}',
      purchase_price REAL NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
      selling_price REAL NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
      tax_rate REAL NOT NULL DEFAULT 18,
      current_quantity INTEGER NOT NULL DEFAULT 0 CHECK (current_quantity >= 0),
      min_stock_quantity INTEGER NOT NULL DEFAULT 5,
      supplier_id TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      address TEXT,
      city TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      purchase_number TEXT NOT NULL UNIQUE,
      supplier_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ordered',
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      additional_charges REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      purchase_date TEXT NOT NULL,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_items (
      id TEXT PRIMARY KEY,
      purchase_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      ordered_quantity INTEGER NOT NULL,
      received_quantity INTEGER NOT NULL DEFAULT 0,
      unit_cost REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      sale_number TEXT NOT NULL UNIQUE,
      customer_id TEXT,
      status TEXT NOT NULL DEFAULT 'completed',
      payment_status TEXT NOT NULL DEFAULT 'paid',
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      sale_date TEXT NOT NULL,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id TEXT PRIMARY KEY,
      sale_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      cost_price_snapshot REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      invoice_number TEXT NOT NULL UNIQUE,
      sale_id TEXT NOT NULL UNIQUE,
      customer_id TEXT,
      shop_snapshot TEXT NOT NULL DEFAULT '{}',
      gst_enabled INTEGER NOT NULL DEFAULT 1,
      gstin_snapshot TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_breakdown TEXT NOT NULL DEFAULT '{}',
      grand_total REAL NOT NULL DEFAULT 0,
      amount_paid REAL NOT NULL DEFAULT 0,
      outstanding_amount REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      issued_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      reference_type TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      amount REAL NOT NULL,
      direction TEXT NOT NULL,
      payment_date TEXT NOT NULL,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      movement_type TEXT NOT NULL,
      quantity_change INTEGER NOT NULL,
      previous_stock INTEGER NOT NULL,
      new_stock INTEGER NOT NULL,
      reference_type TEXT,
      reference_id TEXT,
      reason TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS returns (
      id TEXT PRIMARY KEY,
      return_number TEXT NOT NULL UNIQUE,
      sale_id TEXT NOT NULL,
      invoice_id TEXT,
      customer_id TEXT,
      return_type TEXT NOT NULL,
      reason TEXT NOT NULL,
      total_refund_amount REAL NOT NULL DEFAULT 0,
      refund_method TEXT NOT NULL DEFAULT 'cash',
      restock_items INTEGER NOT NULL DEFAULT 1,
      created_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS return_items (
      id TEXT PRIMARY KEY,
      return_id TEXT NOT NULL,
      sale_item_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      refund_amount REAL NOT NULL,
      restocked INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS expense_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category_id TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      description TEXT,
      receipt_url TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      reference_type TEXT,
      reference_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      table_name TEXT NOT NULL,
      record_id TEXT,
      old_data TEXT,
      new_data TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shop_settings (
      id TEXT PRIMARY KEY,
      shop_name TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      gst_enabled INTEGER NOT NULL DEFAULT 1,
      gstin TEXT,
      default_tax_rate REAL NOT NULL DEFAULT 18,
      currency_code TEXT NOT NULL DEFAULT 'INR',
      currency_symbol TEXT NOT NULL DEFAULT '₹',
      date_format TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      invoice_prefix TEXT NOT NULL DEFAULT 'INV',
      low_stock_default INTEGER NOT NULL DEFAULT 5,
      monthly_expense_budget REAL NOT NULL DEFAULT 150000,
      updated_at TEXT NOT NULL
    );
  `)

  const roleCount = db.prepare('SELECT COUNT(*) AS c FROM roles').get().c
  if (roleCount === 0) {
    const roles = [
      ['owner_admin', 'Owner / Admin', 'Full unrestricted access'],
      ['manager', 'Manager', 'Operations & inventory management'],
      ['sales_staff', 'Sales Staff', 'POS billing, invoices, customers'],
      ['inventory_staff', 'Inventory Staff', 'Products and stock adjustments'],
    ]
    const insRole = db.prepare('INSERT INTO roles (id, name, label, description) VALUES (?, ?, ?, ?)')
    const roleIds = {}
    for (const [name, label, desc] of roles) {
      const id = uuid()
      roleIds[name] = id
      insRole.run(id, name, label, desc)
    }

    const perms = [
      ['dashboard.view', 'dashboard'], ['products.read', 'products'], ['products.write', 'products'],
      ['categories.read', 'categories'], ['categories.write', 'categories'],
      ['inventory.read', 'inventory'], ['inventory.adjust', 'inventory'],
      ['purchases.read', 'purchases'], ['purchases.write', 'purchases'],
      ['sales.read', 'sales'], ['sales.write', 'sales'],
      ['invoices.read', 'invoices'], ['returns.read', 'returns'], ['returns.write', 'returns'],
      ['customers.read', 'customers'], ['customers.write', 'customers'],
      ['suppliers.read', 'suppliers'], ['suppliers.write', 'suppliers'],
      ['expenses.read', 'expenses'], ['expenses.write', 'expenses'],
      ['reports.sales', 'reports'], ['reports.inventory', 'reports'], ['reports.financial', 'reports'],
      ['staff.manage', 'staff'], ['settings.manage', 'settings'],
    ]
    const insPerm = db.prepare('INSERT INTO permissions (id, code, module, description) VALUES (?, ?, ?, ?)')
    const permIds = {}
    for (const [code, mod] of perms) {
      const id = uuid()
      permIds[code] = id
      insPerm.run(id, code, mod, code)
    }

    const insRP = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)')
    for (const code of Object.keys(permIds)) {
      insRP.run(roleIds.owner_admin, permIds[code])
    }
    for (const code of ['dashboard.view','products.read','products.write','categories.read','categories.write','inventory.read','inventory.adjust','purchases.read','purchases.write','sales.read','sales.write','invoices.read','returns.read','returns.write','customers.read','customers.write','suppliers.read','suppliers.write','expenses.read','expenses.write','reports.sales','reports.inventory']) {
      insRP.run(roleIds.manager, permIds[code])
    }
    for (const code of ['dashboard.view','products.read','categories.read','sales.read','sales.write','invoices.read','customers.read','customers.write']) {
      insRP.run(roleIds.sales_staff, permIds[code])
    }
    for (const code of ['dashboard.view','products.read','categories.read','inventory.read','inventory.adjust','reports.inventory']) {
      insRP.run(roleIds.inventory_staff, permIds[code])
    }

    // Default Owner Account
    const ownerId = uuid()
    const ts = nowIso()
    db.prepare('INSERT INTO auth_users (id, email, password_hash, full_name, created_at) VALUES (?, ?, ?, ?, ?)').run(
      ownerId, 'owner@asminteriors.in', hashPw('Admin@123'), 'ASM Owner', ts
    )
    db.prepare('INSERT INTO profiles (id, full_name, email, phone, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)').run(
      ownerId, 'ASM Owner', 'owner@asminteriors.in', '+91 98765 43210', ts, ts
    )
    db.prepare('INSERT INTO user_roles (user_id, role_id, assigned_by, created_at) VALUES (?, ?, ?, ?)').run(
      ownerId, roleIds.owner_admin, ownerId, ts
    )

    // Shop Settings
    db.prepare(`INSERT INTO shop_settings (id, shop_name, address, phone, email, gst_enabled, gstin, default_tax_rate, currency_code, currency_symbol, date_format, timezone, invoice_prefix, low_stock_default, monthly_expense_budget, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, 18, 'INR', '₹', 'DD/MM/YYYY', 'Asia/Kolkata', 'INV', 5, 150000, ?)`).run(
      uuid(), 'ASM Interiors', '124 MG Road, Indiranagar, Bengaluru, Karnataka 560038', '+91 98765 43210', 'hello@asminteriors.in', '29ABCDE1234F1Z5', ts
    )

    // Expense categories
    const insEC = db.prepare('INSERT INTO expense_categories (id, name, description, is_active) VALUES (?, ?, ?, 1)')
    for (const name of ['Rent', 'Electricity', 'Transport', 'Staff Salary', 'Maintenance', 'Marketing', 'Other']) {
      insEC.run(uuid(), name, `${name} expense`)
    }

    // Initial Categories
    const catLiving = uuid(), catBedroom = uuid(), catDining = uuid(), catOffice = uuid()
    const insCat = db.prepare('INSERT INTO categories (id, name, description, parent_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    insCat.run(catLiving, 'Living Room', 'Sofas, coffee tables, accent chairs', null, 'active', ts, ts)
    insCat.run(catBedroom, 'Bedroom', 'King & Queen beds, wardrobes, bedside tables', null, 'active', ts, ts)
    insCat.run(catDining, 'Dining', 'Dining tables, chairs, crockery units', null, 'active', ts, ts)
    insCat.run(catOffice, 'Office', 'Study desks, ergonomic chairs, bookshelves', null, 'active', ts, ts)

    // Initial Suppliers
    const sup1 = uuid(), sup2 = uuid()
    const insSup = db.prepare('INSERT INTO suppliers (id, name, contact_person, phone, email, address, gstin, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    insSup.run(sup1, 'Jodhpur Heritage Woodworks', 'Vikram Rathore', '+91 98290 11223', 'orders@jodhpurwood.in', 'RIICO Industrial Area, Jodhpur', '08ABCDE1234F1Z2', 'active', ts, ts)
    insSup.run(sup2, 'Malabar Teak & Living', 'Arjun Nair', '+91 94470 55667', 'sales@malabarteak.in', 'Ernakulam, Kochi', '32ABCDE1234F1Z8', 'active', ts, ts)

    // Initial Customers
    const cust1 = uuid(), cust2 = uuid()
    const insCust = db.prepare('INSERT INTO customers (id, name, phone, email, address, city, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    insCust.run(cust1, 'Rohan Sharma', '+91 98450 12345', 'rohan.sharma@example.com', 'HSR Layout Sector 2', 'Bengaluru', ts, ts)
    insCust.run(cust2, 'Priya Menon', '+91 99001 67890', 'priya.menon@example.com', 'Koramangala 4th Block', 'Bengaluru', ts, ts)

    // Initial Furniture Products
    const insProd = db.prepare(`INSERT INTO products (id, name, sku, category_id, brand, material, color, dimensions, attributes, purchase_price, selling_price, tax_rate, current_quantity, min_stock_quantity, supplier_id, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`)
    const p1 = uuid(), p2 = uuid(), p3 = uuid(), p4 = uuid(), p5 = uuid(), p6 = uuid()
    insProd.run(p1, 'Royal Teak 3-Seater Sofa', 'ASM-SOFA-001', catLiving, 'ASM Signature', 'Burma Teak & Bouclé', 'Warm Ivory', '220 x 92 x 84 cm', JSON.stringify({ sofa_type: '3-Seater', wood_type: 'Teak', seating_capacity: '3' }), 34000, 54900, 18, 8, 3, sup2, ts, ts)
    insProd.run(p2, 'Jodhpur Sheesham King Bed', 'ASM-BED-002', catBedroom, 'ASM Craft', 'Solid Sheesham Wood', 'Honey Walnut', '215 x 190 x 105 cm', JSON.stringify({ bed_size: 'King', wood_type: 'Sheesham', storage_type: 'Hydraulic' }), 28500, 46500, 18, 6, 3, sup1, ts, ts)
    insProd.run(p3, '6-Seater Marble Top Dining Set', 'ASM-DIN-003', catDining, 'ASM Signature', 'Italian Marble & Ashwood', 'Natural Oak', '180 x 95 x 76 cm', JSON.stringify({ table_dimensions: '180x95 cm', seating_capacity: '6' }), 42000, 68000, 18, 4, 2, sup2, ts, ts)
    insProd.run(p4, 'Nordic Cane Lounge Chair', 'ASM-CHR-004', catLiving, 'ASM Studio', 'Teak & Natural Rattan', 'Teak Natural', '72 x 76 x 80 cm', JSON.stringify({ wood_type: 'Teak', finish: 'Matte Oil' }), 9500, 16900, 18, 2, 4, sup1, ts, ts)
    insProd.run(p5, 'Executive Walnut Study Desk', 'ASM-DSK-005', catOffice, 'ASM Work', 'Walnut Veneer & Steel', 'Dark Espresso', '150 x 70 x 75 cm', JSON.stringify({ finish: 'Satin Lacquer' }), 14000, 23500, 18, 10, 3, sup1, ts, ts)
    insProd.run(p6, 'Fluted Teak Sideboard Console', 'ASM-CNS-006', catLiving, 'ASM Craft', 'Solid Teakwood', 'Golden Teak', '160 x 45 x 82 cm', JSON.stringify({ wood_type: 'Teak', storage_type: '4-Door Cabinet' }), 19000, 31500, 18, 0, 2, sup2, ts, ts)

    // Initial Opening Stock Movements
    const insSM = db.prepare(`INSERT INTO stock_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, reference_type, reason, created_by, created_at)
      VALUES (?, ?, 'opening', ?, 0, ?, 'manual', 'Initial showroom inventory', ?, ?)`)
    for (const [pid, qty] of [[p1, 8], [p2, 6], [p3, 4], [p4, 2], [p5, 10]]) {
      insSM.run(uuid(), pid, qty, qty, ownerId, ts)
    }
  }
}

initDb()

// ---------- Row Hydration & Relations ----------
const JSON_COLS = new Set(['attributes', 'shop_snapshot', 'tax_breakdown', 'old_data', 'new_data'])
const BOOL_COLS = new Set(['is_active', 'gst_enabled', 'is_read', 'restock_items', 'restocked'])

function hydrateRow(row) {
  if (!row) return row
  const out = { ...row }
  for (const k of Object.keys(out)) {
    if (JSON_COLS.has(k) && typeof out[k] === 'string') {
      try { out[k] = JSON.parse(out[k]) } catch {}
    }
    if (BOOL_COLS.has(k) && (out[k] === 0 || out[k] === 1)) {
      out[k] = out[k] === 1
    }
  }
  return out
}

function serializeValue(col, val) {
  if (val === undefined) return null
  if (JSON_COLS.has(col) && typeof val === 'object' && val !== null) return JSON.stringify(val)
  if (BOOL_COLS.has(col) && typeof val === 'boolean') return val ? 1 : 0
  return val
}

function attachRelations(table, rows, selectStr) {
  if (!selectStr || rows.length === 0) return rows
  return rows.map((r) => {
    const row = { ...r }
    if (table === 'user_roles' && selectStr.includes('roles(')) {
      row.roles = hydrateRow(db.prepare('SELECT id, name, label FROM roles WHERE id = ?').get(row.role_id))
    }
    if (table === 'role_permissions' && selectStr.includes('permissions(')) {
      row.permissions = hydrateRow(db.prepare('SELECT code FROM permissions WHERE id = ?').get(row.permission_id))
    }
    if (table === 'products') {
      if (selectStr.includes('category:categories')) {
        row.category = row.category_id ? db.prepare('SELECT id, name FROM categories WHERE id = ?').get(row.category_id) : null
      }
      if (selectStr.includes('subcategory:categories')) {
        row.subcategory = row.subcategory_id ? db.prepare('SELECT id, name FROM categories WHERE id = ?').get(row.subcategory_id) : null
      }
      if (selectStr.includes('supplier:suppliers')) {
        row.supplier = row.supplier_id ? db.prepare('SELECT id, name FROM suppliers WHERE id = ?').get(row.supplier_id) : null
      }
    }
    if (table === 'stock_movements') {
      if (selectStr.includes('product:products')) {
        row.product = db.prepare('SELECT id, name, sku FROM products WHERE id = ?').get(row.product_id) || null
      }
      if (selectStr.includes('actor:profiles')) {
        row.actor = row.created_by ? db.prepare('SELECT id, full_name FROM profiles WHERE id = ?').get(row.created_by) : null
      }
    }
    if (table === 'purchases') {
      if (selectStr.includes('supplier:suppliers')) {
        row.supplier = db.prepare('SELECT id, name, phone, gstin FROM suppliers WHERE id = ?').get(row.supplier_id) || null
      }
      if (selectStr.includes('items:purchase_items')) {
        const items = db.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(row.id).map(hydrateRow)
        row.items = items.map((it) => ({
          ...it,
          product: db.prepare('SELECT id, name, sku FROM products WHERE id = ?').get(it.product_id) || null,
        }))
      }
    }
    if (table === 'sales') {
      if (selectStr.includes('customer:customers')) {
        row.customer = row.customer_id ? db.prepare('SELECT id, name, phone, city FROM customers WHERE id = ?').get(row.customer_id) : null
      }
      if (selectStr.includes('items:sale_items')) {
        const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(row.id).map(hydrateRow)
        row.items = items.map((it) => ({
          ...it,
          product: db.prepare('SELECT id, name, sku, image_url FROM products WHERE id = ?').get(it.product_id) || null,
        }))
      }
      if (selectStr.includes('invoice:invoices')) {
        row.invoice = hydrateRow(db.prepare('SELECT * FROM invoices WHERE sale_id = ?').get(row.id)) || null
      }
    }
    if (table === 'invoices') {
      if (selectStr.includes('customer:customers')) {
        row.customer = row.customer_id ? hydrateRow(db.prepare('SELECT * FROM customers WHERE id = ?').get(row.customer_id)) : null
      }
      if (selectStr.includes('sale:sales')) {
        const sale = hydrateRow(db.prepare('SELECT * FROM sales WHERE id = ?').get(row.sale_id))
        if (sale) {
          const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(sale.id).map(hydrateRow)
          sale.items = items.map((it) => ({
            ...it,
            product: db.prepare('SELECT id, name, sku FROM products WHERE id = ?').get(it.product_id) || null,
          }))
        }
        row.sale = sale || null
      }
    }
    if (table === 'returns') {
      if (selectStr.includes('sale:sales')) {
        row.sale = db.prepare('SELECT id, sale_number FROM sales WHERE id = ?').get(row.sale_id) || null
      }
      if (selectStr.includes('customer:customers')) {
        row.customer = row.customer_id ? db.prepare('SELECT id, name FROM customers WHERE id = ?').get(row.customer_id) : null
      }
      if (selectStr.includes('items:return_items')) {
        const items = db.prepare('SELECT * FROM return_items WHERE return_id = ?').all(row.id).map(hydrateRow)
        row.items = items.map((it) => ({
          ...it,
          product: db.prepare('SELECT id, name, sku FROM products WHERE id = ?').get(it.product_id) || null,
        }))
      }
    }
    if (table === 'expenses' && selectStr.includes('category:expense_categories')) {
      row.category = hydrateRow(db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(row.category_id)) || null
    }
    if (table === 'audit_logs' && selectStr.includes('actor:profiles')) {
      row.actor = row.user_id ? db.prepare('SELECT id, full_name, email FROM profiles WHERE id = ?').get(row.user_id) : null
    }
    return row
  })
}

// ---------- Query Filter Parser ----------
function buildWhere(searchParams) {
  const clauses = []
  const values = []
  const reserved = new Set(['select', 'order', 'limit', 'offset'])

  for (const [key, rawVal] of searchParams.entries()) {
    if (reserved.has(key)) continue
    if (key === 'or') {
      // e.g. (name.ilike.%foo%,sku.ilike.%foo%)
      const inner = rawVal.replace(/^\(/, '').replace(/\)$/, '')
      const parts = inner.split(',')
      const orClauses = []
      for (const p of parts) {
        const m = p.match(/^([a-zA-Z0-9_]+)\.ilike\.(.+)$/)
        if (m) {
          orClauses.push(`${m[1]} LIKE ? COLLATE NOCASE`)
          values.push(m[2])
        }
      }
      if (orClauses.length) clauses.push(`(${orClauses.join(' OR ')})`)
      continue
    }

    if (rawVal.startsWith('eq.')) {
      let v = rawVal.slice(3)
      if (v === 'true') v = 1
      else if (v === 'false') v = 0
      clauses.push(`${key} = ?`)
      values.push(v)
    } else if (rawVal.startsWith('neq.')) {
      clauses.push(`${key} != ?`)
      values.push(rawVal.slice(4))
    } else if (rawVal.startsWith('gte.')) {
      clauses.push(`${key} >= ?`)
      values.push(rawVal.slice(4))
    } else if (rawVal.startsWith('lte.')) {
      clauses.push(`${key} <= ?`)
      values.push(rawVal.slice(4))
    } else if (rawVal.startsWith('ilike.')) {
      clauses.push(`${key} LIKE ? COLLATE NOCASE`)
      values.push(rawVal.slice(6))
    } else if (rawVal.startsWith('in.(')) {
      const list = rawVal.slice(4, -1).split(',').filter(Boolean)
      if (list.length === 0) {
        clauses.push('1 = 0')
      } else {
        clauses.push(`${key} IN (${list.map(() => '?').join(',')})`)
        values.push(...list)
      }
    }
  }

  return {
    sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    values,
  }
}

// ---------- RPC Handlers ----------
function runRpc(fnName, body, user) {
  const userId = user?.id || null
  const ts = nowIso()

  if (fnName === 'confirm_sale') {
    const items = body.p_items || []
    if (!items.length) throw new Error('Cart cannot be empty')

    db.exec('BEGIN IMMEDIATE')
    try {
      const settings = db.prepare('SELECT * FROM shop_settings LIMIT 1').get()
      const gstEnabled = Boolean(settings?.gst_enabled ?? 1)
      let subtotal = 0
      let totalTax = 0
      const prepared = []

      for (const item of items) {
        const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id)
        if (!prod) throw new Error('Product not found')
        if (prod.status !== 'active') throw new Error(`Product "${prod.name}" is not active`)
        const qty = Number(item.quantity)
        if (!qty || qty <= 0) throw new Error('Quantity must be greater than zero')
        if (prod.current_quantity < qty) {
          throw new Error(`Insufficient stock for "${prod.name}". Available: ${prod.current_quantity}, Requested: ${qty}`)
        }
        const disc = Math.max(Number(item.discount_amount || 0), 0)
        const base = Math.max(prod.selling_price * qty - disc, 0)
        const tax = gstEnabled ? Number(((base * prod.tax_rate) / 100).toFixed(2)) : 0
        subtotal += base
        totalTax += tax
        prepared.push({ prod, qty, disc, base, tax, lineTotal: base + tax })
      }

      const orderDisc = Math.max(Number(body.p_discount_amount || 0), 0)
      const grandTotal = Math.max(subtotal - orderDisc + totalTax, 0)
      let paid = Math.max(Number(body.p_amount_paid || 0), 0)
      let paymentStatus = 'unpaid'
      if (paid >= grandTotal) {
        paymentStatus = 'paid'
        paid = grandTotal
      } else if (paid > 0) {
        paymentStatus = 'partially_paid'
      }

      const saleId = uuid()
      const saleNum = `SAL-${Date.now().toString().slice(-6)}`
      const invId = uuid()
      const invNum = `${settings?.invoice_prefix || 'INV'}-${Date.now().toString().slice(-6)}`

      db.prepare(`INSERT INTO sales (id, sale_number, customer_id, status, payment_status, subtotal, discount_amount, tax_amount, total_amount, paid_amount, sale_date, notes, created_by, created_at, updated_at)
        VALUES (?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        saleId, saleNum, body.p_customer_id || null, paymentStatus, subtotal, orderDisc, totalTax, grandTotal, paid, ts, body.p_notes || null, userId, ts, ts
      )

      const insItem = db.prepare(`INSERT INTO sale_items (id, sale_id, product_id, quantity, unit_price, cost_price_snapshot, discount_amount, tax_rate, tax_amount, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      const updProd = db.prepare('UPDATE products SET current_quantity = ?, updated_at = ? WHERE id = ?')
      const insSM = db.prepare(`INSERT INTO stock_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, reference_type, reference_id, reason, created_by, created_at)
        VALUES (?, ?, 'sale', ?, ?, ?, 'sale', ?, ?, ?, ?)`)
      const insNotif = db.prepare(`INSERT INTO notifications (id, type, title, message, reference_type, reference_id, is_read, created_at) VALUES (?, ?, ?, ?, 'product', ?, 0, ?)`)

      for (const it of prepared) {
        insItem.run(uuid(), saleId, it.prod.id, it.qty, it.prod.selling_price, it.prod.purchase_price, it.disc, gstEnabled ? it.prod.tax_rate : 0, it.tax, it.lineTotal)
        const newStock = it.prod.current_quantity - it.qty
        updProd.run(newStock, ts, it.prod.id)
        insSM.run(uuid(), it.prod.id, -it.qty, it.prod.current_quantity, newStock, saleId, `Sale ${saleNum}`, userId, ts)
        if (newStock === 0) {
          insNotif.run(uuid(), 'out_of_stock', `Out of stock: ${it.prod.name}`, `${it.prod.name} (${it.prod.sku}) is now out of stock.`, it.prod.id, ts)
        } else if (newStock <= it.prod.min_stock_quantity) {
          insNotif.run(uuid(), 'low_stock', `Low stock: ${it.prod.name}`, `${it.prod.name} has ${newStock} units left.`, it.prod.id, ts)
        }
      }

      if (paid > 0) {
        db.prepare(`INSERT INTO payments (id, reference_type, reference_id, payment_method, amount, direction, payment_date, created_by, created_at)
          VALUES (?, 'sale', ?, ?, ?, 'in', ?, ?, ?)`).run(uuid(), saleId, body.p_payment_method || 'cash', paid, ts, userId, ts)
      }

      const cgst = Number((totalTax / 2).toFixed(2))
      const sgst = Number((totalTax - cgst).toFixed(2))
      db.prepare(`INSERT INTO invoices (id, invoice_number, sale_id, customer_id, shop_snapshot, gst_enabled, gstin_snapshot, subtotal, discount_amount, tax_breakdown, grand_total, amount_paid, outstanding_amount, payment_method, issued_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        invId, invNum, saleId, body.p_customer_id || null,
        JSON.stringify({
          shop_name: settings?.shop_name || 'ASM Interiors',
          address: settings?.address || '',
          phone: settings?.phone || '',
          email: settings?.email || '',
          gstin: settings?.gstin || null,
        }),
        gstEnabled ? 1 : 0, settings?.gstin || null, subtotal, orderDisc,
        JSON.stringify({ cgst, sgst, total_tax: totalTax }), grandTotal, paid, Math.max(grandTotal - paid, 0),
        body.p_payment_method || 'cash', ts
      )

      db.prepare('INSERT INTO audit_logs (id, user_id, action, table_name, record_id, new_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        uuid(), userId, 'confirm_sale', 'sales', saleId, JSON.stringify({ sale_number: saleNum, invoice_number: invNum, total_amount: grandTotal }), ts
      )

      db.exec('COMMIT')
      return { sale_id: saleId, sale_number: saleNum, invoice_id: invId, invoice_number: invNum, total_amount: grandTotal }
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  if (fnName === 'adjust_stock') {
    db.exec('BEGIN IMMEDIATE')
    try {
      const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(body.p_product_id)
      if (!prod) throw new Error('Product not found')
      const change = Number(body.p_quantity_change)
      if (!change) throw new Error('Quantity change cannot be zero')
      const newStock = prod.current_quantity + change
      if (newStock < 0) throw new Error(`Operation would result in negative stock (current: ${prod.current_quantity}, change: ${change})`)

      db.prepare('UPDATE products SET current_quantity = ?, updated_at = ? WHERE id = ?').run(newStock, ts, prod.id)
      db.prepare(`INSERT INTO stock_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, reference_type, reason, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?)`).run(
        uuid(), prod.id, body.p_movement_type, change, prod.current_quantity, newStock, body.p_reason, userId, ts
      )
      db.prepare('INSERT INTO audit_logs (id, user_id, action, table_name, record_id, new_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        uuid(), userId, 'adjust_stock', 'products', prod.id, JSON.stringify({ movement_type: body.p_movement_type, change, new_stock: newStock }), ts
      )
      db.exec('COMMIT')
      return { product_id: prod.id, previous_stock: prod.current_quantity, new_stock: newStock }
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  if (fnName === 'receive_purchase') {
    db.exec('BEGIN IMMEDIATE')
    try {
      const po = db.prepare('SELECT * FROM purchases WHERE id = ?').get(body.p_purchase_id)
      if (!po) throw new Error('Purchase order not found')
      if (po.status === 'cancelled' || po.status === 'received') throw new Error(`Cannot receive stock for ${po.status} purchase`)

      let anyRecv = false
      for (const item of body.p_items || []) {
        const recv = Number(item.receive_qty || 0)
        if (recv <= 0) continue
        const pi = db.prepare('SELECT * FROM purchase_items WHERE id = ? AND purchase_id = ?').get(item.purchase_item_id, po.id)
        if (!pi) throw new Error('Purchase item not found')
        if (pi.received_quantity + recv > pi.ordered_quantity) throw new Error('Cannot receive more than ordered quantity')
        const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(pi.product_id)
        const newStock = prod.current_quantity + recv
        db.prepare('UPDATE purchase_items SET received_quantity = received_quantity + ? WHERE id = ?').run(recv, pi.id)
        db.prepare('UPDATE products SET current_quantity = ?, purchase_price = ?, updated_at = ? WHERE id = ?').run(newStock, pi.unit_cost, ts, prod.id)
        db.prepare(`INSERT INTO stock_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, reference_type, reference_id, reason, created_by, created_at)
          VALUES (?, ?, 'purchase_received', ?, ?, ?, 'purchase', ?, ?, ?, ?)`).run(
          uuid(), prod.id, recv, prod.current_quantity, newStock, po.id, body.p_notes || `Received ${po.purchase_number}`, userId, ts
        )
        anyRecv = true
      }

      const pending = db.prepare('SELECT COUNT(*) AS c FROM purchase_items WHERE purchase_id = ? AND received_quantity < ordered_quantity').get(po.id).c
      const allReceived = pending === 0
      const pay = Math.max(Number(body.p_payment_amount || 0), 0)
      if (pay > 0) {
        db.prepare(`INSERT INTO payments (id, reference_type, reference_id, payment_method, amount, direction, payment_date, notes, created_by, created_at)
          VALUES (?, 'purchase', ?, ?, ?, 'out', ?, ?, ?, ?)`).run(uuid(), po.id, body.p_payment_method || 'bank_transfer', pay, ts, body.p_notes || null, userId, ts)
      }
      const nextStatus = allReceived ? 'received' : anyRecv ? 'partially_received' : po.status
      db.prepare('UPDATE purchases SET status = ?, paid_amount = MIN(total_amount, paid_amount + ?), updated_at = ? WHERE id = ?').run(
        nextStatus, pay, ts, po.id
      )
      db.exec('COMMIT')
      return { purchase_id: po.id, all_received: allReceived }
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  if (fnName === 'process_return') {
    db.exec('BEGIN IMMEDIATE')
    try {
      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(body.p_sale_id)
      if (!sale) throw new Error('Sale not found')
      const inv = db.prepare('SELECT * FROM invoices WHERE sale_id = ?').get(sale.id)
      const retId = uuid()
      const retNum = `RET-${Date.now().toString().slice(-6)}`
      let totalRefund = 0
      const items = []

      for (const it of body.p_items || []) {
        const qty = Number(it.quantity)
        if (!qty || qty <= 0) throw new Error('Return quantity must be positive')
        const si = db.prepare('SELECT * FROM sale_items WHERE id = ? AND sale_id = ?').get(it.sale_item_id, sale.id)
        if (!si) throw new Error('Sale item not found')
        const prevRet = db.prepare('SELECT COALESCE(SUM(quantity), 0) AS q FROM return_items WHERE sale_item_id = ?').get(si.id).q
        if (prevRet + qty > si.quantity) throw new Error('Return quantity exceeds remaining returnable quantity')
        const unitRefund = Number((si.line_total / si.quantity).toFixed(2))
        const lineRefund = unitRefund * qty
        totalRefund += lineRefund
        items.push({ si, qty, lineRefund })
      }

      db.prepare(`INSERT INTO returns (id, return_number, sale_id, invoice_id, customer_id, return_type, reason, total_refund_amount, refund_method, restock_items, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, 'partial', ?, ?, ?, ?, ?, ?)`).run(
        retId, retNum, sale.id, inv?.id || null, sale.customer_id || null, body.p_reason, totalRefund, body.p_refund_method || 'cash', body.p_restock_items ? 1 : 0, userId, ts
      )

      for (const x of items) {
        db.prepare('INSERT INTO return_items (id, return_id, sale_item_id, product_id, quantity, refund_amount, restocked) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          uuid(), retId, x.si.id, x.si.product_id, x.qty, x.lineRefund, body.p_restock_items ? 1 : 0
        )
        if (body.p_restock_items) {
          const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(x.si.product_id)
          const newStock = prod.current_quantity + x.qty
          db.prepare('UPDATE products SET current_quantity = ?, updated_at = ? WHERE id = ?').run(newStock, ts, prod.id)
          db.prepare(`INSERT INTO stock_movements (id, product_id, movement_type, quantity_change, previous_stock, new_stock, reference_type, reference_id, reason, created_by, created_at)
            VALUES (?, ?, 'customer_return', ?, ?, ?, 'return', ?, ?, ?, ?)`).run(
            uuid(), prod.id, x.qty, prod.current_quantity, newStock, retId, `Return ${retNum}: ${body.p_reason}`, userId, ts
          )
        }
      }

      if (totalRefund > 0) {
        db.prepare(`INSERT INTO payments (id, reference_type, reference_id, payment_method, amount, direction, payment_date, notes, created_by, created_at)
          VALUES (?, 'return', ?, ?, ?, 'out', ?, ?, ?, ?)`).run(uuid(), retId, body.p_refund_method || 'cash', totalRefund, ts, body.p_reason, userId, ts)
      }

      const remainingUnreturned = db.prepare(`
        SELECT COUNT(*) AS c FROM sale_items si
        WHERE si.sale_id = ? AND si.quantity > COALESCE((SELECT SUM(ri.quantity) FROM return_items ri WHERE ri.sale_item_id = si.id), 0)
      `).get(sale.id).c
      const full = remainingUnreturned === 0
      db.prepare('UPDATE returns SET return_type = ? WHERE id = ?').run(full ? 'full' : 'partial', retId)
      db.prepare('UPDATE sales SET status = ?, payment_status = ?, updated_at = ? WHERE id = ?').run(
        full ? 'returned' : 'partially_returned', full ? 'refunded' : sale.payment_status, ts, sale.id
      )

      db.exec('COMMIT')
      return { return_id: retId, return_number: retNum, total_refund: totalRefund }
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  throw new Error(`Unknown RPC: ${fnName}`)
}

// ---------- HTTP Server ----------
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    })
    return res.end()
  }

  const url = new URL(req.url, `http://localhost:${PORT}`)
  const pathname = url.pathname

  try {
    // 1. Auth Endpoints
    if (pathname === '/auth/v1/token' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
      const user = db.prepare('SELECT * FROM auth_users WHERE email = ?').get(body.email)
      if (!user || user.password_hash !== hashPw(body.password || '')) {
        return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' })
      }
      const token = makeJwt(user.id, user.email)
      return sendJson(res, 200, {
        access_token: token,
        token_type: 'bearer',
        expires_in: 604800,
        refresh_token: token,
        user: { id: user.id, email: user.email, user_metadata: { full_name: user.full_name } },
      })
    }

    if (pathname === '/auth/v1/signup' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
      const exists = db.prepare('SELECT id FROM auth_users WHERE email = ?').get(body.email)
      if (exists) return sendJson(res, 400, { msg: 'User already registered' })

      const id = uuid()
      const ts = nowIso()
      const fullName = body.data?.full_name || body.email.split('@')[0]
      db.prepare('INSERT INTO auth_users (id, email, password_hash, full_name, created_at) VALUES (?, ?, ?, ?, ?)').run(
        id, body.email, hashPw(body.password), fullName, ts
      )
      db.prepare('INSERT INTO profiles (id, full_name, email, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)').run(
        id, fullName, body.email, ts, ts
      )
      const urCount = db.prepare('SELECT COUNT(*) AS c FROM user_roles').get().c
      const roleName = urCount === 0 ? 'owner_admin' : 'sales_staff'
      const role = db.prepare('SELECT id FROM roles WHERE name = ?').get(roleName)
      if (role) {
        db.prepare('INSERT INTO user_roles (user_id, role_id, created_at) VALUES (?, ?, ?)').run(id, role.id, ts)
      }
      const token = makeJwt(id, body.email)
      return sendJson(res, 200, {
        access_token: token,
        token_type: 'bearer',
        expires_in: 604800,
        refresh_token: token,
        user: { id, email: body.email, user_metadata: { full_name: fullName } },
      })
    }

    if (pathname === '/auth/v1/user' && req.method === 'GET') {
      const user = getUserFromAuth(req)
      if (!user) return sendJson(res, 401, { msg: 'Unauthorized' })
      return sendJson(res, 200, { id: user.id, email: user.email })
    }

    if (pathname === '/auth/v1/logout' && req.method === 'POST') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*' })
      return res.end()
    }

    // 2. Storage Endpoints
    if (pathname.startsWith('/storage/v1/object/public/')) {
      const rel = pathname.replace('/storage/v1/object/public/', '')
      const full = path.join(UPLOAD_DIR, rel)
      if (!fs.existsSync(full)) return sendJson(res, 404, { error: 'Not found' })
      const ext = path.extname(full).toLowerCase()
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.pdf' ? 'application/pdf' : 'image/jpeg'
      res.writeHead(200, { 'Content-Type': mime, 'Access-Control-Allow-Origin': '*' })
      return fs.createReadStream(full).pipe(res)
    }

    if (pathname.startsWith('/storage/v1/object/') && req.method === 'POST') {
      const rel = pathname.replace('/storage/v1/object/', '')
      const full = path.join(UPLOAD_DIR, rel)
      fs.mkdirSync(path.dirname(full), { recursive: true })
      const buf = await readBody(req)
      fs.writeFileSync(full, buf)
      return sendJson(res, 200, { Key: rel })
    }

    // 3. RPC Endpoints
    if (pathname.startsWith('/rest/v1/rpc/') && req.method === 'POST') {
      const fnName = pathname.replace('/rest/v1/rpc/', '')
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
      const user = getUserFromAuth(req)
      const result = runRpc(fnName, body, user)
      return sendJson(res, 200, result)
    }

    // 4. PostgREST Table Endpoints
    if (pathname.startsWith('/rest/v1/')) {
      const table = pathname.replace('/rest/v1/', '')
      const user = getUserFromAuth(req)
      const accept = req.headers.accept || ''
      const prefer = req.headers.prefer || ''
      const isSingleObj = accept.includes('application/vnd.pgrst.object+json')

      if (req.method === 'GET') {
        const where = buildWhere(url.searchParams)
        const orderParam = url.searchParams.get('order')
        let orderSql = ''
        if (orderParam) {
          const [col, dir] = orderParam.split('.')
          orderSql = `ORDER BY ${col} ${dir?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC'}`
        }

        const total = db.prepare(`SELECT COUNT(*) AS c FROM ${table} ${where.sql}`).get(...where.values).c
        let limitSql = ''
        let start = 0
        const rangeHdr = req.headers.range
        if (rangeHdr) {
          const [a, b] = rangeHdr.split('-').map(Number)
          start = a || 0
          const count = (b || 0) - start + 1
          limitSql = `LIMIT ${count} OFFSET ${start}`
        } else if (url.searchParams.has('limit')) {
          limitSql = `LIMIT ${Number(url.searchParams.get('limit'))}`
        }

        const rawRows = db.prepare(`SELECT * FROM ${table} ${where.sql} ${orderSql} ${limitSql}`).all(...where.values)
        const hydrated = rawRows.map(hydrateRow)
        const withRelations = attachRelations(table, hydrated, url.searchParams.get('select') || '')

        const headers = {}
        if (prefer.includes('count=exact')) {
          const end = withRelations.length ? start + withRelations.length - 1 : 0
          headers['Content-Range'] = `${start}-${end}/${total}`
        }

        if (isSingleObj) {
          if (withRelations.length === 0) return sendJson(res, 406, { message: 'Row not found' })
          return sendJson(res, 200, withRelations[0], headers)
        }
        return sendJson(res, 200, withRelations, headers)
      }

      if (req.method === 'POST') {
        const raw = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const rows = Array.isArray(raw) ? raw : [raw]
        const inserted = []
        const ts = nowIso()

        for (const item of rows) {
          const record = { ...item }
          const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name)
          if (cols.includes('id') && !record.id) record.id = uuid()
          if (cols.includes('created_at') && !record.created_at) record.created_at = ts
          if (cols.includes('updated_at') && !record.updated_at) record.updated_at = ts
          if (cols.includes('created_by') && !record.created_by && user) record.created_by = user.id
          if (cols.includes('issued_at') && !record.issued_at) record.issued_at = ts
          if (cols.includes('purchase_date') && !record.purchase_date) record.purchase_date = ts
          if (cols.includes('payment_date') && !record.payment_date) record.payment_date = ts

          const keys = Object.keys(record).filter((k) => cols.includes(k))
          const placeholders = keys.map(() => '?').join(',')
          const vals = keys.map((k) => serializeValue(k, record[k]))
          db.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${placeholders})`).run(...vals)
          if (record.id) {
            inserted.push(hydrateRow(db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(record.id)))
          } else {
            inserted.push(record)
          }
        }

        if (isSingleObj) return sendJson(res, 201, inserted[0])
        return sendJson(res, 201, inserted)
      }

      if (req.method === 'PATCH') {
        const patch = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const where = buildWhere(url.searchParams)
        const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name)
        if (cols.includes('updated_at')) patch.updated_at = nowIso()
        const keys = Object.keys(patch).filter((k) => cols.includes(k))
        const setSql = keys.map((k) => `${k} = ?`).join(', ')
        const vals = keys.map((k) => serializeValue(k, patch[k]))
        db.prepare(`UPDATE ${table} SET ${setSql} ${where.sql}`).run(...vals, ...where.values)

        if (prefer.includes('return=representation') || isSingleObj) {
          const rows = db.prepare(`SELECT * FROM ${table} ${where.sql}`).all(...where.values).map(hydrateRow)
          return sendJson(res, 200, isSingleObj ? rows[0] : rows)
        }
        return sendJson(res, 200, [])
      }

      if (req.method === 'DELETE') {
        const where = buildWhere(url.searchParams)
        db.prepare(`DELETE FROM ${table} ${where.sql}`).run(...where.values)
        return sendJson(res, 200, [])
      }
    }

    sendJson(res, 404, { error: 'Not found' })
  } catch (err) {
    const msg = err?.message || 'Database error'
    const code = msg.includes('UNIQUE constraint failed') ? '23505' : '40000'
    sendJson(res, 400, { message: msg, code })
  }
})

server.listen(PORT, () => {
  console.log(`ASM Local SQLite DB Server running at http://localhost:${PORT}`)
  console.log(`Database file: ${DB_PATH}`)
  console.log(`Default Owner login: owner@asminteriors.in / Admin@123`)
})
