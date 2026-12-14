import { motion } from 'framer-motion'
import { memo } from 'react'

import { ICategory } from '@/types/category.type'
import { ITransaction } from '@/types/transaction.type'

import { TransactionItem } from './transaction-list-item'

interface Props {
  transactions: ITransaction[]
  categoryMap: Map<number, ICategory>
  onEdit: (transaction: ITransaction) => void
}

// The parent remounts this list by key on page/filter changes, which restarts
// the entrance animation without keeping exiting rows absolutely positioned.
export const TransactionsFeed = memo(function TransactionsFeed({
  transactions,
  categoryMap,
  onEdit
}: Props) {
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col gap-2"
      initial={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
    >
      {transactions.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground">
          Транзакции не найдены
        </div>
      ) : (
        transactions.map(tx => (
          <TransactionItem
            category={
              tx.categoryId != null ? categoryMap.get(tx.categoryId) : undefined
            }
            key={tx.id}
            transaction={tx}
            onEdit={onEdit}
          />
        ))
      )}
    </motion.div>
  )
})
