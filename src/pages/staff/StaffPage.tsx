import * as React from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/components/common/ToastProvider'
import {
  assignUserRole,
  listAuditLogs,
  listRoles,
  listStaffWithRoles,
  toggleUserActive,
} from '@/services/finance.service'
import { formatDateTimeIN } from '@/lib/formatters'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LoadingState } from '@/components/common/StateViews'
import type { RoleName } from '@/types/database'

export function StaffPage() {
  const { user, hasRole } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const isOwner = hasRole('owner_admin')

  const [tab, setTab] = React.useState<'staff' | 'audit'>('staff')

  const { data: staff = [], isLoading } = useQuery({
    queryKey: ['staff-list'],
    queryFn: listStaffWithRoles,
  })

  const { data: roles = [] } = useQuery({
    queryKey: ['roles-list'],
    queryFn: listRoles,
  })

  const { data: logs = [] } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => listAuditLogs(50),
    enabled: tab === 'audit',
  })

  const roleMut = useMutation({
    mutationFn: ({ userId, roleName }: { userId: string; roleName: RoleName }) =>
      assignUserRole(userId, roleName),
    onSuccess: () => {
      toast({ title: 'Staff role updated', variant: 'success' })
      qc.invalidateQueries({ queryKey: ['staff-list'] })
    },
    onError: (err: Error) => toast({ title: 'Error', description: err.message, variant: 'error' }),
  })

  const activeMut = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      toggleUserActive(userId, isActive),
    onSuccess: () => {
      toast({ title: 'Account status updated', variant: 'success' })
      qc.invalidateQueries({ queryKey: ['staff-list'] })
    },
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Staff & Roles"
        subtitle="Manage team permissions, active status, and security audit logs."
        breadcrumbs={[{ label: 'Dashboard', to: '/' }, { label: 'Staff & Roles' }]}
      />

      <div className="inline-flex rounded-full bg-white p-1 border border-gray-200/80">
        <button
          type="button"
          onClick={() => setTab('staff')}
          className={`rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer ${
            tab === 'staff' ? 'bg-[#111827] text-white' : 'text-gray-600'
          }`}
        >
          Team Members ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer ${
            tab === 'audit' ? 'bg-[#111827] text-white' : 'text-gray-600'
          }`}
        >
          Audit Logs
        </button>
      </div>

      {tab === 'staff' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              Staff Directory
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingState />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gray-100 text-gray-500">
                      <th className="py-3 font-medium">Name</th>
                      <th className="py-3 font-medium">Email</th>
                      <th className="py-3 font-medium">Role</th>
                      <th className="py-3 font-medium">Status</th>
                      {isOwner && <th className="py-3 font-medium text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {staff.map((member) => (
                      <tr key={member.id}>
                        <td className="py-3 font-medium text-gray-900">{member.full_name}</td>
                        <td className="py-3 text-gray-600">{member.email}</td>
                        <td className="py-3">
                          {isOwner && member.id !== user?.id ? (
                            <Select
                              value={member.role?.name ?? ''}
                              onChange={(e) =>
                                roleMut.mutate({
                                  userId: member.id,
                                  roleName: e.target.value as RoleName,
                                })
                              }
                              className="w-44 text-xs"
                            >
                              <option value="">No role</option>
                              {roles.map((r) => (
                                <option key={r.id} value={r.name}>
                                  {r.label}
                                </option>
                              ))}
                            </Select>
                          ) : (
                            <StatusBadge label={member.role?.label ?? 'Unassigned'} tone="info" />
                          )}
                        </td>
                        <td className="py-3">
                          <StatusBadge
                            label={member.is_active ? 'Active' : 'Disabled'}
                            tone={member.is_active ? 'success' : 'danger'}
                          />
                        </td>
                        {isOwner && (
                          <td className="py-3 text-right">
                            {member.id !== user?.id && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  activeMut.mutate({ userId: member.id, isActive: !member.is_active })
                                }
                              >
                                {member.is_active ? 'Disable' : 'Activate'}
                              </Button>
                            )}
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
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Security & Transaction Audit Trail</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-gray-500">
                    <th className="py-2.5 font-medium">Action</th>
                    <th className="py-2.5 font-medium">Table</th>
                    <th className="py-2.5 font-medium">User</th>
                    <th className="py-2.5 font-medium text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 font-medium text-gray-900">{l.action}</td>
                      <td className="py-2.5 font-mono text-[11px] text-gray-600">{l.table_name}</td>
                      <td className="py-2.5 text-gray-700">{l.actor?.full_name || 'System'}</td>
                      <td className="py-2.5 text-right text-gray-500">{formatDateTimeIN(l.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
