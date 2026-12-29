import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockSelect, mockExecute } = vi.hoisted(() => ({
  mockSelect: vi.fn(),
  mockExecute: vi.fn(),
}))

vi.mock('./db', () => ({
  LOCAL_USER_ID: 'user-1',
  getDb: vi.fn(async () => ({
    select: mockSelect,
    execute: mockExecute,
  })),
}))

import { categoryLocalService } from './category.service'

function categoryRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: 'Root',
    icon: 'default',
    currencyCode: 'RUB',
    color: '',
    isExpense: 1,
    parentId: null,
    isArchived: 0,
    createdAt: '2024-01-01',
    updatedAt: '2024-01-01',
    ...overrides,
  }
}

describe('categoryLocalService', () => {
  beforeEach(() => {
    mockSelect.mockReset()
    mockExecute.mockReset()
  })

  describe('delete()', () => {
    it('archives the category and all descendants in a single recursive statement', async () => {
      mockSelect.mockResolvedValueOnce([categoryRow({ id: 1, isArchived: 0 })])
      mockExecute.mockResolvedValueOnce({ rowsAffected: 3 })

      const result = await categoryLocalService.delete(1)

      expect(mockExecute).toHaveBeenCalledTimes(1)
      const [sql, params] = mockExecute.mock.calls[0]
      expect(sql).toContain('WITH RECURSIVE descendants(id) AS')
      expect(sql).toContain('UPDATE "Category" SET isArchived = 1')
      expect(params).toEqual([1, 'user-1'])
      expect(result).toEqual({ success: true })
    })

    it('returns success without updating when already archived', async () => {
      mockSelect.mockResolvedValueOnce([categoryRow({ id: 1, isArchived: 1 })])

      const result = await categoryLocalService.delete(1)

      expect(result).toEqual({ success: true })
      expect(mockExecute).not.toHaveBeenCalled()
    })
  })

  describe('unarchive()', () => {
    it('unarchives the category and all descendants in a single recursive statement', async () => {
      mockSelect
        .mockResolvedValueOnce([categoryRow({ id: 1, isArchived: 1 })])
        .mockResolvedValueOnce([categoryRow({ id: 1, isArchived: 0 })])

      const result = await categoryLocalService.unarchive(1)

      expect(mockExecute).toHaveBeenCalledTimes(1)
      const [sql, params] = mockExecute.mock.calls[0]
      expect(sql).toContain('WITH RECURSIVE descendants(id) AS')
      expect(sql).toContain('UPDATE "Category" SET isArchived = 0')
      expect(params).toEqual([1, 'user-1'])
      expect(result).toMatchObject({ id: 1, isArchived: false })
    })

    it('throws when the parent is archived', async () => {
      mockSelect
        .mockResolvedValueOnce([categoryRow({ id: 2, parentId: 1, isArchived: 1 })])
        .mockResolvedValueOnce([categoryRow({ id: 1, isArchived: 1 })])

      await expect(categoryLocalService.unarchive(2)).rejects.toThrow(
        'Нельзя разархивировать категорию, пока её родитель в архиве'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })
  })

  describe('update()', () => {
    it('rejects self-parenting', async () => {
      mockSelect
        .mockResolvedValueOnce([categoryRow({ id: 1, parentId: null, isArchived: 0 })])
        .mockResolvedValueOnce([categoryRow({ id: 1, parentId: null, isArchived: 0 })])

      await expect(categoryLocalService.update(1, { parentId: 1 })).rejects.toThrow(
        'Нельзя сделать категорию подкатегорией самой себя или своего потомка'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('rejects making a category a child of its descendant', async () => {
      mockSelect
        .mockResolvedValueOnce([categoryRow({ id: 1, parentId: null, isArchived: 0 })])
        .mockResolvedValueOnce([categoryRow({ id: 3, parentId: 2, isArchived: 0 })])
        .mockResolvedValueOnce([
          { id: 1, parentId: null },
          { id: 2, parentId: 1 },
          { id: 3, parentId: 2 },
        ])

      await expect(categoryLocalService.update(1, { parentId: 3 })).rejects.toThrow(
        'Нельзя сделать категорию подкатегорией самой себя или своего потомка'
      )
      expect(mockExecute).not.toHaveBeenCalled()
    })

    it('allows a valid parent change and scopes the UPDATE by userId', async () => {
      mockSelect
        .mockResolvedValueOnce([categoryRow({ id: 1, parentId: null, isArchived: 0 })])
        .mockResolvedValueOnce([categoryRow({ id: 3, parentId: 2, isArchived: 0 })])
        .mockResolvedValueOnce([
          { id: 1, parentId: null },
          { id: 2, parentId: null },
          { id: 3, parentId: 2 },
        ])
        .mockResolvedValueOnce([categoryRow({ id: 1, parentId: 3, isArchived: 0 })])

      const result = await categoryLocalService.update(1, { parentId: 3 })

      expect(mockExecute).toHaveBeenCalledTimes(1)
      const [sql, params] = mockExecute.mock.calls[0]
      expect(sql).toContain('WHERE id = $2 AND userId = $3')
      expect(params).toEqual([3, 1, 'user-1'])
      expect(result).toMatchObject({ id: 1, parentId: 3 })
    })
  })
})
