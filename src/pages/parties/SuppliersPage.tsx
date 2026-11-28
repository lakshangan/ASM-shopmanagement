import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit3, Plus, Search, Truck } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import { listSuppliers, saveSupplier } from '@/services/parties.service'
import { supplierSchema } from '@/schemas'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/ui/badge'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { Supplier } from '@/types/database'

type SupplierForm = z.infer<typeof supplierSchema>

export function SuppliersPage() {
  const { hasPermission } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const canWrite = hasPermission('suppliers.write')

  const [search, setSearch] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Supplier | null>(null)

  const { data: suppliers = [], isLoading } = useQuery({
    queryKey: ['suppliers', 'all', search],
    queryFn: () => listSuppliers(search, true),
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<SupplierForm>({
    resolver: zodResolver(supplierSchema) as never,
  })

  const openCreate = () => {
    setEditing(null)
    reset({ name: '', contact_person: '', phone: '', email: '', address: '', gstin: '', notes: '', status: 'active' })
    setOpen(true)
  }

  const openEdit = (s: Supplier) => {
    setEditing(s)
    reset({
      name: s.name,
      contact_person: s.contact_person ?? '',
      phone: s.phone ?? '',
      email: s.email ?? '',
      address: s.address ?? '',
      gstin: s.gstin ?? '',
      notes: s.notes ?? '',
      status: s.status,
    })
    setOpen(true)
  }

  const saveMut = useMutation({
    mutationFn: (v: SupplierForm) =>
      saveSupplier(
        {
          name: v.name,
          contact_person: v.contact_person || null,
          phone: v.phone || null,
          email: v.email || null,
          address: v.address || null,
          gstin: v.gstin || null,
          notes: v.notes || null,
          status: v.status,
        },
        editing?.id
      ),
    onSuccess: () => {
      toast({ title: editing ? 'Supplier updated' : 'Supplier added', variant: 'success' })
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['suppliers'] })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Suppliers"
        subtitle="Manage furniture manufacturers, wood workshops, and GSTIN records."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Suppliers' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Supplier
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 relative max-w-sm">
            <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search supplier, contact, GSTIN..."
              className="pl-9 rounded-full"
            />
          </div>

          {isLoading ? (
            <LoadingState />
          ) : suppliers.length === 0 ? (
            <EmptyState
              icon={Truck}
              title="No suppliers found"
              description="Add your furniture vendors and manufacturers."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-3 font-medium">Supplier</th>
                    <th className="py-3 font-medium">Contact Person</th>
                    <th className="py-3 font-medium">Phone</th>
                    <th className="py-3 font-medium">GSTIN</th>
                    <th className="py-3 font-medium">Status</th>
                    {canWrite && <th className="py-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50/70">
                      <td className="py-3 font-medium text-gray-900">{s.name}</td>
                      <td className="py-3 text-gray-600">{s.contact_person || '—'}</td>
                      <td className="py-3 text-gray-600">{s.phone || '—'}</td>
                      <td className="py-3 font-mono text-[11px] text-gray-600">{s.gstin || '—'}</td>
                      <td className="py-3">
                        <StatusBadge label={s.status} tone={s.status === 'active' ? 'success' : 'neutral'} />
                      </td>
                      {canWrite && (
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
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

      <Dialog open={open} onOpenChange={setOpen} title={editing ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={handleSubmit((v) => saveMut.mutate(v))} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Supplier Name *</label>
            <Input placeholder="Jodhpur Timber Works" {...register('name')} />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Contact Person</label>
              <Input placeholder="Vikram Rathore" {...register('contact_person')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Phone</label>
              <Input placeholder="+91 98290 11223" {...register('phone')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Email</label>
              <Input type="email" placeholder="sales@jodhpurtimber.in" {...register('email')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">GSTIN (Optional)</label>
              <Input placeholder="29ABCDE1234F1Z5" {...register('gstin')} />
              {errors.gstin && <p className="mt-1 text-xs text-red-600">{errors.gstin.message}</p>}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Address</label>
            <Input placeholder="Industrial Area Phase II, Jodhpur" {...register('address')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Status</label>
              <Select {...register('status')}>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Notes</label>
            <Textarea placeholder="Lead times, payment terms..." {...register('notes')} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : 'Save Supplier'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
