import * as React from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { LoadingState, ErrorState } from '@/components/common/StateViews'
import type { PermissionCode } from '@/types/database'

export function ProtectedRoute({
  children,
  permission,
}: {
  children: React.ReactNode
  permission?: PermissionCode
}) {
  const { session, loading, hasPermission, profile } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7]">
        <LoadingState label="Verifying session..." />
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace />
  }

  if (profile && !profile.is_active) {
    return (
      <div className="p-8">
        <ErrorState
          title="Account deactivated"
          message="Your staff account has been deactivated by an administrator."
        />
      </div>
    )
  }

  if (permission && !hasPermission(permission)) {
    return (
      <div className="p-8">
        <ErrorState
          title="Access restricted"
          message="You do not have permission to view this module. Contact your shop owner or administrator."
        />
      </div>
    )
  }

  return <>{children}</>
}
