'use client'

import { dashboardPages } from '@/config/pages-url.config'
import { authService } from '@/services/auth.service'
import { useMutation } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { SubmitHandler } from 'react-hook-form'
import { toast } from 'sonner'

import { GlassCard } from '@/components/ui/cards/glass-card'

import { IAuthForm } from '@/types/auth.type'

import {
  AuthForm,
  AuthType,
  IAuthFormExtended
} from './auth-credentials-form'
import { VerifyScreen } from './auth-verify-screen'

// Pending email means user just registered and must verify before proceeding
// cooldown controls the resend-code button countdown
export function Auth() {
  const [type, setType] = useState<AuthType>('register')
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const router = useRouter()

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown(prev => prev - 1), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const loginMutation = useMutation({
    mutationKey: ['login'],
    mutationFn: (data: IAuthForm) => authService.login(data),
    onSuccess() {
      toast.success('Добро пожаловать!')
      router.push(dashboardPages.HOME)
      router.refresh()
    },
    onError(error: Error) {
      const apiError = error as { response?: { data?: { message?: string } } }
      const message = apiError.response?.data?.message || 'Неверный email или пароль'
      toast.error(message)
    }
  })

  const registerMutation = useMutation({
    mutationKey: ['register'],
    mutationFn: (data: IAuthForm) => authService.register(data),
    onSuccess(data) {
      toast.success('Код отправлен на почту!')
      setPendingEmail(data.data.email)
      setCooldown(60)
    },
    onError(error: Error) {
      const apiError = error as { response?: { data?: { message?: string } } }
      const message = apiError.response?.data?.message || 'Ошибка при регистрации'
      toast.error(message)
    }
  })

  const verifyMutation = useMutation({
    mutationKey: ['verify-email'],
    mutationFn: (data: { email: string; code: string }) =>
      authService.verifyEmail(data),
    onSuccess() {
      toast.success('Аккаунт подтверждён!')
      setPendingEmail(null)
      router.push(dashboardPages.HOME)
      router.refresh()
    },
    onError(error: Error) {
      const apiError = error as { response?: { data?: { message?: string } } }
      const message = apiError.response?.data?.message || 'Неверный код'
      toast.error(message)
    }
  })

  const resendMutation = useMutation({
    mutationKey: ['resend-code'],
    mutationFn: (email: string) => authService.resendCode(email),
    onSuccess() {
      toast.success('Новый код отправлен на почту')
    },
    onError(error: Error) {
      const apiError = error as { response?: { data?: { message?: string } } }
      const message = apiError.response?.data?.message || 'Ошибка при отправке кода'
      toast.error(message)
    }
  })

  const onSubmit: SubmitHandler<IAuthFormExtended> = data => {
    if (type === 'login') {
      loginMutation.mutate({ email: data.email, password: data.password })
      return
    }
    if (data.password !== data.confirmPassword) {
      toast.error('Пароли не совпадают')
      return
    }
    registerMutation.mutate({ email: data.email, password: data.password })
  }

  const handleVerify = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const code = formData.get('code') as string
    if (!code || code.length !== 6) {
      toast.error('Введите код из 6 цифр')
      return
    }
    verifyMutation.mutate({ email: pendingEmail!, code })
  }

  const toggleAuthType = () => {
    setType(prev => (prev === 'login' ? 'register' : 'login'))
  }

  return (
    <div className="relative min-h-screen overflow-hidden text-foreground">
      {/* Animated background blobs */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[1000px] w-[1000px] rounded-full bg-accent/20 blur-3xl animate-pulse-slow" />
        <div className="absolute -left-48 top-0 h-[800px] w-[800px] rounded-full bg-accent/15 blur-3xl animate-float" />
        <div className="absolute -right-64 bottom-0 h-[900px] w-[900px] rounded-full bg-accent/10 blur-3xl animate-float-delayed" />
        <div className="absolute inset-0 bg-gradient-to-br from-transparent via-background/60 to-background/80" />
      </div>

      <div className="flex min-h-screen items-center justify-center px-6">
        <GlassCard className="w-full max-w-lg rounded-3xl border p-12 shadow-2xl backdrop-blur-xl overflow-hidden">
          {/* AnimatePresence switches between the auth form and the verification screen */}
          <AnimatePresence mode="wait">
            {pendingEmail ? (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                initial={{ opacity: 0, y: 20 }}
                key="verify"
                transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
              >
                <VerifyScreen
                  cooldown={cooldown}
                  email={pendingEmail}
                  resendMutation={resendMutation}
                  setCooldown={setCooldown}
                  verifyMutation={verifyMutation}
                  onBack={() => setPendingEmail(null)}
                  onVerify={handleVerify}
                />
              </motion.div>
            ) : (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                initial={{ opacity: 0, y: -20 }}
                key="form"
                transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
              >
                <div className="text-center mb-10">
                  <p className="text-xl md:text-2xl text-muted-foreground leading-relaxed">
                    {type === 'login'
                      ? 'Войдите, чтобы продолжить управление финансами'
                      : 'Создайте аккаунт и обретите спокойствие с деньгами'}
                  </p>
                </div>

                <AuthForm
                  loginMutation={loginMutation}
                  registerMutation={registerMutation}
                  type={type}
                  onSubmit={onSubmit}
                />

                <div className="mt-10 text-center">
                  <p className="text-lg text-muted-foreground">
                    {type === 'login'
                      ? 'Ещё нет аккаунта?'
                      : 'Уже есть аккаунт?'}{' '}
                    <button
                      className="font-semibold text-accent hover:underline transition-colors"
                      type="button"
                      onClick={toggleAuthType}
                    >
                      {type === 'login'
                        ? 'Зарегистрироваться'
                        : 'Войти'}
                    </button>
                  </p>
                </div>

                <div className="mt-8 text-center">
                  <Link
                    className="text-base text-muted-foreground hover:text-foreground transition-colors"
                    href="/"
                  >
                    ← Вернуться на главную
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </GlassCard>
      </div>
    </div>
  )
}
