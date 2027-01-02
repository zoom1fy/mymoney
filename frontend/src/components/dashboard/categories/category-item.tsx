'use client'

import { AlertCircle } from 'lucide-react'
import { useState } from 'react'

import { CategoryIconName, categoryIcons } from '@/types/category.type'

import { cn } from '@/lib/cn'
import { applyAlphaToHex } from '@/lib/color-utils'

interface CategoryItemProps {
  name: string
  icon?: CategoryIconName
  isEditMode?: boolean
  onClick?: () => void
  amount?: number
  color?: string
  isActive?: boolean
  isDimmed?: boolean
}

export function CategoryItem({
  name,
  icon = 'Circle',
  isEditMode = false,
  onClick,
  amount = 0,
  color = 'hsl(var(--primary))',
  isActive = false,
  isDimmed = false
}: CategoryItemProps) {
  const IconComponent = categoryIcons[icon]
  const [isHovered, setIsHovered] = useState(false)
  // On hover or when its slice is hovered the circle adopts the category colour
  const isHighlighted = isHovered || isActive
  const displayAmount = amount ?? 0
  const showErrorIcon = !IconComponent

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2.5 cursor-pointer select-none transition-all duration-300 ease-out group',
        isEditMode && 'animate-ios-wiggle',
        isActive && 'scale-[1.04]',
        isDimmed ? 'opacity-30 saturate-50' : 'opacity-100'
      )}
      style={
        isEditMode ? { animationDelay: `${Math.random() * 0.15}s` } : undefined
      }
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className={cn(
          'size-16 sm:size-18 rounded-full border border-border flex items-center justify-center transition-all duration-300',
          'group-hover:scale-105 group-hover:shadow-lg',
          isEditMode && 'animate-pulse-slow',
          showErrorIcon && 'border-destructive/50 bg-destructive/10'
        )}
        style={{
          borderColor: isHighlighted ? color : undefined,
          backgroundColor: isHighlighted
            ? applyAlphaToHex(color, 0.1)
            : undefined,
          boxShadow: isHighlighted
            ? `0 0 16px ${applyAlphaToHex(color, 0.35)}`
            : undefined
        }}
      >
        {showErrorIcon ? (
          <AlertCircle
            className="size-7 sm:size-8 transition-all duration-300"
            style={{
              color: 'hsl(var(--destructive))',
              filter: isHighlighted
                ? 'drop-shadow(0 0 8px hsl(var(--destructive))50)'
                : 'none'
            }}
          />
        ) : (
          <IconComponent
            className="size-7 sm:size-8 transition-all duration-300"
            style={{
              color: color,
              filter: isHighlighted ? `drop-shadow(0 0 8px ${color}50)` : 'none'
            }}
          />
        )}
      </div>

      <div className="flex flex-col items-center -space-y-0.5">
        <p
          className={cn(
            'text-[14px] sm:text-[15px] font-medium text-center leading-tight transition-colors duration-300',
            isHighlighted
              ? 'text-foreground'
              : 'text-muted-foreground group-hover:text-foreground'
          )}
        >
          {name}
        </p>

        <p
          className={cn(
            'text-[12px] sm:text-[13px] font-semibold tabular-nums transition-colors duration-300',
            isHighlighted
              ? 'text-foreground'
              : 'text-foreground/70 group-hover:text-foreground'
          )}
        >
          {displayAmount.toLocaleString('ru-RU')} ₽
        </p>
      </div>
    </div>
  )
}
