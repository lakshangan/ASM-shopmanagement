import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Edit3, Plus, Search, Users } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import { listCustomers, saveCustomer } from '@/services/parties.service'
import { customerSchema } from '@/schemas'
import { formatDateIN } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, LoadingState } from '@/components/common/StateViews'
import type { Customer } from '@/types/database'

type CustomerForm = z.infer<typeof customerSchema>

export function CustomersPage() {
  const { hasPermission } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const canWrite = hasPermission('customers.write')

  const [search, setSearch] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Customer | null>(null)

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['customers', search],
    queryFn: () => listCustomers(search),
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CustomerForm>({
    resolver: zodResolver(customerSchema) as never,
  })

  const openCreate = () => {
    setEditing(null)
    reset({ name: '', phone: '', email: '', address: '', city: '', notes: '' })
    setOpen(true)
  }

  const openEdit = (c: Customer) => {
    setEditing(c)
    reset({
      name: c.name,
      phone: c.phone ?? '',
      email: c.email ?? '',
      address: c.address ?? '',
      city: c.city ?? '',
      notes: c.notes ?? '',
    })
    setOpen(true)
  }

  const saveMut = useMutation({
    mutationFn: (v: CustomerForm) =>
      saveCustomer(
        {
          name: v.name,
          phone: v.phone || null,
          email: v.email || null,
          address: v.address || null,
          city: v.city || null,
          notes: v.notes || null,
        },
        editing?.id
      ),
    onSuccess: () => {
      toast({ title: editing ? 'Customer updated' : 'Customer added', variant: 'success' })
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['customers'] })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Customers"
        subtitle="Manage showroom buyers, delivery addresses, and contact details."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Customers' }]}
        actions={
          canWrite && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Customer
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
              placeholder="Search name, phone, city..."
              className="pl-9 rounded-full"
            />
          </div>

          {isLoading ? (
            <LoadingState />
          ) : customers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No customers found"
              description="Add customers here or directly from POS."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-3 font-medium">Name</th>
                    <th className="py-3 font-medium">Phone</th>
                    <th className="py-3 font-medium">Email</th>
                    <th className="py-3 font-medium">City</th>
                    <th className="py-3 font-medium">Added</th>
                    {canWrite && <th className="py-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50/70">
                      <td className="py-3 font-medium text-gray-900">{c.name}</td>
                      <td className="py-3 text-gray-600">{c.phone || '—'}</td>
                      <td className="py-3 text-gray-600">{c.email || '—'}</td>
                      <td className="py-3 text-gray-600">{c.city || '—'}</td>
                      <td className="py-3 text-gray-500">{formatDateIN(c.created_at)}</td>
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

      <Dialog open={open} onOpenChange={setOpen} title={editing ? 'Edit Customer' : 'Add Customer'}>
        <form onSubmit={handleSubmit((v) => saveMut.mutate(v))} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Customer Name *</label>
            <Input placeholder="Rohan Sharma" {...register('name')} />
            {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Phone</label>
              <Input placeholder="+91 98765 43210" {...register('phone')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Email</label>
              <Input type="email" placeholder="rohan@example.com" {...register('email')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">City</label>
              <Input placeholder="Bengaluru" {...register('city')} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Address</label>
              <Input placeholder="HSR Layout Sector 2" {...register('address')} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700">Notes</label>
            <Textarea placeholder="Preferences or delivery notes..." {...register('notes')} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : 'Save Customer'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
