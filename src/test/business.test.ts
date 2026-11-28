import { describe, it, expect } from 'vitest'
import { formatDateIN, formatINR, formatNumberIN } from '@/lib/formatters'
import {
  productSchema,
  supplierSchema,
  stockAdjustmentSchema,
  shopSettingsSchema,
} from '@/schemas'

describe('Indian Formatting & Localization', () => {
  it('formats INR with Indian lakh/crore grouping', () => {
    expect(formatINR(125000)).toBe('₹1,25,000.00')
    expect(formatINR(0)).toBe('₹0.00')
  })

  it('formats numbers in en-IN grouping', () => {
    expect(formatNumberIN(1050000)).toBe('10,50,000')
  })

  it('formats dates as DD/MM/YYYY in Asia/Kolkata', () => {
    expect(formatDateIN('2026-04-17T10:00:00.000Z')).toBe('17/04/2026')
    expect(formatDateIN(null)).toBe('—')
  })
})

describe('Zod Business Validation Schemas', () => {
  it('rejects negative product prices or negative stock', () => {
    const res = productSchema.safeParse({
      name: 'Teak Sofa',
      sku: 'SOFA-01',
      purchase_price: -100,
      selling_price: 25000,
      current_quantity: -1,
    })
    expect(res.success).toBe(false)
  })

  it('rejects invalid SKU characters', () => {
    const res = productSchema.safeParse({
      name: 'Teak Sofa',
      sku: 'SOFA 01!',
      purchase_price: 15000,
      selling_price: 25000,
    })
    expect(res.success).toBe(false)
  })

  it('validates optional 15-char Indian GSTIN on suppliers', () => {
    expect(
      supplierSchema.safeParse({ name: 'Jodhpur Woodworks', gstin: '29ABCDE1234F1Z5' }).success
    ).toBe(true)
    expect(
      supplierSchema.safeParse({ name: 'Jodhpur Woodworks', gstin: 'INVALIDGST' }).success
    ).toBe(false)
    expect(supplierSchema.safeParse({ name: 'Jodhpur Woodworks', gstin: '' }).success).toBe(true)
  })

  it('rejects zero quantity change in stock adjustments', () => {
    const res = stockAdjustmentSchema.safeParse({
      product_id: '00000000-0000-0000-0000-000000000001',
      movement_type: 'adjustment',
      quantity_change: 0,
      reason: 'Check',
    })
    expect(res.success).toBe(false)
  })

  it('validates shop settings with GST enabled', () => {
    const res = shopSettingsSchema.safeParse({
      shop_name: 'Aura Timber',
      address: 'MG Road, Bengaluru',
      phone: '+91 9876543210',
      email: 'hello@auratimber.in',
      gst_enabled: true,
      gstin: '29ABCDE1234F1Z5',
      default_tax_rate: 18,
    })
    expect(res.success).toBe(true)
  })
})
