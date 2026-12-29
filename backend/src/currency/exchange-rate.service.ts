import { Injectable, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { BASE_CURRENCY } from '../common/constants/base-currency.constant';
import { CurrencyCode } from '../common/enums/currency.enum';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyService } from './currency.service';

@Injectable()
export class ExchangeRateService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly syncIntervalMs = 3 * 60 * 60 * 1000;
  private syncTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private prisma: PrismaService,
    private currencyService: CurrencyService
  ) {}

  onApplicationBootstrap() {
    void this.runSyncSafely();
    this.syncTimer = setInterval(() => void this.runSyncSafely(), this.syncIntervalMs);
  }

  onModuleDestroy() {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }

  private async runSyncSafely() {
    try {
      await this.syncRates();
    } catch {
      // Keep the scheduler alive if a sync fails outside per-currency handling.
    }
  }

  async syncRates() {
    const currencies = Object.values(CurrencyCode).filter((c) => c !== BASE_CURRENCY);
    await Promise.all(
      currencies.map(async (from) => {
        try {
          const rate = await this.currencyService.getExchangeRate(from, BASE_CURRENCY);
          await this.upsertRate(from, rate);
        } catch {
          // skip if rate unavailable
        }
      })
    );
  }

  /** Convert an amount from any currency into the base currency using the latest stored rate. */
  async convertToBaseCurrency(amount: number, from: string): Promise<number> {
    // Currency codes arrive from the database as plain strings
    if (from === String(BASE_CURRENCY)) return amount;
    let rate: number | null = null;
    const row = await this.prisma.db.orm.public.ExchangeRate.where({
      from,
      to: BASE_CURRENCY,
    }).first();
    if (row) {
      rate = Number(row.rate);
    } else {
      rate = await this.fetchAndStoreRate(from);
    }
    if (rate === null) return amount;
    return amount * rate;
  }

  /** Bulk-fetch rates towards the base currency — try DB first, live-fetch any missing currencies. */
  async getRatesToBaseCurrency(currencies: string[]): Promise<Map<string, number>> {
    const base = String(BASE_CURRENCY);
    const cached = await this.prisma.db.orm.public.ExchangeRate.where({ to: BASE_CURRENCY })
      .where((r) => r.from.in(currencies))
      .all();
    const map = new Map<string, number>(cached.map((r) => [r.from, Number(r.rate)]));
    map.set(base, 1);

    const missing = currencies.filter((c) => c !== base && !map.has(c));
    await Promise.all(
      missing.map(async (from) => {
        const rate = await this.fetchAndStoreRate(from);
        if (rate !== null) map.set(from, rate);
      })
    );

    return map;
  }

  private async upsertRate(from: string, rate: number) {
    await this.prisma.db.orm.public.ExchangeRate.upsert({
      conflictOn: { from, to: BASE_CURRENCY },
      update: { rate: String(rate) },
      create: { from, to: BASE_CURRENCY, rate: String(rate) },
    });
  }

  /** Try to fetch a live rate and persist it, return null on failure. */
  private async fetchAndStoreRate(from: string): Promise<number | null> {
    try {
      const rate = await this.currencyService.getExchangeRate(from, BASE_CURRENCY);
      await this.upsertRate(from, rate);
      return rate;
    } catch {
      return null;
    }
  }
}
