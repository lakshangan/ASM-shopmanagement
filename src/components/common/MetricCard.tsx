import * as React from 'react'
import { cn } from '@/lib/utils'

interface MetricCardProps {
  title: string
  value: string
  subtitle?: string
  trend?: { label: string; positive?: boolean }
  icon?: React.ReactNode
  variant?: 'default' | 'hero'
  className?: string
}

export function MetricCard({
  title,
  value,
  subtitle,
  trend,
  icon,
  variant = 'default',
  className,
}: MetricCardProps) {
  const isHero = variant === 'hero'
  return (
    <div
      className={cn(
        'rounded-2xl p-4 sm:p-5 transition-shadow',
        isHero
          ? 'hero-coral-card text-white shadow-sm'
          : 'border border-gray-200/80 bg-[#F9FAFB] text-gray-900',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={cn('text-xs font-medium', isHero ? 'text-white/90' : 'text-gray-600')}>
          {title}
        </span>
        {icon && (
          <div
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-full',
              isHero ? 'bg-white/20 text-white' : 'bg-white border border-gray-200 text-gray-600'
            )}
          >
            {icon}
          </div>
        )}
      </div>
      <div className="mt-3 text-xl sm:text-2xl font-bold tracking-tight tabular-nums">{value}</div>
      {(trend || subtitle) && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          {trend && (
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 font-medium',
                isHero
                  ? 'bg-white/20 text-white'
                  : trend.positive
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
              )}
            >
              {trend.label}
            </span>
          )}
          {subtitle && (
            <span className={cn(isHero ? 'text-white/80' : 'text-gray-500')}>{subtitle}</span>
          )}
        </div>
      )}
    </div>
  )
}
