'use client'

import { motion } from 'framer-motion'
import { ArrowLeft, Mail, Check } from 'lucide-react'
import { useEffect, useState } from 'react'

import { AccentButton } from '@/components/ui/buttons/accent-button'
import { Input } from '@/components/ui/shadui/input'
import { Label } from '@/components/ui/shadui/label'

export function VerifyScreen({
  email,
  onVerify,
  onBack,
  resendMutation,
  cooldown,
  verifyMutation,
  setCooldown
}: {
  email: string
  onVerify: (e: React.FormEvent<HTMLFormElement>) => void
  onBack: () => void
  resendMutation: { isPending: boolean; mutate: (email: string) => void }
  cooldown: number
  verifyMutation: { isPending: boolean; isError: boolean }
  setCooldown: (seconds: number) => void
}) {
  const [code, setCode] = useState('')
  const [isShaking, setIsShaking] = useState(false)

  const triggerIsShaking = () => {
    setIsShaking(true)
    setTimeout(() => setIsShaking(false), 500)
  }

  useEffect(() => {
    if (verifyMutation.isError) triggerIsShaking()
  }, [verifyMutation.isError])

  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="text-center mb-8"
      initial={{ opacity: 0, y: 20 }}
      transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
    >
      <motion.div
        animate={{ scale: [1, 1.1, 1] }}
        className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-accent/20"
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <Mail className="h-8 w-8 text-accent" />
      </motion.div>

      <p className="text-xl md:text-2xl text-muted-foreground leading-relaxed">
        Код подтверждения отправлен на
      </p>
      <p className="mt-2 text-lg font-semibold text-foreground">{email}</p>

      <form className="mt-8 space-y-8" onSubmit={onVerify}>
        <div>
          <Label className="text-lg font-medium" htmlFor="code">
            Введите код из письма
          </Label>
          <motion.div
            animate={isShaking ? { x: [-8, 8, -6, 6, -3, 3, 0] } : {}}
            transition={{ duration: 0.4 }}
          >
            <Input
              autoComplete="one-time-code"
              className={`mt-3 h-14 text-2xl text-center tracking-[0.5em] px-5 transition-all duration-300 ${
                isShaking
                  ? 'border-destructive shadow-[0_0_0_3px_hsl(var(--destructive)/0.3)]'
                  : 'focus-visible:shadow-[0_0_0_3px_hsl(var(--ring)/0.3)]'
              }`}
              id="code"
              inputMode="numeric"
              maxLength={6}
              name="code"
              placeholder="000000"
              type="text"
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </motion.div>
        </div>

        <motion.div
          animate={verifyMutation.isPending ? { scale: 0.98 } : { scale: 1 }}
          transition={{ duration: 0.2 }}
        >
          <AccentButton
            className="w-full h-14 text-lg font-medium transition-transform duration-200 active:scale-[0.98]"
            disabled={verifyMutation.isPending || code.length !== 6}
            size="lg"
            type="submit"
          >
            {verifyMutation.isPending ? (
              <motion.span
                animate={{ opacity: [1, 0.4, 1] }}
                className="inline-block"
                transition={{ duration: 1, repeat: Infinity }}
              >
                Проверяем...
              </motion.span>
            ) : (
              <span className="inline-flex items-center gap-2">
                <Check className="h-5 w-5" />
                Подтвердить
              </span>
            )}
          </AccentButton>
        </motion.div>
      </form>

      <div className="mt-8 text-center space-y-4">
        <motion.button
          className="text-base text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
          disabled={resendMutation.isPending || cooldown > 0}
          type="button"
          whileTap={cooldown === 0 ? { scale: 0.95 } : {}}
          onClick={() => {
            resendMutation.mutate(email)
            setCooldown(60)
          }}
        >
          {resendMutation.isPending
            ? 'Отправляем...'
            : cooldown > 0
              ? `Отправить код заново (${cooldown}с)`
              : 'Отправить код заново'}
        </motion.button>

        <div>
          <motion.button
            className="inline-flex items-center gap-2 text-base text-muted-foreground hover:text-foreground transition-colors"
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onBack}
          >
            <ArrowLeft className="h-4 w-4" />
            Назад к регистрации
          </motion.button>
        </div>
      </div>
    </motion.div>
  )
}
