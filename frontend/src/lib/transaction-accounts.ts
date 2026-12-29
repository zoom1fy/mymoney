import { IAccount } from '@/types/account.type'
import { TransactionType } from '@/types/transaction.type'

export type TransactionAccountEffect = {
  type: TransactionType
  amount: number | string
  accountId: number
  targetAccountId?: number | null
}

// Applies the transaction's balance effect to a copy of the account list.
// direction = 1 applies the effect, direction = -1 reverts it.
export function applyTransactionToAccounts(
  accounts: IAccount[],
  transaction: TransactionAccountEffect,
  direction: 1 | -1 = 1
): IAccount[] {
  const amount = Number(transaction.amount) * direction

  return accounts.map(account => {
    let delta = 0

    switch (transaction.type) {
      case TransactionType.INCOME:
        if (account.id === transaction.accountId) delta = amount
        break
      case TransactionType.EXPENSE:
        if (account.id === transaction.accountId) delta = -amount
        break
      case TransactionType.TRANSFER:
        if (account.id === transaction.accountId) delta -= amount
        if (
          transaction.targetAccountId != null &&
          account.id === transaction.targetAccountId
        ) {
          delta += amount
        }
        break
    }

    if (delta === 0) return account

    return {
      ...account,
      currentBalance: Number(account.currentBalance) + delta
    }
  })
}
