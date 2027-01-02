'use client'

import { useEffect, useMemo, useState } from 'react'

import { CategoriesPanel } from '@/components/dashboard/categories/categories-panel'
import { useDashboard } from '@/components/dashboard/dashboard-provider'
import { TransactionsDonutChart } from '@/components/dashboard/transactions/transactions-donut-chart'
import { TransactionsListModal } from '@/components/dashboard/transactions/transactions-list-modal'

import { useTransactionsForPeriod } from '@/hooks/use-transactions'

export default function DashboardPage() {
  const {
    donutData,
    total,
    isExpense,
    setIsExpense,
    from,
    to,
    setRange,
    categories: allCategories,
    isLoading
  } = useDashboard()

  const [isTransactionListOpen, setIsTransactionListOpen] = useState(false)
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null)
  const [modalRange, setModalRange] = useState({
    from: new Date(from),
    to: new Date(to)
  })

  useEffect(() => {
    // Listen for the header action that opens the transaction history modal.
    const handleOpenTransactions = () => setIsTransactionListOpen(true)
    window.addEventListener('open-transactions', handleOpenTransactions)

    return () => {
      window.removeEventListener('open-transactions', handleOpenTransactions)
    }
  }, [])

  const categories = useMemo(
    () => allCategories.filter(category => category.isExpense === isExpense),
    [allCategories, isExpense]
  )

  const { data: modalTransactions = [] } = useTransactionsForPeriod(
    modalRange.from,
    modalRange.to,
    isTransactionListOpen
  )

  const handleRangeChange = (nextRange: { from: Date; to: Date }) => {
    // Drop the hovered category before the new summary arrives.
    setActiveCategoryId(null)
    setRange(nextRange.from, nextRange.to)
  }

  const handleExpenseChange = (nextIsExpense: boolean) => {
    setActiveCategoryId(null)
    setIsExpense(nextIsExpense)
  }

  const handleCloseTransactionList = () => setIsTransactionListOpen(false)

  return (
    <div className="flex grow flex-col">
      <div className="flex grow flex-col gap-8 xl:flex-row xl:gap-8">
        <div className="flex grow min-w-0 flex-col rounded-2xl border bg-card/50 p-6 lg:p-10">
          <TransactionsDonutChart
            activeId={activeCategoryId}
            donutData={donutData}
            isExpense={isExpense}
            isLoading={isLoading}
            range={{ from: new Date(from), to: new Date(to) }}
            total={total}
            onActiveChange={setActiveCategoryId}
            onRangeChange={handleRangeChange}
          />
        </div>

        <div className="flex w-full shrink-0 flex-col xl:w-115">
          <CategoriesPanel
            activeCategoryId={activeCategoryId}
            categories={categories}
            donutData={donutData}
            isExpense={isExpense}
            isLoading={isLoading}
            onExpenseChange={handleExpenseChange}
          />
        </div>
      </div>

      <TransactionsListModal
        categories={allCategories}
        isOpen={isTransactionListOpen}
        range={modalRange}
        transactions={modalTransactions}
        onClose={handleCloseTransactionList}
        onRangeChange={setModalRange}
      />
    </div>
  )
}
