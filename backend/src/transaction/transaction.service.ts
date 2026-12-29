import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service';
import type { DbTransactionContext } from '../prisma/db';
import { money } from '../prisma/money';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { ExchangeRateService } from '../currency/exchange-rate.service';
import { BASE_CURRENCY } from '../common/constants/base-currency.constant';
import { TransactionType } from './enums/transaction-type.enum';
import { GetTransactionsDto } from './dto/get-transactions.dto';
import { GetTransactionSummaryDto } from './dto/get-transaction-summary.dto';

@Injectable()
export class TransactionService {
  constructor(
    private prisma: PrismaService,
    private exchangeRateService: ExchangeRateService
  ) {}

  // Applies a signed delta to an account balance inside the active transaction.
  private async adjustBalance(
    tx: DbTransactionContext,
    userId: string,
    accountId: number,
    delta: number
  ) {
    const account = await tx.orm.public.Account.where({ id: accountId, userId }).first();
    if (!account) {
      throw new NotFoundException('Аккаунт не найден');
    }
    await tx.orm.public.Account.where({ id: accountId, userId }).update({
      currentBalance: money(Number(account.currentBalance) + delta),
    });
  }

  // Runs balance updates + transaction creation inside a single transaction
  // to prevent partial updates if any step fails (e.g., debit without credit).
  async create(userId: string, dto: CreateTransactionDto) {
    const { accountId, categoryId, targetAccountId, amount, currencyCode, description, type } = dto;

    const account = await this.prisma.db.orm.public.Account.where({
      id: accountId,
      userId,
    }).first();
    if (!account) throw new NotFoundException('Аккаунт не найден');

    const category =
      categoryId !== undefined
        ? await this.prisma.db.orm.public.Category.where({ id: categoryId, userId }).first()
        : null;
    if (type !== TransactionType.TRANSFER) {
      if (categoryId === undefined) {
        throw new BadRequestException('categoryId обязателен для данного типа транзакции');
      }

      if (!category) {
        throw new NotFoundException('Категория не найдена');
      }
    }

    const value = Number(amount);
    if (!value || value <= 0) {
      throw new BadRequestException('Сумма должна быть положительным числом');
    }

    return this.prisma.db.transaction(async (tx) => {
      switch (type) {
        case TransactionType.INCOME:
          await this.adjustBalance(tx, userId, accountId, value);
          break;

        case TransactionType.EXPENSE:
          await this.adjustBalance(tx, userId, accountId, -value);
          break;

        case TransactionType.TRANSFER: {
          if (!targetAccountId) {
            throw new BadRequestException('Для перевода нужен целевой аккаунт');
          }

          const targetAccount = await tx.orm.public.Account.where({
            id: targetAccountId,
            userId,
          }).first();
          if (!targetAccount) {
            throw new NotFoundException('Целевой аккаунт не найден');
          }

          await this.adjustBalance(tx, userId, accountId, -value);
          await this.adjustBalance(tx, userId, targetAccountId, value);
          break;
        }

        default:
          throw new BadRequestException(`Неизвестный тип транзакции: ${String(type)}`);
      }

      return tx.orm.public.Transaction.create({
        userId,
        accountId,
        targetAccountId: targetAccountId ?? null,
        categoryId: categoryId ?? null,
        amount: money(value),
        currencyCode,
        description: description ?? null,
        transactionDate: dto.transactionDate ? new Date(dto.transactionDate) : new Date(),
        type,
      });
    });
  }

  // Fetches take+1 items so we can detect the next page without an extra count query.
  // If results exceed take, the extra item becomes nextCursor; it is removed from data.
  private applyPagination<T extends { id: number }>(
    results: T[],
    take: number
  ): { data: T[]; nextCursor: number | null } {
    let nextCursor: number | null = null;

    if (results.length > take) {
      const nextItem = results.pop();
      nextCursor = nextItem?.id ?? null;
    }

    return { data: results, nextCursor };
  }

  async findAll(userId: string, query: GetTransactionsDto) {
    const rawTake = Number(query.take ?? 20);
    const take = Math.min(Math.max(Number.isFinite(rawTake) ? Math.trunc(rawTake) : 20, 1), 1000);
    const cursorId = query.cursor ? Number(query.cursor) : undefined;
    const { accountId, type, from, to } = query;

    let cursorTransaction: { id: number; transactionDate: Date } | null = null;
    if (cursorId !== undefined) {
      // Scope the cursor lookup to the user so foreign IDs behave like unknown cursors.
      cursorTransaction = await this.prisma.db.orm.public.Transaction.where({
        id: cursorId,
        userId,
      }).first();
      if (!cursorTransaction) {
        return { data: [], nextCursor: null };
      }
    }

    let chain = this.prisma.db.orm.public.Transaction.where({ userId });
    if (accountId) chain = chain.where({ accountId });
    if (type) chain = chain.where({ type });
    if (from) chain = chain.where((t) => t.transactionDate.gte(new Date(from)));
    if (to) chain = chain.where((t) => t.transactionDate.lte(new Date(to)));
    if (cursorTransaction) {
      const cursorDate = cursorTransaction.transactionDate;
      const cursorRowId = cursorTransaction.id;
      chain = chain.where((t) =>
        or(
          t.transactionDate.lt(cursorDate),
          and(t.transactionDate.eq(cursorDate), t.id.lt(cursorRowId))
        )
      );
    }

    const results = await chain
      .orderBy([(t) => t.transactionDate.desc(), (t) => t.id.desc()])
      .take(take + 1)
      .all();

    return this.applyPagination(results, take);
  }

  async getSummary(userId: string, query: GetTransactionSummaryDto) {
    const { type, from, to } = query;

    // Aggregate in SQL so large histories do not load every transaction row into memory.
    let chain = this.prisma.db.orm.public.Transaction.where({ userId, type });
    if (from) chain = chain.where((t) => t.transactionDate.gte(new Date(from)));
    if (to) chain = chain.where((t) => t.transactionDate.lte(new Date(to)));

    const rows = await chain
      .groupBy('categoryId', 'currencyCode')
      .aggregate((agg) => ({ total: agg.sum('amount') }));

    if (rows.length === 0) return [];

    const baseCurrency = String(BASE_CURRENCY);
    const currencies = [
      ...new Set(rows.map((row) => row.currencyCode).filter((code) => code !== baseCurrency)),
    ];
    // Avoid querying exchange rates with an empty IN list when everything is already in the base currency.
    const rateMap =
      currencies.length > 0
        ? await this.exchangeRateService.getRatesToBaseCurrency(currencies)
        : new Map<string, number>([[baseCurrency, 1]]);

    const categoryIds = [
      ...new Set(rows.map((row) => row.categoryId).filter((id): id is number => id !== null)),
    ];
    // Archived categories are included on purpose: historical transactions can still reference them.
    const categories =
      categoryIds.length > 0
        ? await this.prisma.db.orm.public.Category.where({ userId })
            .where((c) => c.id.in(categoryIds))
            .all()
        : [];
    const categoryMap = new Map(categories.map((category) => [category.id, category]));

    const rubTotals = new Map<number, { name: string; color: string | null; total: number }>();

    for (const row of rows) {
      const numericTotal = Number(row.total ?? 0);
      const amount = Number.isNaN(numericTotal) ? 0 : numericTotal;
      const rate = rateMap.get(row.currencyCode) ?? 1;
      const rubAmount = amount * rate;

      const categoryId = row.categoryId ?? 0;
      const category = row.categoryId !== null ? categoryMap.get(row.categoryId) : undefined;
      const existing = rubTotals.get(categoryId);
      if (existing) {
        existing.total += rubAmount;
      } else {
        rubTotals.set(categoryId, {
          name: category?.name ?? 'Без категории',
          color: category?.color ?? null,
          total: rubAmount,
        });
      }
    }

    return Array.from(rubTotals.entries())
      .map(([categoryId, { name, color, total }]) => ({
        categoryId: categoryId === 0 ? null : categoryId,
        categoryName: name,
        categoryColor: color,
        totalAmount: Math.round(total * 100) / 100,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }

  async findOne(userId: string, id: number) {
    const transaction = await this.prisma.db.orm.public.Transaction.where({
      id,
      userId,
    }).first();

    if (!transaction) throw new NotFoundException('Транзакция не найдена');

    return transaction;
  }

  async remove(userId: string, id: number) {
    const transaction = await this.prisma.db.orm.public.Transaction.where({
      id,
      userId,
    }).first();

    if (!transaction) throw new NotFoundException('Транзакция не найдена');

    const amount = Number(transaction.amount);

    await this.prisma.db.transaction(async (tx) => {
      if ((transaction.type as TransactionType) === TransactionType.INCOME) {
        // Revert income: deduct money
        await this.adjustBalance(tx, userId, transaction.accountId, -amount);
      } else if ((transaction.type as TransactionType) === TransactionType.EXPENSE) {
        // Revert expense: refund money
        await this.adjustBalance(tx, userId, transaction.accountId, amount);
      } else if ((transaction.type as TransactionType) === TransactionType.TRANSFER) {
        // Revert transfer: refund source, deduct from target
        await this.adjustBalance(tx, userId, transaction.accountId, amount);
        if (transaction.targetAccountId) {
          await this.adjustBalance(tx, userId, transaction.targetAccountId, -amount);
        }
      }

      await tx.orm.public.Transaction.where({ id, userId }).delete();
    });
  }

  // Reverts the old transaction effect on balances, then applies the new one.
  // This supports changing amount, type, or account within a single operation.
  async update(userId: string, id: number, dto: UpdateTransactionDto) {
    const transaction = await this.prisma.db.orm.public.Transaction.where({
      id,
      userId,
    }).first();

    if (!transaction) throw new NotFoundException('Транзакция не найдена');

    const oldAmount = Number(transaction.amount);
    const newAmount = dto.amount !== undefined ? Number(dto.amount) : oldAmount;
    if (!newAmount || newAmount <= 0) {
      throw new BadRequestException('Сумма должна быть положительным числом');
    }

    const newType = (dto.type ?? transaction.type) as TransactionType;
    const applyAccountId = dto.accountId ?? transaction.accountId;
    const targetAccountId =
      dto.targetAccountId !== undefined ? dto.targetAccountId : transaction.targetAccountId;
    const newCategoryId = dto.categoryId !== undefined ? dto.categoryId : transaction.categoryId;

    if (newType === TransactionType.TRANSFER && !targetAccountId) {
      throw new BadRequestException('Для перевода нужен целевой аккаунт');
    }

    const accountsToCheck = new Set<number>();
    if (applyAccountId !== null && applyAccountId !== undefined) {
      accountsToCheck.add(applyAccountId);
    }
    if (targetAccountId !== null && targetAccountId !== undefined) {
      accountsToCheck.add(targetAccountId);
    }

    if (accountsToCheck.size > 0) {
      const accountIds = [...accountsToCheck];
      const accounts = await this.prisma.db.orm.public.Account.where({ userId })
        .where((a) => a.id.in(accountIds))
        .all();

      const deletedAccount = accounts.find((acc) => acc.isDeleted);
      if (deletedAccount) {
        throw new BadRequestException('Нельзя обновить транзакцию: счёт удалён');
      }

      const ownedAccountIds = new Set(accounts.map((acc) => acc.id));
      if (accountIds.some((accountId) => !ownedAccountIds.has(accountId))) {
        throw new NotFoundException('Аккаунт не найден');
      }
    }

    if (newType !== TransactionType.TRANSFER) {
      if (newCategoryId === null || newCategoryId === undefined) {
        throw new BadRequestException('categoryId обязателен для данного типа транзакции');
      }
    }

    const categoryIdToValidate =
      newType === TransactionType.TRANSFER
        ? dto.categoryId !== undefined && dto.categoryId !== null
          ? dto.categoryId
          : undefined
        : newCategoryId;

    if (categoryIdToValidate !== null && categoryIdToValidate !== undefined) {
      const category = await this.prisma.db.orm.public.Category.where({
        id: categoryIdToValidate,
        userId,
      }).first();
      if (!category) {
        throw new NotFoundException('Категория не найдена');
      }
    }

    await this.prisma.db.transaction(async (tx) => {
      // Reverse the original transaction's effect on balances to restore account state.
      if ((transaction.type as TransactionType) === TransactionType.INCOME) {
        await this.adjustBalance(tx, userId, transaction.accountId, -oldAmount);
      } else if ((transaction.type as TransactionType) === TransactionType.EXPENSE) {
        await this.adjustBalance(tx, userId, transaction.accountId, oldAmount);
      } else if ((transaction.type as TransactionType) === TransactionType.TRANSFER) {
        await this.adjustBalance(tx, userId, transaction.accountId, oldAmount);
        if (transaction.targetAccountId) {
          await this.adjustBalance(tx, userId, transaction.targetAccountId, -oldAmount);
        }
      }

      // Apply the updated transaction values (amount, type, account) to balances.
      if (newType === TransactionType.INCOME) {
        await this.adjustBalance(tx, userId, applyAccountId, newAmount);
      } else if (newType === TransactionType.EXPENSE) {
        await this.adjustBalance(tx, userId, applyAccountId, -newAmount);
      } else if (newType === TransactionType.TRANSFER) {
        await this.adjustBalance(tx, userId, applyAccountId, -newAmount);
        if (targetAccountId) {
          await this.adjustBalance(tx, userId, targetAccountId, newAmount);
        }
      }

      await tx.orm.public.Transaction.where({ id, userId }).update({
        accountId: applyAccountId,
        targetAccountId,
        categoryId: newCategoryId,
        amount: money(newAmount),
        currencyCode: dto.currencyCode ?? transaction.currencyCode,
        description: dto.description !== undefined ? dto.description : transaction.description,
        type: newType,
        transactionDate: dto.transactionDate
          ? new Date(dto.transactionDate)
          : transaction.transactionDate,
      });
    });
  }
}
