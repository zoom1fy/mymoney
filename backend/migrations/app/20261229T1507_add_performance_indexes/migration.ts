#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/177a335280b3c1de394ebcfc468e224fab5ec7be37a4393fab7586e664f72147/contract';
import startContract from '../../snapshots/177a335280b3c1de394ebcfc468e224fab5ec7be37a4393fab7586e664f72147/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/744b95b5a2052d6ebe919cded1e1aa41208b94ec945dd0fb5bf6b8ba2546e468/contract';
import endContract from '../../snapshots/744b95b5a2052d6ebe919cded1e1aa41208b94ec945dd0fb5bf6b8ba2546e468/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createIndex({
        schema: 'public',
        table: 'account',
        index: 'account_userId_isDeleted_idx_aae6e545',
        columns: ['userId', 'isDeleted'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'category',
        index: 'category_userId_isArchived_idx_20eddf35',
        columns: ['userId', 'isArchived'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'passwordResetToken',
        index: 'passwordResetToken_userId_createdAt_idx_f726f04a',
        columns: ['userId', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transaction',
        index: 'transaction_userId_transactionDate_id_idx_7c8c099e',
        columns: ['userId', 'transactionDate', 'id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'transaction',
        index: 'transaction_userId_type_transactionDate_idx_a1854b92',
        columns: ['userId', 'type', 'transactionDate'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
