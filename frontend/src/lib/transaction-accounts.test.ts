import { describe, it, expect } from 'vitest'

import { applyTransactionToAccounts } from './transaction-accounts'
import { IAccount, AccountCategoryEnum, AccountTypeEnum } from '@/types/account.type'
import { TransactionType } from '@/types/transaction.type'

function account(id: number, currentBalance: number): IAccount {
  return {
    id,
    name: `Account ${id}`,
    categoryId: AccountCategoryEnum.ACCOUNTS,
    typeId: AccountTypeEnum.BANK,
    currencyCode: 'RUB',
    currentBalance,
    isDeleted: false,
    currencySymbol: '₽',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z'
  }
}

describe('applyTransactionToAccounts', () => {
  it('applies and reverts INCOME on the source account', () => {
    const accounts = [account(1, 1000), account(2, 500)]

    const applied = applyTransactionToAccounts(
      accounts,
      { type: TransactionType.INCOME, amount: 200, accountId: 1 },
      1
    )
    expect(applied.map(a => a.currentBalance)).toEqual([1200, 500])

    const reverted = applyTransactionToAccounts(
      applied,
      { type: TransactionType.INCOME, amount: 200, accountId: 1 },
      -1
    )
    expect(reverted.map(a => a.currentBalance)).toEqual([1000, 500])
  })

  it('applies and reverts EXPENSE on the source account', () => {
    const accounts = [account(1, 1000), account(2, 500)]

    const applied = applyTransactionToAccounts(
      accounts,
      { type: TransactionType.EXPENSE, amount: 150, accountId: 1 },
      1
    )
    expect(applied.map(a => a.currentBalance)).toEqual([850, 500])

    const reverted = applyTransactionToAccounts(
      applied,
      { type: TransactionType.EXPENSE, amount: 150, accountId: 1 },
      -1
    )
    expect(reverted.map(a => a.currentBalance)).toEqual([1000, 500])
  })

  it('applies and reverts TRANSFER on both source and target accounts', () => {
    const accounts = [account(1, 1000), account(2, 500), account(3, 50)]

    const applied = applyTransactionToAccounts(
      accounts,
      {
        type: TransactionType.TRANSFER,
        amount: 300,
        accountId: 1,
        targetAccountId: 2
      },
      1
    )
    expect(applied.map(a => a.currentBalance)).toEqual([700, 800, 50])

    const reverted = applyTransactionToAccounts(
      applied,
      {
        type: TransactionType.TRANSFER,
        amount: 300,
        accountId: 1,
        targetAccountId: 2
      },
      -1
    )
    expect(reverted.map(a => a.currentBalance)).toEqual([1000, 500, 50])
  })

  it('ignores missing target account on TRANSFER', () => {
    const accounts = [account(1, 1000), account(2, 500)]

    const result = applyTransactionToAccounts(
      accounts,
      { type: TransactionType.TRANSFER, amount: 100, accountId: 1 },
      1
    )

    expect(result.map(a => a.currentBalance)).toEqual([900, 500])
  })

  it('coerces string amounts and does not mutate the inputs', () => {
    const accounts = [account(1, 1000), account(2, 500)]
    const original = accounts.map(a => ({ ...a }))

    const result = applyTransactionToAccounts(
      accounts,
      {
        type: TransactionType.TRANSFER,
        amount: '250' as unknown as number,
        accountId: 1,
        targetAccountId: 2
      }
    )

    expect(result).not.toBe(accounts)
    expect(accounts).toEqual(original)
    expect(result[0]).toEqual({ ...account(1, 750) })
    expect(result[1]).toEqual({ ...account(2, 750) })
    expect(result[1].name).toBe('Account 2')
  })

  it('accepts an explicit revert direction as the third argument', () => {
    const accounts = [account(1, 700), account(2, 800)]

    const result = applyTransactionToAccounts(
      accounts,
      {
        type: TransactionType.TRANSFER,
        amount: 300,
        accountId: 1,
        targetAccountId: 2
      },
      -1
    )

    expect(result.map(a => a.currentBalance)).toEqual([1000, 500])
  })
})
