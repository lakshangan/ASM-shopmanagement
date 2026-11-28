import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Receipt, Upload } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import {
  createExpense,
  createExpenseCategory,
  listExpenseCategories,
  listExpenses,
  uploadExpenseReceipt,
} from '@/services/finance.service'
import { expenseSchema } from '@/schemas'
import { formatDateIN, formatINR } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { MetricCard } from '@/components/common/MetricCard'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, LoadingState } from '@/components/common/StateViews'

type ExpenseForm = z.infer<typeof expenseSchema>

export function ExpensesPage() {
  const { hasPermission, hasRole } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const canWrite = hasPermission('expenses.write')
  const isOwner = hasRole('owner_admin')

  const [open, setOpen] = React.useState(false)
  const [catOpen, setCatOpen] = React.useState(false)
  const [newCatName, setNewCatName] = React.useState('')
  const [receiptUrl, setReceiptUrl] = React.useState<string | null>(null)
  const [uploading, setUploading] = React.useState(false)

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ['expenses'],
    queryFn: listExpenses,
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: listExpenseCategories,
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<ExpenseForm>({
    resolver: zodResolver(expenseSchema) as never,
    defaultValues: {
      expense_date: new Date().toISOString().slice(0, 10),
      payment_method: 'upi',
    },
  })

  const createMut = useMutation({
    mutationFn: (v: ExpenseForm) =>
      createExpense({
        title: v.title,
        category_id: v.category_id,
        amount: v.amount,
        payment_method: v.payment_method,
        expense_date: v.expense_date,
        description: v.description || null,
        receipt_url: receiptUrl,
      }),
    onSuccess: () => {
      toast({ title: 'Expense recorded', variant: 'success' })
      setOpen(false)
      setReceiptUrl(null)
      reset()
      qc.invalidateQueries({ queryKey: ['expenses'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  const catMut = useMutation({
    mutationFn: () => createExpenseCategory(newCatName),
    onSuccess: () => {
      toast({ title: 'Expense category added', variant: 'success' })
      setCatOpen(false)
      setNewCatName('')
      qc.invalidateQueries({ queryKey: ['expense-categories'] })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  const handleReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setUploading(true)
      const path = await uploadExpenseReceipt(file)
      setReceiptUrl(path)
      toast({ title: 'Receipt attached', variant: 'success' })
    } catch (err) {
      toast({ title: 'Upload failed', description: (err as Error).message, variant: 'error' })
    } finally {
      setUploading(false)
    }
  }

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Expenses"
        subtitle="Track showroom rent, utilities, transport, salaries, and receipts."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Expenses' }]}
        actions={
          <>
            {isOwner && (
              <Button variant="outline" onClick={() => setCatOpen(true)}>
                New Category
              </Button>
            )}
            {canWrite && (
              <Button onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" />
                Record Expense
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MetricCard
          variant="hero"
          title="Total Recorded Expenses"
          value={formatINR(totalExpenses)}
          subtitle={`${expenses.length} entries`}
          icon={<Receipt className="h-3.5 w-3.5" />}
        />
      </div>

      <Card>
        <CardContent className="pt-5">
          {isLoading ? (
            <LoadingState />
          ) : expenses.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No expenses recorded"
              description="Record operating expenses to calculate accurate net profit."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-3 font-medium">Title</th>
                    <th className="py-3 font-medium">Category</th>
                    <th className="py-3 font-medium">Date</th>
                    <th className="py-3 font-medium">Method</th>
                    <th className="py-3 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {expenses.map((ex) => (
                    <tr key={ex.id} className="hover:bg-gray-50/70">
                      <td className="py-3 font-medium text-gray-900">{ex.title}</td>
                      <td className="py-3 text-gray-600">{ex.category?.name ?? '—'}</td>
                      <td className="py-3 text-gray-500">{formatDateIN(ex.expense_date)}</td>
                      <td className="py-3 uppercase text-[11px] text-gray-600">{ex.payment_method}</td>
                      <td className="py-3 text-right font-semibold tabular-nums text-gray-900">
                        {formatINR(ex.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen} title="Record Expense">
        <form onSubmit={handleSubmit((v) => createMut.mutate(v))} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-gray-700">Title *</label>
            <Input placeholder="Showroom Electricity Bill" {...register('title')} />
            {errors.title && <p className="mt-1 text-red-600">{errors.title.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-gray-700">Category *</label>
              <Select {...register('category_id')}>
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-gray-700">Amount (₹) *</label>
              <Input type="number" step="0.01" {...register('amount')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-gray-700">Date *</label>
              <Input type="date" {...register('expense_date')} />
            </div>
            <div>
              <label className="mb-1 block font-medium text-gray-700">Payment Method</label>
              <Select {...register('payment_method')}>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </Select>
            </div>
          </div>
          <div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-gray-200 px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50">
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : receiptUrl ? 'Receipt attached' : 'Attach Receipt (Optional)'}
              <input type="file" className="hidden" onChange={handleReceipt} />
            </label>
          </div>
          <div>
            <label className="mb-1 block font-medium text-gray-700">Notes</label>
            <Textarea {...register('description')} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? 'Saving...' : 'Save Expense'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={catOpen} onOpenChange={setCatOpen} title="New Expense Category" maxWidthClass="max-w-sm">
        <div className="space-y-3 text-xs">
          <Input
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="e.g. Packaging & Wrapping"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCatOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!newCatName.trim() || catMut.isPending} onClick={() => catMut.mutate()}>
              Create
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
