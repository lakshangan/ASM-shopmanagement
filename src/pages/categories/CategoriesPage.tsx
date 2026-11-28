import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit3, FolderTree, Plus } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import { listCategories, saveCategory } from '@/services/products.service'
import { categorySchema } from '@/schemas'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { Category } from '@/types/database'

type CatForm = z.infer<typeof categorySchema>

export function CategoriesPage() {
  const { hasPermission } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const canWrite = hasPermission('categories.write')

  const [open, setOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Category | null>(null)

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: () => listCategories(true),
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CatForm>({
    resolver: zodResolver(categorySchema) as never,
  })

  const openCreate = () => {
    setEditing(null)
    reset({ name: '', description: '', parent_id: null, status: 'active' })
    setOpen(true)
  }

  const openEdit = (cat: Category) => {
    setEditing(cat)
    reset({
      name: cat.name,
      description: cat.description ?? '',
      parent_id: cat.parent_id,
      status: cat.status,
    })
    setOpen(true)
  }

  const saveMut = useMutation({
    mutationFn: (v: CatForm) => saveCategory(v, editing?.id),
    onSuccess: () => {
      toast({ title: editing ? 'Category updated' : 'Category created', variant: 'success' })
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  const parentMap = new Map(categories.map((c) => [c.id, c.name]))
  const topCategories = categories.filter((c) => !c.parent_id && c.id !== editing?.id)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Categories"
        subtitle="Organize furniture into primary categories and subcategories."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Categories' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Category
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="pt-5">
          {isLoading ? (
            <LoadingState />
          ) : categories.length === 0 ? (
            <EmptyState
              icon={FolderTree}
              title="No categories yet"
              description="Create categories like Living Room, Bedroom, Dining, and Office."
              action={
                canWrite && (
                  <Button onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    Add Category
                  </Button>
                )
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-3 font-medium">Category Name</th>
                    <th className="py-3 font-medium">Parent Category</th>
                    <th className="py-3 font-medium">Description</th>
                    <th className="py-3 font-medium">Status</th>
                    {canWrite && <th className="py-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {categories.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50/70">
                      <td className="py-3 font-medium text-gray-900">{c.name}</td>
                      <td className="py-3 text-gray-600">
                        {c.parent_id ? parentMap.get(c.parent_id) ?? '—' : 'Top-level'}
                      </td>
                      <td className="py-3 text-gray-500 max-w-xs truncate">{c.description || '—'}</td>
                      <td className="py-3">
                        <StatusBadge label={c.status} tone={c.status === 'active' ? 'success' : 'neutral'} />
                      </td>
                      {canWrite && (
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={editing ? 'Edit Category' : 'New Category'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit((v) => saveMut.mutate(v))} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Name *</label>
            <Input placeholder="Living Room" {...register('name')} />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Parent Category</label>
            <Select {...register('parent_id')}>
              <option value="">None (Top-level)</option>
              {topCategories.map((tc) => (
                <option key={tc.id} value={tc.id}>
                  {tc.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Status</label>
            <Select {...register('status')}>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Description</label>
            <Textarea placeholder="Sofas, coffee tables, TV units..." {...register('description')} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : 'Save Category'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
