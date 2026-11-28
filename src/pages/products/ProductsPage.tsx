import * as React from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Archive, Download, Edit3, Eye, Plus, Search, Upload } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import {
  archiveProduct,
  listCategories,
  listProducts,
  saveProduct,
  uploadProductImage,
} from '@/services/products.service'
import { listSuppliers } from '@/services/parties.service'
import { listStockMovements } from '@/services/inventory.service'
import { productSchema } from '@/schemas'
import { exportToCsv } from '@/lib/csv'
import { formatDateTimeIN, formatINR } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/ui/badge'
import { Pagination } from '@/components/common/Pagination'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import type { Product } from '@/types/database'

type ProductFormValues = z.infer<typeof productSchema>

export function ProductsPage() {
  const [searchParams] = useSearchParams()
  const { hasPermission } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()

  const [search, setSearch] = React.useState(searchParams.get('q') ?? '')
  const [categoryId, setCategoryId] = React.useState('')
  const [stockFilter, setStockFilter] = React.useState<'all' | 'low' | 'out'>('all')
  const [page, setPage] = React.useState(1)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Product | null>(null)
  const [viewing, setViewing] = React.useState<Product | null>(null)
  const [archiving, setArchiving] = React.useState<Product | null>(null)
  const [imageUrl, setImageUrl] = React.useState<string | null>(null)
  const [uploadingImg, setUploadingImg] = React.useState(false)

  const canWrite = hasPermission('products.write')

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => listCategories(false),
  })

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => listSuppliers('', false),
  })

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['products', search, categoryId, stockFilter, page],
    queryFn: () =>
      listProducts({
        search,
        categoryId: categoryId || undefined,
        stockFilter,
        page,
        pageSize: 15,
      }),
  })

  const { data: productMovements } = useQuery({
    queryKey: ['product-movements', viewing?.id],
    queryFn: () => listStockMovements({ productId: viewing!.id, pageSize: 10 }),
    enabled: Boolean(viewing?.id),
  })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema) as never,
  })

  const openCreate = () => {
    setEditing(null)
    setImageUrl(null)
    reset({
      name: '',
      sku: '',
      barcode: '',
      category_id: null,
      subcategory_id: null,
      brand: '',
      model: '',
      description: '',
      material: '',
      color: '',
      dimensions: '',
      weight: '',
      purchase_price: 0,
      selling_price: 0,
      tax_rate: 18,
      current_quantity: 0,
      min_stock_quantity: 5,
      supplier_id: null,
      status: 'active',
      attributes: {},
    })
    setFormOpen(true)
  }

  const openEdit = (p: Product) => {
    setEditing(p)
    setImageUrl(p.image_url)
    reset({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode ?? '',
      category_id: p.category_id,
      subcategory_id: p.subcategory_id,
      brand: p.brand ?? '',
      model: p.model ?? '',
      description: p.description ?? '',
      material: p.material ?? '',
      color: p.color ?? '',
      dimensions: p.dimensions ?? '',
      weight: p.weight ?? '',
      purchase_price: p.purchase_price,
      selling_price: p.selling_price,
      tax_rate: p.tax_rate,
      current_quantity: p.current_quantity,
      min_stock_quantity: p.min_stock_quantity,
      supplier_id: p.supplier_id,
      status: p.status,
      attributes: p.attributes ?? {},
    })
    setFormOpen(true)
  }

  const saveMut = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      return saveProduct(
        {
          name: values.name,
          sku: values.sku.toUpperCase(),
          barcode: values.barcode || null,
          image_url: imageUrl,
          category_id: values.category_id || null,
          subcategory_id: values.subcategory_id || null,
          brand: values.brand || null,
          model: values.model || null,
          description: values.description || null,
          material: values.material || null,
          color: values.color || null,
          dimensions: values.dimensions || null,
          weight: values.weight || null,
          attributes: values.attributes ?? {},
          purchase_price: values.purchase_price,
          selling_price: values.selling_price,
          tax_rate: values.tax_rate,
          current_quantity: values.current_quantity,
          min_stock_quantity: values.min_stock_quantity,
          supplier_id: values.supplier_id || null,
          status: values.status,
        },
        editing?.id
      )
    },
    onSuccess: () => {
      toast({ title: editing ? 'Product updated' : 'Product added', variant: 'success' })
      setFormOpen(false)
      qc.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (err: Error) => {
      toast({ title: 'Failed to save product', description: err.message, variant: 'error' })
    },
  })

  const archiveMut = useMutation({
    mutationFn: (id: string) => archiveProduct(id),
    onSuccess: () => {
      toast({ title: 'Product archived', variant: 'success' })
      setArchiving(null)
      qc.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (err: Error) => {
      toast({ title: 'Error', description: err.message, variant: 'error' })
    },
  })

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setUploadingImg(true)
      const url = await uploadProductImage(file)
      setImageUrl(url)
      toast({ title: 'Image uploaded', variant: 'success' })
    } catch (err) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'error' })
    } finally {
      setUploadingImg(false)
    }
  }

  const handleExport = () => {
    const rows = (data?.items ?? []).map((p) => ({
      SKU: p.sku,
      Name: p.name,
      Category: p.category?.name ?? '',
      Material: p.material ?? '',
      PurchasePrice: p.purchase_price,
      SellingPrice: p.selling_price,
      Stock: p.current_quantity,
      Status: p.status,
    }))
    exportToCsv('furniture-products', rows)
  }

  const parentCategories = categories.filter((c) => !c.parent_id)
  const subCategories = categories.filter((c) => Boolean(c.parent_id))

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products"
        subtitle="Manage furniture catalog, pricing, dimensions, and stock thresholds."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Products' }]}
        actions={
          <>
            <Button variant="outline" onClick={handleExport} disabled={!data?.items.length}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            {canWrite && (
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Product
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="pt-5">
          {/* Filters */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search by name, SKU, brand..."
                className="pl-9 rounded-full"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value)
                  setPage(1)
                }}
                className="w-44 rounded-full text-xs"
              >
                <option value="">All categories</option>
                {parentCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>

              <Select
                value={stockFilter}
                onChange={(e) => {
                  setStockFilter(e.target.value as 'all' | 'low' | 'out')
                  setPage(1)
                }}
                className="w-36 rounded-full text-xs"
              >
                <option value="all">All stock</option>
                <option value="low">Low stock</option>
                <option value="out">Out of stock</option>
              </Select>
            </div>
          </div>

          {isLoading ? (
            <LoadingState />
          ) : isError ? (
            <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />
          ) : (data?.items.length ?? 0) === 0 ? (
            <EmptyState
              title="No products found"
              description="Add your first furniture item or adjust your filters."
              action={
                canWrite && (
                  <Button onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    Add Product
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-100 text-gray-500">
                      <th className="py-3 font-medium">Product</th>
                      <th className="py-3 font-medium">SKU</th>
                      <th className="py-3 font-medium">Category</th>
                      <th className="py-3 font-medium">Cost</th>
                      <th className="py-3 font-medium">Selling Price</th>
                      <th className="py-3 font-medium">Stock</th>
                      <th className="py-3 font-medium">Status</th>
                      <th className="py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data!.items.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50/70">
                        <td className="py-3">
                          <div className="flex items-center gap-3">
                            {p.image_url ? (
                              <img
                                src={p.image_url}
                                alt={p.name}
                                className="h-10 w-10 rounded-xl object-cover border border-gray-200"
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100 text-xs font-semibold text-gray-500">
                                {p.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <p className="font-medium text-gray-900">{p.name}</p>
                              <p className="text-[11px] text-gray-500">
                                {[p.material, p.dimensions].filter(Boolean).join(' • ') || p.brand || '—'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 font-mono text-[11px] text-gray-600">{p.sku}</td>
                        <td className="py-3 text-gray-700">{p.category?.name ?? '—'}</td>
                        <td className="py-3 tabular-nums text-gray-600">{formatINR(p.purchase_price)}</td>
                        <td className="py-3 font-semibold tabular-nums text-gray-900">
                          {formatINR(p.selling_price)}
                        </td>
                        <td className="py-3">
                          <StatusBadge
                            label={`${p.current_quantity} units`}
                            tone={
                              p.current_quantity === 0
                                ? 'danger'
                                : p.current_quantity <= p.min_stock_quantity
                                  ? 'warning'
                                  : 'success'
                            }
                          />
                        </td>
                        <td className="py-3">
                          <StatusBadge
                            label={p.status}
                            tone={p.status === 'active' ? 'success' : 'neutral'}
                          />
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setViewing(p)}
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer"
                              title="View details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canWrite && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer"
                                  title="Edit"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setArchiving(p)}
                                  className="rounded-lg p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                  title="Archive"
                                >
                                  <Archive className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} pageSize={15} total={data!.total} onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? 'Edit Product' : 'Add Furniture Product'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit((v) => saveMut.mutate(v))} className="space-y-4">
          <div className="flex items-center gap-4">
            {imageUrl ? (
              <img src={imageUrl} alt="Preview" className="h-16 w-16 rounded-xl object-cover border" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50 text-xs text-gray-400">
                No img
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-gray-200 px-3.5 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50">
              <Upload className="h-3.5 w-3.5" />
              {uploadingImg ? 'Uploading...' : 'Upload Product Image'}
              <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Product Name *</label>
              <Input placeholder="Teakwood 3-Seater Sofa" {...register('name')} />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Unique SKU *</label>
              <Input placeholder="SOFA-TK-001" {...register('sku')} />
              {errors.sku && <p className="mt-1 text-xs text-red-600">{errors.sku.message}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Category</label>
              <Select {...register('category_id')}>
                <option value="">Select category</option>
                {parentCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Subcategory</label>
              <Select {...register('subcategory_id')}>
                <option value="">None</option>
                {subCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Purchase Price (₹) *</label>
              <Input type="number" step="0.01" {...register('purchase_price')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Selling Price (₹) *</label>
              <Input type="number" step="0.01" {...register('selling_price')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">GST / Tax Rate (%)</label>
              <Input type="number" step="0.01" {...register('tax_rate')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Supplier</label>
              <Select {...register('supplier_id')}>
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            {!editing && (
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">Opening Stock</label>
                <Input type="number" {...register('current_quantity')} />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Min Stock Alert</label>
              <Input type="number" {...register('min_stock_quantity')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Material</label>
              <Input placeholder="Solid Sheesham Wood" {...register('material')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Color / Finish</label>
              <Input placeholder="Walnut Matte" {...register('color')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Dimensions</label>
              <Input placeholder="210 x 90 x 85 cm" {...register('dimensions')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Brand / Model</label>
              <Input placeholder="Heritage Craft" {...register('brand')} />
            </div>
          </div>

          {/* Optional Furniture Attributes */}
          <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
            <p className="mb-2 text-xs font-medium text-gray-700">Furniture Attributes (Optional)</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <Input placeholder="Wood type" {...register('attributes.wood_type')} />
              <Input placeholder="Finish" {...register('attributes.finish')} />
              <Input placeholder="Bed / Mattress size" {...register('attributes.bed_size')} />
              <Input placeholder="Seating capacity" {...register('attributes.seating_capacity')} />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Description</label>
            <Textarea placeholder="Craftsmanship details, warranty, care instructions..." {...register('description')} />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : editing ? 'Save Changes' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* View Product Details + Stock History */}
      <Dialog
        open={Boolean(viewing)}
        onOpenChange={(open) => !open && setViewing(null)}
        title={viewing?.name}
        description={viewing ? `SKU: ${viewing.sku}` : undefined}
        maxWidthClass="max-w-xl"
      >
        {viewing && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-3">
              <div>
                <span className="text-gray-500">Selling Price</span>
                <p className="font-semibold text-gray-900">{formatINR(viewing.selling_price)}</p>
              </div>
              <div>
                <span className="text-gray-500">Purchase Cost</span>
                <p className="font-semibold text-gray-900">{formatINR(viewing.purchase_price)}</p>
              </div>
              <div>
                <span className="text-gray-500">Current Stock</span>
                <p className="font-semibold text-gray-900">{viewing.current_quantity} units</p>
              </div>
              <div>
                <span className="text-gray-500">Material / Dimensions</span>
                <p className="font-medium text-gray-900">
                  {[viewing.material, viewing.dimensions].filter(Boolean).join(' • ') || '—'}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold text-gray-900">Recent Stock Movements</h4>
              {(productMovements?.items.length ?? 0) === 0 ? (
                <p className="text-gray-500">No stock movements recorded yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {productMovements!.items.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2">
                      <div>
                        <span className="font-medium capitalize">{m.movement_type.replace('_', ' ')}</span>
                        <p className="text-[11px] text-gray-500">{m.reason || '—'}</p>
                      </div>
                      <div className="text-right">
                        <span className={m.quantity_change > 0 ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'}>
                          {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                        </span>
                        <p className="text-[10px] text-gray-400">{formatDateTimeIN(m.created_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiving)}
        onOpenChange={(open) => !open && setArchiving(null)}
        title="Archive product?"
        description={`"${archiving?.name}" will be hidden from active POS and catalog lists while preserving historical sales and invoices.`}
        confirmLabel="Archive"
        variant="destructive"
        loading={archiveMut.isPending}
        onConfirm={() => archiving && archiveMut.mutate(archiving.id)}
      />
    </div>
  )
}
