'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { SubmitHandler, useForm } from 'react-hook-form'

import { AccentButton } from '@/components/ui/buttons/accent-button'
import { Input } from '@/components/ui/shadui/input'
import { Label } from '@/components/ui/shadui/label'

import { IAuthForm } from '@/types/auth.type'

export type AuthType = 'login' | 'register'

export interface IAuthFormExtended extends IAuthForm {
  confirmPassword: string
}

export function AuthForm({
  type,
  loginMutation,
  registerMutation,
  onSubmit
}: {
  type: AuthType
  loginMutation: { isPending: boolean }
  registerMutation: { isPending: boolean }
  onSubmit: SubmitHandler<IAuthFormExtended>
}) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors }
  } = useForm<IAuthFormExtended>({ mode: 'onChange' })
  const passwordValue = watch('password')

  return (
    <motion.form
      layout
      className="space-y-8"
      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
      onSubmit={handleSubmit(onSubmit)}
    >
      <motion.div layout>
        <Label className="text-lg font-medium" htmlFor="email">
          Email
        </Label>
        <Input
          className="mt-3 h-14 text-lg px-5 transition-shadow duration-300 focus-visible:shadow-[0_0_0_3px_hsl(var(--ring)/0.3)]"
          id="email"
          placeholder="you@example.com"
          type="email"
          {...register('email', {
            required: 'Email обязателен',
            pattern: {
              value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
              message: 'Введите корректный email'
            }
          })}
        />
        <ErrorMessage error={errors.email?.message} />
      </motion.div>

      <motion.div layout>
        <Label className="text-lg font-medium" htmlFor="password">
          Пароль
        </Label>
        <Input
          autoComplete={type === 'login' ? 'current-password' : 'new-password'}
          className="mt-3 h-14 text-lg px-5 transition-shadow duration-300 focus-visible:shadow-[0_0_0_3px_hsl(var(--ring)/0.3)]"
          id="password"
          placeholder="••••••••"
          type="password"
          {...register('password', {
            required: 'Пароль обязателен',
            minLength: { value: 6, message: 'Минимум 6 символов' }
          })}
        />
        <ErrorMessage error={errors.password?.message} />
      </motion.div>

      <AnimatePresence mode="sync">
        {type === 'register' && (
          <motion.div
            animate={{ opacity: 1, height: 100, marginTop: 0 }}
            exit={{ opacity: 0, height: 0, marginTop: -30 }}
            initial={{ opacity: 0, height: 0, marginTop: 50 }}
            key="confirm"
            transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
          >
            <Label className="text-lg font-medium" htmlFor="confirmPassword">
              Повторите пароль
            </Label>
            <Input
              className="mt-3 h-14 text-lg px-5 transition-shadow duration-300 focus-visible:shadow-[0_0_0_3px_hsl(var(--ring)/0.3)]"
              id="confirmPassword"
              placeholder="••••••••"
              type="password"
              {...register('confirmPassword', {
                required: 'Повтор пароля обязателен',
                validate: value =>
                  value === passwordValue || 'Пароли не совпадают'
              })}
            />
            <ErrorMessage error={errors.confirmPassword?.message} />
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div layout>
        <AccentButton
          className="w-full h-14 text-lg font-medium transition-transform duration-200 active:scale-[0.98]"
          disabled={loginMutation.isPending || registerMutation.isPending}
          size="lg"
          type="submit"
        >
          {loginMutation.isPending || registerMutation.isPending ? (
            <motion.span
              animate={{ opacity: [1, 0.4, 1] }}
              className="inline-block"
              transition={{ duration: 1, repeat: Infinity }}
            >
              Подождите...
            </motion.span>
          ) : type === 'login' ? (
            'Войти'
          ) : (
            'Создать аккаунт'
          )}
        </AccentButton>
      </motion.div>
    </motion.form>
  )
}

function ErrorMessage({ error }: { error?: string }) {
  if (!error) return null
  return (
    <motion.p
      animate={{ opacity: 1, height: 'auto' }}
      className="mt-2 text-base text-destructive"
      exit={{ opacity: 0, height: 0 }}
      initial={{ opacity: 0, height: 0 }}
    >
      {error}
    </motion.p>
  )
}
