import * as React from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import { getShopSettings, updateShopSettings } from '@/services/finance.service'
import { shopSettingsSchema } from '@/schemas'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LoadingState } from '@/components/common/StateViews'

type SettingsForm = z.infer<typeof shopSettingsSchema>

export function SettingsPage() {
  const { refreshAuthData } = useAuth()
  const { toast } = useToast()

  const { data: settings, isLoading } = useQuery({
    queryKey: ['shop-settings'],
    queryFn: getShopSettings,
  })

  const { register, handleSubmit, reset, formState: { errors } } = useForm<SettingsForm>({
    resolver: zodResolver(shopSettingsSchema) as never,
  })

  React.useEffect(() => {
    if (settings) {
      reset({
        shop_name: settings.shop_name,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        gst_enabled: settings.gst_enabled,
        gstin: settings.gstin ?? '',
        default_tax_rate: settings.default_tax_rate,
        currency_code: settings.currency_code,
        currency_symbol: settings.currency_symbol,
        date_format: settings.date_format,
        timezone: settings.timezone,
        invoice_prefix: settings.invoice_prefix,
        low_stock_default: settings.low_stock_default,
        monthly_expense_budget: settings.monthly_expense_budget,
      })
    }
  }, [settings, reset])

  const saveMut = useMutation({
    mutationFn: (v: SettingsForm) =>
      updateShopSettings(settings!.id, {
        ...v,
        gstin: v.gstin || null,
      }),
    onSuccess: async () => {
      await refreshAuthData()
      toast({ title: 'Shop settings saved', variant: 'success' })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  if (isLoading) return <LoadingState />

  return (
    <div className="space-y-4">
      <PageHeader
        title="Shop Settings"
        subtitle="Configure showroom identity, GST billing, Indian currency, and alert thresholds."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Settings' }]}
      />

      <Card className="max-w-3xl">
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit((v) => saveMut.mutate(v))} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-medium text-gray-700">Shop Name *</label>
                <Input {...register('shop_name')} />
                {errors.shop_name && <p className="mt-1 text-red-600">{errors.shop_name.message}</p>}
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Business Email *</label>
                <Input type="email" {...register('email')} />
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Phone *</label>
                <Input {...register('phone')} />
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Address *</label>
                <Input {...register('address')} />
              </div>
            </div>

            <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4 space-y-3">
              <label className="flex items-center gap-2 font-medium text-gray-900 cursor-pointer">
                <input type="checkbox" {...register('gst_enabled')} />
                Enable GST Tax Calculation & Breakdown on Invoices
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium text-gray-700">GSTIN</label>
                  <Input placeholder="29ABCDE1234F1Z5" {...register('gstin')} />
                  {errors.gstin && <p className="mt-1 text-red-600">{errors.gstin.message}</p>}
                </div>
                <div>
                  <label className="mb-1 block font-medium text-gray-700">Default Tax Rate (%)</label>
                  <Input type="number" step="0.01" {...register('default_tax_rate')} />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-gray-700">Invoice Prefix</label>
                  <Input {...register('invoice_prefix')} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block font-medium text-gray-700">Currency Symbol</label>
                <Input {...register('currency_symbol')} />
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Timezone</label>
                <Input {...register('timezone')} />
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Low Stock Default</label>
                <Input type="number" {...register('low_stock_default')} />
              </div>
              <div>
                <label className="mb-1 block font-medium text-gray-700">Monthly Expense Limit (₹)</label>
                <Input type="number" {...register('monthly_expense_budget')} />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saveMut.isPending}>
                <Save className="h-4 w-4" />
                {saveMut.isPending ? 'Saving...' : 'Save Settings'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
