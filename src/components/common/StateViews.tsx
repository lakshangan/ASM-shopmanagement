import * as React from 'react'
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function LoadingState({ label = 'Loading data...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
      <p className="mt-2.5 text-sm text-gray-500">{label}</p>
    </div>
  )
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-gray-50/50 py-12 px-6 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white border border-gray-200 text-gray-500 shadow-xs">
        <Icon className="h-5 w-5" />
      </div>
      <h4 className="mt-3 text-sm font-semibold text-gray-900">{title}</h4>
      {description && <p className="mt-1 max-w-sm text-xs text-gray-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string
  message?: string
  onRetry?: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/40 py-10 px-6 text-center">
      <AlertTriangle className="h-6 w-6 text-red-500" />
      <h4 className="mt-2.5 text-sm font-semibold text-gray-900">{title}</h4>
      {message && <p className="mt-1 max-w-md text-xs text-gray-600">{message}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Try again
        </Button>
      )}
    </div>
  )
}
