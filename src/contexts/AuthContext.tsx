import * as React from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type { PermissionCode, Profile, RoleName, ShopSettings } from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  roles: RoleName[]
  permissions: PermissionCode[]
  shopSettings: ShopSettings | null
  loading: boolean
  isConfigured: boolean
  hasRole: (role: RoleName) => boolean
  hasPermission: (permission: PermissionCode) => boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshAuthData: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null)
  const [profile, setProfile] = React.useState<Profile | null>(null)
  const [roles, setRoles] = React.useState<RoleName[]>([])
  const [permissions, setPermissions] = React.useState<PermissionCode[]>([])
  const [shopSettings, setShopSettings] = React.useState<ShopSettings | null>(null)
  const [loading, setLoading] = React.useState<boolean>(true)

  const loadUserContext = React.useCallback(async (userId: string) => {
    const [profileRes, userRolesRes, settingsRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase
        .from('user_roles')
        .select('role_id, roles(id, name)')
        .eq('user_id', userId),
      supabase.from('shop_settings').select('*').limit(1).maybeSingle(),
    ])

    if (profileRes.data) {
      setProfile(profileRes.data as Profile)
    }

    if (settingsRes.data) {
      setShopSettings(settingsRes.data as ShopSettings)
    }

    const roleRows = (userRolesRes.data ?? []) as Array<{
      role_id: string
      roles: { id: string; name: RoleName } | Array<{ id: string; name: RoleName }> | null
    }>

    const roleNames: RoleName[] = []
    const roleIds: string[] = []
    for (const row of roleRows) {
      const roleObj = Array.isArray(row.roles) ? row.roles[0] : row.roles
      if (roleObj) {
        roleNames.push(roleObj.name)
        roleIds.push(roleObj.id)
      }
    }
    setRoles(roleNames)

    if (roleIds.length > 0) {
      const { data: rpData } = await supabase
        .from('role_permissions')
        .select('permissions(code)')
        .in('role_id', roleIds)

      const permSet = new Set<PermissionCode>()
      for (const item of rpData ?? []) {
        const permObj = Array.isArray(item.permissions) ? item.permissions[0] : item.permissions
        if (permObj?.code) {
          permSet.add(permObj.code as PermissionCode)
        }
      }
      setPermissions(Array.from(permSet))
    } else {
      setPermissions([])
    }
  }, [])

  const refreshAuthData = React.useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }
    const { data } = await supabase.auth.getSession()
    setSession(data.session)
    if (data.session?.user) {
      await loadUserContext(data.session.user.id)
    } else {
      setProfile(null)
      setRoles([])
      setPermissions([])
    }
    setLoading(false)
  }, [loadUserContext])

  React.useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    void refreshAuthData()

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession?.user) {
        void loadUserContext(nextSession.user.id)
      } else {
        setProfile(null)
        setRoles([])
        setPermissions([])
      }
    })

    return () => {
      listener.subscription.unsubscribe()
    }
  }, [loadUserContext, refreshAuthData])

  const hasRole = React.useCallback(
    (role: RoleName) => roles.includes(role),
    [roles]
  )

  const hasPermission = React.useCallback(
    (permission: PermissionCode) =>
      roles.includes('owner_admin') || permissions.includes(permission),
    [roles, permissions]
  )

  const signIn = React.useCallback(async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.' }
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : null }
  }, [])

  const signUp = React.useCallback(async (email: string, password: string, fullName: string) => {
    if (!isSupabaseConfigured) {
      return { error: 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.' }
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })
    return { error: error ? error.message : null }
  }, [])

  const signOut = React.useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
    setRoles([])
    setPermissions([])
  }, [])

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        roles,
        permissions,
        shopSettings,
        loading,
        isConfigured: isSupabaseConfigured,
        hasRole,
        hasPermission,
        signIn,
        signUp,
        signOut,
        refreshAuthData,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
