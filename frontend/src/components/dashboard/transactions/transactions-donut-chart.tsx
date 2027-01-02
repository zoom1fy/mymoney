'use client'

import { motion } from 'framer-motion'
import { useMemo, useState } from 'react'

import { DonutItem } from '@/lib/transactions-donut'

import { DateRangePicker } from './date-range-picker'
import { DateRangePickerSkeleton } from './skeletons/date-range-picker-skeleton'
import { TransactionsDonutChartSkeleton } from './skeletons/transactions-donut-chart-skeleton'

interface TransactionsDonutChartProps {
  donutData: DonutItem[]
  total: number
  isExpense: boolean
  range: { from: Date; to: Date }
  onRangeChange: (range: { from: Date; to: Date }) => void
  isLoading?: boolean
  activeId?: number | null
  onActiveChange?: (id: number | null) => void
}

interface TransactionDonutRingProps {
  items: DonutItem[]
  activeId: number | null
  onActiveChange: (id: number | null) => void
}

const SIZE = 360
const CENTER = SIZE / 2
const RADIUS = 142
const STROKE = 42
const OUTER_RADIUS = RADIUS + STROKE / 2
const INNER_RADIUS = RADIUS - STROKE / 2
const OUTER_CORNER_RADIUS = 3
const INNER_CORNER_RADIUS = 3
const HIT_STROKE = STROKE
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const FULL_CIRCLE = 2 * Math.PI

const formatAmount = (value: number) =>
  value.toLocaleString('ru-RU', {
    maximumFractionDigits: value % 1 === 0 ? 0 : 2
  })

const formatPercent = (value: number) =>
  `${value.toLocaleString('ru-RU', { maximumFractionDigits: 0 })}%`

function formatPolarPoint(radius: number, angle: number) {
  const x = CENTER + radius * Math.cos(angle)
  const y = CENTER + radius * Math.sin(angle)
  return `${x.toFixed(2)} ${y.toFixed(2)}`
}

// Shrink corner offsets on short arcs so small slices stay regular wedges and the path never self-intersects.
function buildRoundedSectorPath(startAngle: number, endAngle: number) {
  const sliceAngle = endAngle - startAngle
  const thickness = OUTER_RADIUS - INNER_RADIUS
  const arcLength = sliceAngle * RADIUS
  const outerCorner = Math.min(OUTER_CORNER_RADIUS, arcLength * 0.22)
  const innerCorner = Math.min(INNER_CORNER_RADIUS, arcLength * 0.22)
  const outerOffset = Math.min(outerCorner / OUTER_RADIUS, sliceAngle * 0.4)
  const innerOffset = Math.min(innerCorner / INNER_RADIUS, sliceAngle * 0.4)
  const outerInset = Math.min(outerCorner, thickness * 0.3)
  const innerInset = Math.min(innerCorner, thickness * 0.3)
  const outerSweep = Math.max(sliceAngle - 2 * outerOffset, 0)
  const innerSweep = Math.max(sliceAngle - 2 * innerOffset, 0)
  const outerLargeArc = outerSweep > Math.PI ? 1 : 0
  const innerLargeArc = innerSweep > Math.PI ? 1 : 0

  return [
    `M ${formatPolarPoint(OUTER_RADIUS - outerInset, startAngle)}`,
    `Q ${formatPolarPoint(OUTER_RADIUS, startAngle)} ${formatPolarPoint(OUTER_RADIUS, startAngle + outerOffset)}`,
    `A ${OUTER_RADIUS} ${OUTER_RADIUS} 0 ${outerLargeArc} 1 ${formatPolarPoint(OUTER_RADIUS, endAngle - outerOffset)}`,
    `Q ${formatPolarPoint(OUTER_RADIUS, endAngle)} ${formatPolarPoint(OUTER_RADIUS - outerInset, endAngle)}`,
    `L ${formatPolarPoint(INNER_RADIUS + innerInset, endAngle)}`,
    `Q ${formatPolarPoint(INNER_RADIUS, endAngle)} ${formatPolarPoint(INNER_RADIUS, endAngle - innerOffset)}`,
    `A ${INNER_RADIUS} ${INNER_RADIUS} 0 ${innerLargeArc} 0 ${formatPolarPoint(INNER_RADIUS, startAngle + innerOffset)}`,
    `Q ${formatPolarPoint(INNER_RADIUS, startAngle)} ${formatPolarPoint(INNER_RADIUS + innerInset, startAngle)}`,
    'Z'
  ].join(' ')
}

function TransactionDonutRing({
  items,
  activeId,
  onActiveChange
}: TransactionDonutRingProps) {
  const totalValue = items.reduce((sum, item) => sum + item.value, 0)

  const segments = useMemo(() => {
    if (totalValue <= 0) return []

    const maxGapAngle = (9 / CIRCUMFERENCE) * FULL_CIRCLE
    let startFraction = 0

    return items.map(item => {
      const fraction = item.value / totalValue
      const sliceStart = startFraction * FULL_CIRCLE
      startFraction += fraction
      const sliceEnd = startFraction * FULL_CIRCLE
      const sliceAngle = fraction * FULL_CIRCLE

      // Tiny slices keep a visible width instead of collapsing to their gap.
      const gapAngle =
        items.length > 1 ? Math.min(maxGapAngle, sliceAngle * 0.3) : 0
      const startAngle = -Math.PI / 2 + sliceStart + gapAngle / 2
      const endAngle = -Math.PI / 2 + sliceEnd - gapAngle / 2

      // Hit targets cover the full slice sector including half of each gap;
      // adjacent zones tile the ring without overlap so dense slices stay selectable.
      const hitArc = fraction * CIRCUMFERENCE
      const hitStart = (sliceStart / FULL_CIRCLE) * CIRCUMFERENCE

      return {
        item,
        path: buildRoundedSectorPath(startAngle, endAngle),
        hitDashArray: `${hitArc} ${CIRCUMFERENCE}`,
        hitDashOffset: -hitStart
      }
    })
  }, [items, totalValue])

  const isSingleSegment = items.length === 1
  const datasetKey = items
    .map(item => `${item.id}:${item.value}:${item.color}`)
    .join('|')

  return (
    <div className="relative aspect-square size-full">
      <div
        className="pointer-events-none absolute inset-[14%] rounded-full opacity-[0.08] blur-3xl"
        style={{
          background: items.length
            ? `conic-gradient(${items
                .map((item, index) => {
                  const start = items
                    .slice(0, index)
                    .reduce((sum, entry) => sum + entry.value, 0)
                  const offset = totalValue > 0 ? (start / totalValue) * 100 : 0
                  const end =
                    totalValue > 0
                      ? ((start + item.value) / totalValue) * 100
                      : 0
                  return `${item.color} ${offset}% ${end}%`
                })
                .join(', ')})`
            : 'transparent'
        }}
      />

      <motion.svg
        animate={{ opacity: 1, scale: 1 }}
        aria-label={
          items.length
            ? 'Круговая диаграмма расходов'
            : 'Нет данных для диаграммы'
        }
        className="relative size-full overflow-visible"
        initial={{ opacity: 0, scale: 0.94 }}
        role="img"
        transition={{ type: 'spring', stiffness: 140, damping: 20 }}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
      >
        {!items.length && (
          <circle
            className="pointer-events-none stroke-muted/40"
            cx={CENTER}
            cy={CENTER}
            fill="none"
            r={RADIUS}
            strokeWidth={STROKE}
          />
        )}

        {isSingleSegment ? (
          <circle
            cx={CENTER}
            cy={CENTER}
            fill="none"
            r={RADIUS}
            stroke={items[0].color}
            strokeWidth={STROKE}
            style={{ pointerEvents: 'none' }}
          />
        ) : (
          <motion.g
            animate={{ opacity: 1 }}
            initial={{ opacity: 0 }}
            key={datasetKey}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {segments.map(({ item, path }) => {
              const isActive = activeId === item.id
              const isDimmed = activeId !== null && !isActive

              return (
                <path
                  d={path}
                  fill={item.color}
                  key={item.id}
                  style={{
                    opacity: isDimmed ? 0.34 : 1,
                    pointerEvents: 'none',
                    transition: 'opacity 160ms ease'
                  }}
                />
              )
            })}
          </motion.g>
        )}

        {/* Invisible stroke layer aligns pointer hit zones with each slice sector. */}
        <g transform={`rotate(-90 ${CENTER} ${CENTER})`}>
          {segments.map(({ item, hitDashArray, hitDashOffset }) => (
            <circle
              cx={CENTER}
              cy={CENTER}
              fill="none"
              key={item.id}
              r={RADIUS}
              stroke="transparent"
              strokeDasharray={hitDashArray}
              strokeDashoffset={hitDashOffset}
              strokeWidth={HIT_STROKE}
              style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
              onMouseEnter={() => onActiveChange(item.id)}
              onMouseLeave={() => onActiveChange(null)}
            />
          ))}
        </g>
      </motion.svg>
    </div>
  )
}

export function TransactionsDonutChart({
  donutData,
  total,
  isExpense,
  range,
  onRangeChange,
  isLoading,
  activeId: controlledActiveId,
  onActiveChange
}: TransactionsDonutChartProps) {
  const [internalActiveId, setInternalActiveId] = useState<number | null>(null)

  const activeId =
    controlledActiveId !== undefined ? controlledActiveId : internalActiveId
  const handleActiveChange = (id: number | null) => {
    if (controlledActiveId === undefined) setInternalActiveId(id)
    onActiveChange?.(id)
  }

  const items = useMemo(
    () => donutData.filter(item => item.value > 0),
    [donutData]
  )
  const visibleTotal = useMemo(
    () => items.reduce((sum, item) => sum + item.value, 0),
    [items]
  )
  const activeItem = items.find(item => item.id === activeId)
  const effectiveActiveId = activeItem ? activeId : null
  const hasData = items.length > 0 && visibleTotal > 0

  const activePercent = activeItem
    ? (activeItem.value / visibleTotal) * 100
    : 0

  const priceText = hasData
    ? `${formatAmount(activeItem ? activeItem.value : total)} ₽`
    : 'Данных нет'
  // Keep the single-line price inside the donut hole for long amounts
  const priceScale = Math.min(8.4, 96 / Math.max(priceText.length, 1))
  const priceFontSize = `clamp(16px, ${priceScale.toFixed(2)}cqw, ${Math.round(
    (76 * priceScale) / 8.4
  )}px)`

  return (
    <div className="flex min-w-0 grow flex-col gap-4">
      <div className="flex shrink-0 justify-center">
        {isLoading ? (
          <DateRangePickerSkeleton />
        ) : (
          <DateRangePicker
            value={range}
            onChange={onRangeChange}
          />
        )}
      </div>

      {isLoading ? (
        <div className="h-[300px] w-full shrink-0 sm:h-[450px]">
          <TransactionsDonutChartSkeleton />
        </div>
      ) : (
        <div className="flex min-h-[340px] w-full grow items-center justify-center [container-type:size] sm:min-h-[460px] xl:min-h-0">
          <div className="relative aspect-square h-[min(100cqw,100cqh)] w-[min(100cqw,100cqh)] [container-type:size]">
            <TransactionDonutRing
              activeId={effectiveActiveId}
              items={hasData ? items : []}
              onActiveChange={handleActiveChange}
            />

            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="flex w-[62%] flex-col items-center text-center">
                {/* Fixed-height rows keep the price at the same vertical position */}
                <div className="relative flex h-[clamp(16px,3cqw,24px)] w-full items-center justify-center">
                  <motion.p
                    animate={{ opacity: 1, scale: 1 }}
                    className="absolute inset-0 flex items-center justify-center overflow-hidden px-1 text-[clamp(11px,2.5cqw,18px)] font-medium uppercase tracking-[0.2em] text-muted-foreground"
                    initial={{ opacity: 0, scale: 0.94 }}
                    key={
                      activeItem
                        ? `label-${activeItem.id}`
                        : `label-total-${isExpense}`
                    }
                    transition={{
                      type: 'spring',
                      stiffness: 200,
                      damping: 26,
                      mass: 0.9
                    }}
                  >
                    <span className="min-w-0 truncate">
                      {activeItem
                        ? activeItem.name
                        : isExpense
                          ? 'Расходы'
                          : 'Доходы'}
                    </span>
                  </motion.p>
                </div>

                <motion.p
                  animate={{ opacity: 1, scale: 1 }}
                  className="mt-2 flex h-[clamp(28px,8.4cqw,76px)] w-full items-center justify-center whitespace-nowrap bg-gradient-to-br from-foreground to-foreground/65 bg-clip-text font-black leading-none tabular-nums text-transparent transition-[font-size] duration-200 ease-out"
                  initial={{ opacity: 0.6, scale: 0.97 }}
                  key={
                    activeItem
                      ? `price-${activeItem.id}-${activeItem.value}`
                      : `price-total-${total}`
                  }
                  style={{ fontSize: priceFontSize }}
                  transition={{
                    type: 'spring',
                    stiffness: 180,
                    damping: 26,
                    mass: 0.9
                  }}
                >
                  {priceText}
                </motion.p>

                <div className="relative mt-2 flex h-[clamp(16px,2.8cqw,22px)] w-full items-center justify-center">
                  <motion.p
                    animate={{
                      opacity: activeItem && hasData ? 1 : 0,
                      scale: activeItem && hasData ? 1 : 0.93
                    }}
                    className="absolute inset-0 flex items-center justify-center text-[clamp(12px,2.7cqw,20px)] font-medium tabular-nums text-muted-foreground"
                    initial={{ opacity: 0, scale: 0.93 }}
                    key={
                      activeItem && hasData
                        ? `percent-${activeItem.id}`
                        : 'percent-empty'
                    }
                    transition={{
                      type: 'spring',
                      stiffness: 200,
                      damping: 26,
                      mass: 0.9
                    }}
                  >
                    {activeItem && hasData
                      ? `${formatPercent(activePercent)} от суммы`
                      : ''}
                  </motion.p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
