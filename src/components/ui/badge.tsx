import { cn } from '@/lib/utils'

type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

const TONE_MAP: Record<BadgeTone, { wrap: string; dot: string }> = {
  neutral: { wrap: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
  success: { wrap: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  warning: { wrap: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  danger: { wrap: 'bg-red-50 text-red-700', dot: 'bg-red-500' },
  info: { wrap: 'bg-slate-100 text-slate-700', dot: 'bg-slate-500' },
}

export function StatusBadge({
  label,
  tone = 'neutral',
  className,
}: {
  label: string
  tone?: BadgeTone
  className?: string
}) {
  const style = TONE_MAP[tone]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize',
        style.wrap,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
      {label}
    </span>
  )
}
