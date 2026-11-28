import * as React from 'react'
import { Navigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle } from 'lucide-react'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { loginSchema } from '@/schemas'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'

const signupSchema = loginSchema.extend({
  fullName: z.string().trim().min(2, 'Full name is required'),
})

export function LoginPage() {
  const { session, isConfigured, signIn, signUp } = useAuth()
  const [mode, setMode] = React.useState<'signin' | 'signup'>('signin')
  const [serverError, setServerError] = React.useState<string | null>(null)
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof signupSchema>>({
    resolver: zodResolver(mode === 'signup' ? signupSchema : (loginSchema as unknown as typeof signupSchema)),
  })

  if (session) {
    return <Navigate to="/" replace />
  }

  const onSubmit = async (values: z.infer<typeof signupSchema>) => {
    setServerError(null)
    setSuccessMsg(null)
    if (mode === 'signin') {
      const { error } = await signIn(values.email, values.password)
      if (error) setServerError(error)
    } else {
      const { error } = await signUp(values.email, values.password, values.fullName)
      if (error) {
        setServerError(error)
      } else {
        setSuccessMsg('Account created! Check your email for confirmation or sign in if auto-confirmed.')
        setMode('signin')
      }
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F5F7] p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/asm-logo.jpg"
            alt="ASM Interiors"
            className="h-16 w-16 rounded-2xl object-cover shadow-sm border border-gray-200"
          />
          <h1 className="mt-3 text-xl font-semibold text-gray-900">ASM Interiors</h1>
          <p className="mt-1 text-xs text-gray-500">Furniture Shop Management System</p>
        </div>

        {!isConfigured && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Supabase credentials not configured</p>
                <p className="mt-1 text-amber-800">
                  Create a <code className="rounded bg-amber-100 px-1">.env.local</code> file with{' '}
                  <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_URL</code> and{' '}
                  <code className="rounded bg-amber-100 px-1">VITE_SUPABASE_ANON_KEY</code>, then run the
                  SQL migrations in <code className="rounded bg-amber-100 px-1">supabase/migrations/</code>.
                </p>
              </div>
            </div>
          </div>
        )}

        <Card className="p-6">
          <div className="mb-5 flex rounded-full bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => setMode('signin')}
              className={`flex-1 rounded-full py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'signin' ? 'bg-[#111827] text-white' : 'text-gray-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`flex-1 rounded-full py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'signup' ? 'bg-[#111827] text-white' : 'text-gray-600'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">Full Name</label>
                <Input placeholder="Sajibur Rahman" {...register('fullName')} />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Email</label>
              <Input type="email" placeholder="owner@auratimber.in" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700">Password</label>
              <Input type="password" placeholder="••••••••" {...register('password')} />
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>

            {serverError && (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{serverError}</div>
            )}
            {successMsg && (
              <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {successMsg}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting
                ? 'Please wait...'
                : mode === 'signin'
                  ? 'Sign In to Dashboard'
                  : 'Create Staff Account'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
