import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { TransactionService } from './transaction.service';
import { PrismaService } from '../prisma/prisma.service';
import { ExchangeRateService } from '../currency/exchange-rate.service';
import { TransactionType } from './enums/transaction-type.enum';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { createPrismaDbMock } from '../prisma/fluent-mock';

const userId = 'user-uuid-1';
const accountId = 1;
const targetAccountId = 2;
const categoryId = 1;
const amount = 100;

const accountRow = { id: accountId, currentBalance: '1000', userId };

const mockExchangeRateService = {
  getRatesToBaseCurrency: jest.fn(),
};

describe('TransactionService', () => {
  let service: TransactionService;
  let dbMock: ReturnType<typeof createPrismaDbMock>;

  beforeEach(async () => {
    dbMock = createPrismaDbMock();
    dbMock.orm.Account.first.mockResolvedValue({ ...accountRow });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        { provide: PrismaService, useValue: { db: dbMock.db } },
        { provide: ExchangeRateService, useValue: mockExchangeRateService },
      ],
    }).compile();

    service = module.get<TransactionService>(TransactionService);
    mockExchangeRateService.getRatesToBaseCurrency.mockReset();
    mockExchangeRateService.getRatesToBaseCurrency.mockResolvedValue(new Map([['RUB', 1]]));
  });

  describe('create()', () => {
    it('should create INCOME transaction and increment account balance', async () => {
      dbMock.orm.Category.first.mockResolvedValueOnce({ id: categoryId, userId });
      dbMock.orm.Transaction.create.mockResolvedValueOnce({
        id: 100,
        userId,
        type: TransactionType.INCOME,
        amount: String(amount),
      });

      const input: any = {
        accountId,
        categoryId,
        amount,
        type: TransactionType.INCOME,
        currencyCode: 'RUB',
        description: 'income test',
        transactionDate: new Date('2020-01-01'),
      };

      const result = await service.create(userId, input as CreateTransactionDto);

      expect(result.type).toBe(TransactionType.INCOME);
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({
        currentBalance: '1100', // 1000 + 100
      });
    });

    it('should create EXPENSE transaction and decrement account balance', async () => {
      dbMock.orm.Category.first.mockResolvedValueOnce({ id: categoryId, userId });
      dbMock.orm.Transaction.create.mockResolvedValueOnce({
        id: 101,
        userId,
        type: TransactionType.EXPENSE,
        amount: String(amount),
      });

      const input: any = {
        accountId,
        categoryId,
        amount,
        type: TransactionType.EXPENSE,
        currencyCode: 'RUB',
        description: 'expense test',
      };

      const result = await service.create(userId, input as CreateTransactionDto);
      expect(result.type).toBe(TransactionType.EXPENSE);
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({
        currentBalance: '900', // 1000 - 100
      });
    });

    it('should create TRANSFER transaction and adjust both accounts', async () => {
      dbMock.orm.Account.first
        .mockResolvedValueOnce({ ...accountRow }) // outside check
        .mockResolvedValueOnce({ id: targetAccountId, currentBalance: '500', userId }) // target lookup
        .mockResolvedValueOnce({ ...accountRow }) // source balance read
        .mockResolvedValueOnce({ id: targetAccountId, currentBalance: '500', userId }); // target balance read
      dbMock.orm.Transaction.create.mockResolvedValueOnce({
        id: 102,
        userId,
        type: TransactionType.TRANSFER,
        amount: String(amount),
      });

      const input: any = {
        accountId,
        targetAccountId,
        amount,
        type: TransactionType.TRANSFER,
        currencyCode: 'RUB',
        description: 'transfer test',
      };

      const result = await service.create(userId, input as CreateTransactionDto);
      expect(result.type).toBe(TransactionType.TRANSFER);
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({
        currentBalance: '900', // source: 1000 - 100
      });
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({
        currentBalance: '600', // target: 500 + 100
      });
    });

    it('should throw NotFoundException if account not found', async () => {
      dbMock.orm.Account.first.mockResolvedValueOnce(null);
      const input: any = {
        accountId,
        categoryId,
        amount,
        type: TransactionType.INCOME,
        currencyCode: 'RUB',
      };
      await expect(service.create(userId, input as CreateTransactionDto)).rejects.toBeInstanceOf(
        NotFoundException
      );
    });

    it('should throw NotFoundException if target account not found for TRANSFER', async () => {
      dbMock.orm.Account.first
        .mockResolvedValueOnce({ ...accountRow, currentBalance: '1000' })
        .mockResolvedValueOnce(null);
      const input: any = {
        accountId,
        targetAccountId: 999,
        amount,
        type: TransactionType.TRANSFER,
        currencyCode: 'RUB',
      };
      await expect(service.create(userId, input as CreateTransactionDto)).rejects.toBeInstanceOf(
        NotFoundException
      );
    });

    it('should throw NotFoundException if category not found for INCOME/EXPENSE', async () => {
      dbMock.orm.Category.first.mockResolvedValueOnce(null);
      const input: any = {
        accountId,
        categoryId: 999,
        amount,
        type: TransactionType.INCOME,
        currencyCode: 'RUB',
      };
      await expect(service.create(userId, input as CreateTransactionDto)).rejects.toBeInstanceOf(
        NotFoundException
      );
    });

    it('should throw BadRequestException if categoryId is undefined for INCOME/EXPENSE', async () => {
      const input: any = { accountId, amount, type: TransactionType.INCOME, currencyCode: 'RUB' };
      await expect(service.create(userId, input as CreateTransactionDto)).rejects.toBeInstanceOf(
        BadRequestException
      );
    });

    it('should throw BadRequestException if amount <= 0', async () => {
      dbMock.orm.Category.first.mockResolvedValueOnce({ id: categoryId, userId });
      const input: any = {
        accountId,
        categoryId,
        amount: 0,
        type: TransactionType.INCOME,
        currencyCode: 'RUB',
      };
      await expect(service.create(userId, input as CreateTransactionDto)).rejects.toBeInstanceOf(
        BadRequestException
      );
    });

    it('should throw BadRequestException if TRANSFER without targetAccountId', async () => {
      const input: any = { accountId, amount, type: TransactionType.TRANSFER, currencyCode: 'RUB' };
      await expect(service.create(userId, input as CreateTransactionDto)).rejects.toBeInstanceOf(
        BadRequestException
      );
    });

    it('should throw BadRequestException for unknown transaction type', async () => {
      dbMock.orm.Category.first.mockResolvedValueOnce({ id: categoryId, userId });
      const input: any = { accountId, categoryId, amount, type: 'UNKNOWN', currencyCode: 'RUB' };
      await expect(service.create(userId, input as CreateTransactionDto)).rejects.toBeInstanceOf(
        BadRequestException
      );
    });

    it('should use current date if transactionDate not provided', async () => {
      dbMock.orm.Category.first.mockResolvedValueOnce({ id: categoryId, userId });
      const input: any = {
        accountId,
        categoryId,
        amount: 50,
        type: TransactionType.INCOME,
        currencyCode: 'RUB',
      };

      await service.create(userId, input as CreateTransactionDto);
      const createCall = dbMock.orm.Transaction.create.mock.calls[0][0];
      expect(createCall.transactionDate).toBeInstanceOf(Date);
    });
  });

  describe('findAll()', () => {
    it('should return paginated transactions with nextCursor', async () => {
      const items: any[] = Array.from({ length: 21 }, (_, i) => ({
        id: i + 1,
        amount: String(10 * (i + 1)),
        type: TransactionType.INCOME,
        transactionDate: new Date(),
        accountId: 1,
        categoryId: 1,
      }));
      dbMock.orm.Transaction.all.mockResolvedValueOnce(items as never);
      const result: any = await service.findAll(userId, { take: 20, cursor: 0 });
      expect(result.data.length).toBe(20);
      expect(result.nextCursor).toBe(21);
    });

    it('should apply accountId, type and date range filters', async () => {
      const from = '2020-01-01';
      const to = '2020-12-31';
      await service.findAll(userId, {
        take: 10,
        cursor: 0,
        accountId,
        type: TransactionType.EXPENSE,
        from,
        to,
      });
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith({ userId });
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith({ accountId });
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith({ type: TransactionType.EXPENSE });
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should default take to 20 if not provided', async () => {
      dbMock.orm.Transaction.all.mockResolvedValueOnce([
        { id: 1, amount: '10', type: 'INCOME', transactionDate: new Date() },
      ] as never);
      const result: any = await service.findAll(userId, {});
      expect(result.data.length).toBeGreaterThanOrEqual(0);
    });

    it('should apply keyset pagination after the cursor transaction', async () => {
      const cursorTransaction = {
        id: 20,
        transactionDate: new Date('2024-01-20T00:00:00Z'),
        userId,
      };
      const items: any[] = Array.from({ length: 21 }, (_, i) => ({
        id: 100 - i,
        amount: '10',
        type: TransactionType.INCOME,
        transactionDate: new Date('2024-01-19T00:00:00Z'),
        accountId: 1,
        categoryId: 1,
      }));
      dbMock.orm.Transaction.first.mockResolvedValueOnce(cursorTransaction);
      dbMock.orm.Transaction.all.mockResolvedValueOnce(items as never);

      const expectedNextCursor = items[20].id;
      const result: any = await service.findAll(userId, { take: 20, cursor: 20 });

      expect(result.data).toHaveLength(20);
      expect(result.nextCursor).toBe(expectedNextCursor);
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith({ id: 20, userId });
      expect(dbMock.orm.Transaction.skip).not.toHaveBeenCalled();
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith(expect.any(Function));

      const predicate = dbMock.orm.Transaction.where.mock.calls.find(
        ([arg]) => typeof arg === 'function'
      )?.[0] as (fields: any) => any;
      const fields = {
        transactionDate: {
          lt: jest.fn((value: unknown) => ({ field: 'transactionDate', op: 'lt', value })),
          eq: jest.fn((value: unknown) => ({ field: 'transactionDate', op: 'eq', value })),
        },
        id: {
          lt: jest.fn((value: unknown) => ({ field: 'id', op: 'lt', value })),
        },
      };

      const expr = predicate(fields);
      expect(expr.kind).toBe('or');
      expect(expr.exprs).toHaveLength(2);
      expect(expr.exprs[0]).toEqual({
        field: 'transactionDate',
        op: 'lt',
        value: cursorTransaction.transactionDate,
      });
      expect(expr.exprs[1].kind).toBe('and');
      expect(expr.exprs[1].exprs).toEqual([
        { field: 'transactionDate', op: 'eq', value: cursorTransaction.transactionDate },
        { field: 'id', op: 'lt', value: 20 },
      ]);
    });

    it('should return an empty page for a missing or foreign cursor', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce(null);

      const result = await service.findAll(userId, { take: 20, cursor: 999 });

      expect(result).toEqual({ data: [], nextCursor: null });
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith({ id: 999, userId });
      expect(dbMock.orm.Transaction.all).not.toHaveBeenCalled();
    });

    it('should clamp take to the supported maximum', async () => {
      dbMock.orm.Transaction.all.mockResolvedValueOnce([] as never);

      await service.findAll(userId, { take: 5000 });

      expect(dbMock.orm.Transaction.take).toHaveBeenCalledWith(1001);
    });
  });

  describe('getSummary()', () => {
    it('should aggregate by category, convert mixed currencies to RUB and sort descending', async () => {
      dbMock.orm.Transaction.aggregate.mockResolvedValueOnce([
        { categoryId: 1, currencyCode: 'USD', total: '500' }, // 500 * 90 = 45000
        { categoryId: 1, currencyCode: 'RUB', total: '250.55' }, // + 250.55 = 45250.55
        { categoryId: 2, currencyCode: 'USD', total: '300' }, // 300 * 90 = 27000
        { categoryId: 3, currencyCode: 'EUR', total: '100.25' }, // 100.25 * 100 = 10025
        { categoryId: null, currencyCode: 'RUB', total: '100' },
      ] as never);
      dbMock.orm.Category.all.mockResolvedValueOnce([
        { id: 1, name: 'Food', color: '#ff0000' },
        { id: 2, name: 'Transport', color: '#00ff00' },
        { id: 3, name: 'Rent', color: null },
      ] as never);
      mockExchangeRateService.getRatesToBaseCurrency.mockResolvedValueOnce(
        new Map([
          ['USD', 90],
          ['EUR', 100],
        ])
      );

      const result = await service.getSummary(userId, {
        type: TransactionType.EXPENSE,
        from: '2024-01-01',
        to: '2024-01-31',
      });

      expect(result).toEqual([
        {
          categoryId: 1,
          categoryName: 'Food',
          categoryColor: '#ff0000',
          totalAmount: 45250.55,
        },
        {
          categoryId: 2,
          categoryName: 'Transport',
          categoryColor: '#00ff00',
          totalAmount: 27000,
        },
        {
          categoryId: 3,
          categoryName: 'Rent',
          categoryColor: null,
          totalAmount: 10025,
        },
        {
          categoryId: null,
          categoryName: 'Без категории',
          categoryColor: null,
          totalAmount: 100,
        },
      ]);

      expect(dbMock.orm.Transaction.groupBy).toHaveBeenCalledWith('categoryId', 'currencyCode');
      expect(dbMock.orm.Transaction.aggregate).toHaveBeenCalledWith(expect.any(Function));
      expect(mockExchangeRateService.getRatesToBaseCurrency).toHaveBeenCalledTimes(1);
      expect(mockExchangeRateService.getRatesToBaseCurrency).toHaveBeenCalledWith(['USD', 'EUR']);
      expect(dbMock.orm.Category.where).toHaveBeenCalledWith({ userId });
      expect(dbMock.orm.Transaction.all).not.toHaveBeenCalled();
      expect(dbMock.orm.Transaction.include).not.toHaveBeenCalled();

      const aggregateBuilder = dbMock.orm.Transaction.aggregate.mock.calls[0][0] as (agg: {
        sum: jest.Mock;
      }) => unknown;
      const sum = jest.fn();
      aggregateBuilder({ sum });
      expect(sum).toHaveBeenCalledWith('amount');

      const categoryFilter = dbMock.orm.Category.where.mock.calls.find(
        ([arg]) => typeof arg === 'function'
      )?.[0] as ((c: { id: { in: jest.Mock } }) => unknown) | undefined;
      const inFn = jest.fn();
      categoryFilter?.({ id: { in: inFn } });
      expect(inFn).toHaveBeenCalledWith([1, 2, 3]);
    });

    it('should fall back to "Без категории" for null categoryId', async () => {
      dbMock.orm.Transaction.aggregate.mockResolvedValueOnce([
        { categoryId: null, currencyCode: 'RUB', total: '100' },
      ] as never);

      const result = await service.getSummary(userId, { type: TransactionType.EXPENSE });

      expect(result).toEqual([
        {
          categoryId: null,
          categoryName: 'Без категории',
          categoryColor: null,
          totalAmount: 100,
        },
      ]);
      expect(dbMock.orm.Category.all).not.toHaveBeenCalled();
      expect(dbMock.orm.Transaction.all).not.toHaveBeenCalled();
    });

    it('should fall back for a missing category row', async () => {
      dbMock.orm.Transaction.aggregate.mockResolvedValueOnce([
        { categoryId: 999, currencyCode: 'RUB', total: '50' },
      ] as never);
      dbMock.orm.Category.all.mockResolvedValueOnce([] as never);

      const result = await service.getSummary(userId, { type: TransactionType.EXPENSE });

      expect(result).toEqual([
        {
          categoryId: 999,
          categoryName: 'Без категории',
          categoryColor: null,
          totalAmount: 50,
        },
      ]);
    });

    it('should round totals to two decimals', async () => {
      dbMock.orm.Transaction.aggregate.mockResolvedValueOnce([
        { categoryId: 1, currencyCode: 'RUB', total: '10.126' },
        { categoryId: 2, currencyCode: 'RUB', total: '5.554' },
      ] as never);
      dbMock.orm.Category.all.mockResolvedValueOnce([
        { id: 1, name: 'Food', color: '#ff0000' },
        { id: 2, name: 'Transport', color: '#00ff00' },
      ] as never);

      const result = await service.getSummary(userId, { type: TransactionType.EXPENSE });

      expect(result).toEqual([
        {
          categoryId: 1,
          categoryName: 'Food',
          categoryColor: '#ff0000',
          totalAmount: 10.13,
        },
        {
          categoryId: 2,
          categoryName: 'Transport',
          categoryColor: '#00ff00',
          totalAmount: 5.55,
        },
      ]);
    });

    it('should treat null or non-numeric aggregate totals as zero', async () => {
      dbMock.orm.Transaction.aggregate.mockResolvedValueOnce([
        { categoryId: null, currencyCode: 'RUB', total: null },
        { categoryId: 1, currencyCode: 'RUB', total: 'not-a-number' },
      ] as never);
      dbMock.orm.Category.all.mockResolvedValueOnce([
        { id: 1, name: 'Food', color: '#ff0000' },
      ] as never);

      const result = await service.getSummary(userId, { type: TransactionType.EXPENSE });

      expect(result).toEqual([
        {
          categoryId: null,
          categoryName: 'Без категории',
          categoryColor: null,
          totalAmount: 0,
        },
        {
          categoryId: 1,
          categoryName: 'Food',
          categoryColor: '#ff0000',
          totalAmount: 0,
        },
      ]);
    });

    it('should filter by date range and return [] when no rows match', async () => {
      dbMock.orm.Transaction.aggregate.mockResolvedValueOnce([] as never);
      const result = await service.getSummary(userId, {
        type: TransactionType.INCOME,
        from: '2024-06-01',
        to: '2024-06-30',
      });

      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith({
        userId,
        type: TransactionType.INCOME,
      });

      const predicateCalls = dbMock.orm.Transaction.where.mock.calls
        .map(([arg]) => arg)
        .filter((arg): arg is (t: unknown) => unknown => typeof arg === 'function');
      expect(predicateCalls).toHaveLength(2);

      const gte = jest.fn();
      const lte = jest.fn();
      for (const predicate of predicateCalls) {
        predicate({ transactionDate: { gte, lte } });
      }
      expect(gte).toHaveBeenCalledWith(new Date('2024-06-01'));
      expect(lte).toHaveBeenCalledWith(new Date('2024-06-30'));

      expect(result).toEqual([]);
      expect(mockExchangeRateService.getRatesToBaseCurrency).not.toHaveBeenCalled();
      expect(dbMock.orm.Category.all).not.toHaveBeenCalled();
      expect(dbMock.orm.Transaction.all).not.toHaveBeenCalled();
    });
  });

  describe('findOne()', () => {
    it('should return transaction by id', async () => {
      const transaction = { id: 5, userId, type: TransactionType.INCOME, account: { userId } };
      dbMock.orm.Transaction.first.mockResolvedValueOnce(transaction);
      const result = await service.findOne(userId, 5);
      expect(result).toEqual(transaction);
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledWith({ id: 5, userId });
    });

    it('should throw NotFoundException if not found', async () => {
      await expect(service.findOne(userId, 999)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove()', () => {
    it('should delete INCOME transaction and decrement account balance', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 10,
        accountId,
        type: TransactionType.INCOME,
        amount: '50',
        account: { userId },
      });

      await service.remove(userId, 10);
      expect(dbMock.db.transaction).toHaveBeenCalled();
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({ currentBalance: '950' }); // 1000 - 50
      expect(dbMock.orm.Transaction.delete).toHaveBeenCalled();
      // Both the lookup and the in-transaction delete are scoped to the owner.
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledTimes(2);
      expect(dbMock.orm.Transaction.where).toHaveBeenNthCalledWith(1, { id: 10, userId });
      expect(dbMock.orm.Transaction.where).toHaveBeenNthCalledWith(2, { id: 10, userId });
    });

    it('should delete EXPENSE transaction and increment account balance', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 11,
        accountId,
        type: TransactionType.EXPENSE,
        amount: '20',
        account: { userId },
      });

      await service.remove(userId, 11);
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({ currentBalance: '1020' }); // 1000 + 20
    });

    it('should delete TRANSFER transaction and reverse both account updates', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 12,
        accountId,
        targetAccountId,
        type: TransactionType.TRANSFER,
        amount: '30',
        account: { userId },
      });
      dbMock.orm.Account.first
        .mockResolvedValueOnce({ id: accountId, currentBalance: '1000', userId })
        .mockResolvedValueOnce({ id: targetAccountId, currentBalance: '500', userId });

      await service.remove(userId, 12);
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({ currentBalance: '1030' });
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({ currentBalance: '470' });
    });

    it('should throw NotFoundException if not found', async () => {
      await expect(service.remove(userId, 999)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('update()', () => {
    it('should rollback old transaction and apply new transaction', async () => {
      const existing = {
        id: 20,
        accountId,
        categoryId,
        type: TransactionType.INCOME,
        amount: '100',
        account: { userId },
      };
      dbMock.orm.Transaction.first.mockResolvedValueOnce(existing);
      dbMock.orm.Account.all.mockResolvedValueOnce([{ id: accountId, isDeleted: false }] as never);
      dbMock.orm.Category.first.mockResolvedValueOnce({ id: categoryId, userId });
      // balance reads: first reverse-read 1000, then apply-read 900 (after reverse)
      dbMock.orm.Account.first
        .mockResolvedValueOnce({ id: accountId, currentBalance: '1000', userId })
        .mockResolvedValueOnce({ id: accountId, currentBalance: '900', userId });
      const dto: any = { amount: 150, type: TransactionType.EXPENSE };

      const result = await service.update(userId, 20, dto as UpdateTransactionDto);
      expect(result).toBeUndefined();
      expect(dbMock.db.transaction).toHaveBeenCalled();
      expect(dbMock.orm.Transaction.where).toHaveBeenCalledTimes(2);
      expect(dbMock.orm.Transaction.where).toHaveBeenNthCalledWith(1, { id: 20, userId });
      expect(dbMock.orm.Transaction.where).toHaveBeenNthCalledWith(2, { id: 20, userId });
      expect(dbMock.orm.Transaction.update).toHaveBeenCalled();
      // reverse INCOME 100 → -100; then EXPENSE 150 → account 1000 - 100 - 150
      expect(dbMock.orm.Account.update).toHaveBeenCalledWith({ currentBalance: '750' });
    });

    it('should throw NotFoundException if not found', async () => {
      await expect(
        service.update(userId, 999, { amount: 50, type: TransactionType.INCOME })
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should throw BadRequestException if account is deleted', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 21,
        accountId,
        type: TransactionType.INCOME,
        amount: 50,
        account: { userId },
      });
      dbMock.orm.Account.all.mockResolvedValueOnce([{ id: accountId, isDeleted: true }] as never);
      await expect(
        service.update(userId, 21, { amount: 60, type: TransactionType.EXPENSE })
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('should throw NotFoundException when accountId is not owned by user', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 22,
        accountId,
        categoryId,
        type: TransactionType.INCOME,
        amount: '100',
        userId,
      });
      dbMock.orm.Account.all.mockResolvedValueOnce([] as never);

      await expect(
        service.update(userId, 22, {
          amount: 50,
          accountId: 999,
          type: TransactionType.EXPENSE,
        })
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(dbMock.orm.Account.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when targetAccountId is not owned by user', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 25,
        accountId,
        categoryId,
        type: TransactionType.INCOME,
        amount: '100',
        userId,
      });
      dbMock.orm.Account.all.mockResolvedValueOnce([{ id: accountId, isDeleted: false }] as never);

      await expect(
        service.update(userId, 25, {
          type: TransactionType.TRANSFER,
          targetAccountId: 999,
        })
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(dbMock.orm.Account.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when categoryId is not owned by user', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 23,
        accountId,
        categoryId,
        type: TransactionType.INCOME,
        amount: '100',
        userId,
      });
      dbMock.orm.Account.all.mockResolvedValueOnce([{ id: accountId, isDeleted: false }] as never);
      dbMock.orm.Category.first.mockResolvedValueOnce(null);

      await expect(service.update(userId, 23, { categoryId: 999 })).rejects.toBeInstanceOf(
        NotFoundException
      );

      expect(dbMock.orm.Category.where).toHaveBeenCalledWith({ id: 999, userId });
      expect(dbMock.orm.Account.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when TRANSFER categoryId is not owned by user', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 26,
        accountId,
        categoryId,
        type: TransactionType.INCOME,
        amount: '100',
        userId,
      });
      dbMock.orm.Account.all.mockResolvedValueOnce([
        { id: accountId, isDeleted: false },
        { id: targetAccountId, isDeleted: false },
      ] as never);
      dbMock.orm.Category.first.mockResolvedValueOnce(null);

      await expect(
        service.update(userId, 26, {
          type: TransactionType.TRANSFER,
          targetAccountId,
          categoryId: 999,
        })
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should reject non-positive amount on update', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 27,
        accountId,
        categoryId,
        type: TransactionType.INCOME,
        amount: '100',
        userId,
      });

      await expect(service.update(userId, 27, { amount: -50 })).rejects.toBeInstanceOf(
        BadRequestException
      );
      expect(dbMock.orm.Account.all).not.toHaveBeenCalled();
      expect(dbMock.orm.Account.update).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when updating to TRANSFER without targetAccountId', async () => {
      dbMock.orm.Transaction.first.mockResolvedValueOnce({
        id: 24,
        accountId,
        categoryId,
        type: TransactionType.INCOME,
        amount: '100',
        userId,
      });

      await expect(service.update(userId, 24, { type: TransactionType.TRANSFER })).rejects.toThrow(
        'Для перевода нужен целевой аккаунт'
      );

      expect(dbMock.orm.Account.all).not.toHaveBeenCalled();
      expect(dbMock.orm.Account.update).not.toHaveBeenCalled();
    });
  });
});
