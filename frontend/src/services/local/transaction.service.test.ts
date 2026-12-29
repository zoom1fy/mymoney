import { describe, it, expect, vi, beforeEach } from 'vitest'

import { TransactionType } from '../../types/transaction.type'

const USER_ID = 'user-1'

const { mockSelect, mockExecute } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockExecute: vi.fn()
}))

vi.mock('./db', () => ({
  LOCAL_USER_ID: USER_ID,
  getDb: vi.fn(async () => ({
    select: mockSelect,
    execute: mockExecute
  }))
}))

vi.mock('./rates.service', () => ({
  getRatesToBaseCurrency: vi.fn(async () => new Map())
}))

type Row = Record<string, unknown>

function txRow(overrides: Row = {}): Row {
  return {
    id: 1,
    accountId: 10,
    targetAccountId: null,
    categoryId: 20,
    amount: '100',
    currencyCode: 'RUB',
    transactionDate: '2024-01-01T00:00:00.000Z',
    description: null,
    type: TransactionType.EXPENSE,
    createdAt: '2024-01-01T00:00:00.000Z',
    ...overrides
  }
}

function accountRow(id: number, overrides: Row = {}): Row {
  return { id, userId: USER_ID, isDeleted: 0, ...overrides }
}

function categoryRow(id: number, overrides: Row = {}): Row {
  return { id, userId: USER_ID, ...overrides }
}

function setupSelect({
  transactions,
  accounts = {},
  categories = {}
}: {
  transactions: Row[] | (() => Row[])
  accounts?: Record<number, Row>
  categories?: Record<number, Row>
}) {
  mockSelect.mockImplementation(async (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM "Transaction" t')) {
      return typeof transactions === 'function' ? transactions() : transactions
    }

    if (sql.includes('FROM "Account"')) {
      const account = accounts[Number(params[0])]
      return account && params[1] === USER_ID ? [account] : []
    }

    if (sql.includes('FROM "Category"')) {
      const category = categories[Number(params[0])]
      return category && params[1] === USER_ID ? [category] : []
    }

    throw new Error(`Unexpected select query: ${sql}`)
  })
}

async function loadService() {
  return (await import('./transaction.service')).transactionLocalService
}

describe('transactionLocalService', () => {
  beforeEach(() => {
    mockSelect.mockReset()
    mockExecute.mockReset()
    mockExecute.mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 })
  })

  describe('create', () => {
    it.each([-10, 0])('rejects non-positive amount %s', async amount => {
      setupSelect({
        transactions: [],
        accounts: { 10: accountRow(10) },
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(
        service.create({
          accountId: 10,
          categoryId: 20,
          amount,
          currencyCode: 'RUB',
          type: TransactionType.EXPENSE
        })
      ).rejects.toThrow('Сумма должна быть положительным числом')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('requires a target account for TRANSFER', async () => {
      setupSelect({
        transactions: [],
        accounts: { 10: accountRow(10) }
      })
      const service = await loadService()

      await expect(
        service.create({
          accountId: 10,
          amount: 100,
          currencyCode: 'RUB',
          type: TransactionType.TRANSFER
        })
      ).rejects.toThrow('Для перевода нужен целевой аккаунт')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects a deleted source account', async () => {
      setupSelect({
        transactions: [],
        accounts: { 10: accountRow(10, { isDeleted: 1 }) },
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(
        service.create({
          accountId: 10,
          categoryId: 20,
          amount: 100,
          currencyCode: 'RUB',
          type: TransactionType.EXPENSE
        })
      ).rejects.toThrow('Нельзя создать транзакцию: счёт удалён')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects a deleted target account for TRANSFER', async () => {
      setupSelect({
        transactions: [],
        accounts: {
          10: accountRow(10),
          30: accountRow(30, { isDeleted: 1 })
        }
      })
      const service = await loadService()

      await expect(
        service.create({
          accountId: 10,
          targetAccountId: 30,
          amount: 100,
          currencyCode: 'RUB',
          type: TransactionType.TRANSFER
        })
      ).rejects.toThrow('Нельзя создать транзакцию: счёт удалён')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('creates a valid expense and returns the mapped row', async () => {
      const created = txRow({
        id: 101,
        categoryId: 20,
        amount: '150',
        description: 'lunch',
        transactionDate: '2024-03-01T00:00:00.000Z',
        createdAt: '2024-03-01T00:00:00.000Z'
      })
      setupSelect({
        transactions: [created],
        accounts: { 10: accountRow(10) },
        categories: { 20: categoryRow(20) }
      })
      mockExecute.mockResolvedValueOnce({ lastInsertId: 101, rowsAffected: 1 })
      const service = await loadService()

      const result = await service.create({
        accountId: 10,
        categoryId: 20,
        amount: 150,
        currencyCode: 'RUB',
        description: 'lunch',
        type: TransactionType.EXPENSE,
        transactionDate: '2024-03-01T00:00:00.000Z'
      })

      expect(mockExecute).toHaveBeenCalledTimes(1)
      const [sql, params] = mockExecute.mock.calls[0]
      expect(sql).toContain('INSERT INTO "Transaction"')
      expect(params).toEqual([
        USER_ID,
        10,
        null,
        20,
        '150',
        'RUB',
        '2024-03-01T00:00:00.000Z',
        'lunch',
        TransactionType.EXPENSE
      ])
      expect(result).toEqual({
        id: 101,
        accountId: 10,
        targetAccountId: undefined,
        categoryId: 20,
        amount: 150,
        currencyCode: 'RUB',
        transactionDate: '2024-03-01T00:00:00.000Z',
        description: 'lunch',
        type: TransactionType.EXPENSE,
        createdAt: '2024-03-01T00:00:00.000Z',
        updatedAt: ''
      })
    })
  })

  describe('update', () => {
    it.each([-10, 0])('rejects non-positive amount %s without executing UPDATE', async amount => {
      setupSelect({
        transactions: [txRow()],
        accounts: { 10: accountRow(10) },
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(service.update(1, { amount })).rejects.toThrow(
        'Сумма должна быть положительным числом'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it.each([Number.NaN, Number.POSITIVE_INFINITY])(
      'rejects non-finite amount %s without executing UPDATE',
      async amount => {
        setupSelect({
          transactions: [txRow()],
          accounts: { 10: accountRow(10) },
          categories: { 20: categoryRow(20) }
        })
        const service = await loadService()

        await expect(service.update(1, { amount })).rejects.toThrow(
          'Сумма должна быть положительным числом'
        )
        expect(mockExecute).not.toHaveBeenCalled()
      }
    )

    it('rejects a missing or foreign source account', async () => {
      setupSelect({
        transactions: [txRow()],
        accounts: {},
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(service.update(1, { accountId: 99 })).rejects.toThrow('Аккаунт не найден')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects a deleted source account', async () => {
      setupSelect({
        transactions: [txRow()],
        accounts: { 10: accountRow(10, { isDeleted: 1 }) },
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(service.update(1, { description: 'updated' })).rejects.toThrow(
        'Нельзя обновить транзакцию: счёт удалён'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it.each([TransactionType.EXPENSE, TransactionType.INCOME])(
      'rejects a missing category for %s',
      async type => {
        setupSelect({
          transactions: [txRow({ type, categoryId: 20 })],
          accounts: { 10: accountRow(10) },
          categories: {}
        })
        const service = await loadService()

        await expect(service.update(1, { amount: 50 })).rejects.toThrow('Категория не найдена')
        expect(mockExecute).not.toHaveBeenCalled()
      }
    )

    it('rejects a foreign category when categoryId changes', async () => {
      setupSelect({
        transactions: [txRow({ categoryId: 20 })],
        accounts: { 10: accountRow(10) },
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(service.update(1, { categoryId: 99 })).rejects.toThrow('Категория не найдена')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects switching TRANSFER to EXPENSE without a categoryId', async () => {
      setupSelect({
        transactions: [
          txRow({ type: TransactionType.TRANSFER, targetAccountId: 30, categoryId: null })
        ],
        accounts: { 10: accountRow(10), 30: accountRow(30) }
      })
      const service = await loadService()

      await expect(service.update(1, { type: TransactionType.EXPENSE })).rejects.toThrow(
        'categoryId обязателен для данного типа транзакции'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects clearing categoryId on a non-TRANSFER transaction', async () => {
      setupSelect({
        transactions: [txRow({ categoryId: 20 })],
        accounts: { 10: accountRow(10) },
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(service.update(1, { categoryId: null })).rejects.toThrow(
        'categoryId обязателен для данного типа транзакции'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects TRANSFER without a target account when updating an existing transfer', async () => {
      setupSelect({
        transactions: [
          txRow({ type: TransactionType.TRANSFER, targetAccountId: null, categoryId: null })
        ],
        accounts: { 10: accountRow(10) }
      })
      const service = await loadService()

      await expect(service.update(1, { amount: 50 })).rejects.toThrow(
        'Для перевода нужен целевой аккаунт'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects switching to TRANSFER without a target account', async () => {
      setupSelect({
        transactions: [txRow({ categoryId: 20 })],
        accounts: { 10: accountRow(10) },
        categories: { 20: categoryRow(20) }
      })
      const service = await loadService()

      await expect(service.update(1, { type: TransactionType.TRANSFER })).rejects.toThrow(
        'Для перевода нужен целевой аккаунт'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects a missing or foreign target account for TRANSFER', async () => {
      setupSelect({
        transactions: [
          txRow({ type: TransactionType.TRANSFER, targetAccountId: 30, categoryId: null })
        ],
        accounts: { 10: accountRow(10) }
      })
      const service = await loadService()

      await expect(service.update(1, { amount: 50 })).rejects.toThrow(
        'Целевой аккаунт не найден'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects a deleted target account for TRANSFER', async () => {
      setupSelect({
        transactions: [
          txRow({ type: TransactionType.TRANSFER, targetAccountId: 30, categoryId: null })
        ],
        accounts: {
          10: accountRow(10),
          30: accountRow(30, { isDeleted: 1 })
        }
      })
      const service = await loadService()

      await expect(service.update(1, { amount: 50 })).rejects.toThrow(
        'Нельзя обновить транзакцию: счёт удалён'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('validates category ownership for TRANSFER when categoryId is set', async () => {
      setupSelect({
        transactions: [
          txRow({ type: TransactionType.TRANSFER, targetAccountId: 30, categoryId: null })
        ],
        accounts: { 10: accountRow(10), 30: accountRow(30) },
        categories: {}
      })
      const service = await loadService()

      await expect(service.update(1, { categoryId: 99 })).rejects.toThrow('Категория не найдена')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('updates a transaction with userId-scoped SQL and returns the mapped row', async () => {
      const original = txRow({
        categoryId: 20,
        amount: '100',
        description: 'old',
        transactionDate: '2024-01-01T10:00:00.000Z'
      })
      const updated = txRow({
        accountId: 30,
        categoryId: 40,
        amount: '250.5',
        currencyCode: 'USD',
        description: 'new',
        transactionDate: '2024-02-02T00:00:00.000Z'
      })
      let lookups = 0
      setupSelect({
        transactions: () => (lookups++ === 0 ? [original] : [updated]),
        accounts: {
          10: accountRow(10),
          30: accountRow(30)
        },
        categories: {
          20: categoryRow(20),
          40: categoryRow(40)
        }
      })
      const service = await loadService()

      const result = await service.update(1, {
        accountId: 30,
        categoryId: 40,
        amount: 250.5,
        currencyCode: 'USD',
        description: 'new',
        transactionDate: '2024-02-02T00:00:00.000Z'
      })

      expect(mockSelect).toHaveBeenCalledWith(expect.stringContaining('FROM "Account"'), [
        30,
        USER_ID
      ])
      expect(mockSelect).toHaveBeenCalledWith(expect.stringContaining('FROM "Category"'), [
        40,
        USER_ID
      ])
      expect(mockExecute).toHaveBeenCalledTimes(1)
      const [sql, params] = mockExecute.mock.calls[0]
      expect(sql).toContain('UPDATE "Transaction" SET')
      expect(sql).toContain('WHERE id = $9 AND userId = $10')
      expect(params).toEqual([
        30,
        null,
        40,
        '250.5',
        'USD',
        'new',
        TransactionType.EXPENSE,
        '2024-02-02T00:00:00.000Z',
        1,
        USER_ID
      ])
      expect(result).toEqual({
        id: 1,
        accountId: 30,
        targetAccountId: undefined,
        categoryId: 40,
        amount: 250.5,
        currencyCode: 'USD',
        transactionDate: '2024-02-02T00:00:00.000Z',
        description: 'new',
        type: TransactionType.EXPENSE,
        createdAt: '2024-01-01T00:00:00.000Z',
        updatedAt: ''
      })
    })

    it('allows a valid TRANSFER without a category', async () => {
      const original = txRow({
        type: TransactionType.TRANSFER,
        targetAccountId: 30,
        categoryId: null,
        amount: '100',
        description: 'move'
      })
      const updated = txRow({
        type: TransactionType.TRANSFER,
        targetAccountId: 30,
        categoryId: null,
        amount: '200',
        description: 'move more'
      })
      let lookups = 0
      setupSelect({
        transactions: () => (lookups++ === 0 ? [original] : [updated]),
        accounts: { 10: accountRow(10), 30: accountRow(30) }
      })
      const service = await loadService()

      const result = await service.update(1, { amount: 200, description: 'move more' })

      expect(mockExecute).toHaveBeenCalledTimes(1)
      const [sql, params] = mockExecute.mock.calls[0]
      expect(sql).toContain('WHERE id = $9 AND userId = $10')
      expect(params).toEqual([
        10,
        30,
        null,
        '200',
        'RUB',
        'move more',
        TransactionType.TRANSFER,
        '2024-01-01T00:00:00.000Z',
        1,
        USER_ID
      ])
      expect(result.categoryId).toBeUndefined()
      expect(result.targetAccountId).toBe(30)
      expect(result.amount).toBe(200)
    })
  })

  describe('delete', () => {
    it('rejects an unknown transaction', async () => {
      setupSelect({ transactions: [] })
      const service = await loadService()

      await expect(service.delete(99)).rejects.toThrow('Транзакция не найдена')
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('scopes DELETE by userId', async () => {
      setupSelect({ transactions: [txRow({ id: 5 })] })
      const service = await loadService()

      await service.delete(5)

      expect(mockSelect).toHaveBeenCalledWith(expect.stringContaining('JOIN "Account" a'), [
        5,
        USER_ID
      ])
      expect(mockExecute).toHaveBeenCalledWith(
        'DELETE FROM "Transaction" WHERE id = $1 AND userId = $2',
        [5, USER_ID]
      )
    })
  })
})
