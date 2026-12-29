import { Test, TestingModule } from '@nestjs/testing';
import { ExchangeRateService } from './exchange-rate.service';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyService } from './currency.service';
import { CurrencyCode } from '../common/enums/currency.enum';
import { BASE_CURRENCY } from '../common/constants/base-currency.constant';
import { createPrismaDbMock } from '../prisma/fluent-mock';

describe('ExchangeRateService', () => {
  let service: ExchangeRateService;
  let dbMock: ReturnType<typeof createPrismaDbMock>;
  let mockCurrencyService: any;

  beforeEach(async () => {
    dbMock = createPrismaDbMock();

    mockCurrencyService = {
      getExchangeRate: jest.fn(),
    };

    jest.useFakeTimers();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExchangeRateService,
        { provide: PrismaService, useValue: { db: dbMock.db } },
        { provide: CurrencyService, useValue: mockCurrencyService },
      ],
    }).compile();

    service = module.get<ExchangeRateService>(ExchangeRateService);
  });

  afterEach(() => {
    service?.onModuleDestroy();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getRatesToBaseCurrency()', () => {
    it('should return map with RUB=1 and cached rates', async () => {
      dbMock.orm.ExchangeRate.all.mockResolvedValueOnce([
        { from: 'USD', to: 'RUB', rate: '90.5' },
        { from: 'EUR', to: 'RUB', rate: '98.2' },
      ] as never);
      const result = await service.getRatesToBaseCurrency(['USD', 'EUR', 'RUB']);
      expect(result.get('RUB')).toBe(1);
      expect(result.get('USD')).toBe(90.5);
      expect(result.get('EUR')).toBe(98.2);
      expect(result.size).toBe(3);
    });

    it('should live-fetch missing currencies', async () => {
      dbMock.orm.ExchangeRate.all.mockResolvedValueOnce([
        { from: 'USD', to: 'RUB', rate: '90' },
      ] as never);
      mockCurrencyService.getExchangeRate.mockResolvedValueOnce(0.011);
      dbMock.orm.ExchangeRate.upsert.mockResolvedValueOnce({});
      const result = await service.getRatesToBaseCurrency(['USD', 'BTC']);
      expect(result.get('RUB')).toBe(1);
      expect(result.get('USD')).toBe(90);
      expect(result.get('BTC')).toBe(0.011);
      expect(mockCurrencyService.getExchangeRate).toHaveBeenCalledWith('BTC', 'RUB');
    });

    // Omit currencies whose rates cannot be resolved from either DB or API.
    it('should skip missing currencies when live fetch fails', async () => {
      mockCurrencyService.getExchangeRate.mockRejectedValueOnce(new Error('API down'));
      const result = await service.getRatesToBaseCurrency(['GRAM']);
      expect(result.get('RUB')).toBe(1);
      expect(result.has('GRAM')).toBe(false);
      expect(result.size).toBe(1);
    });

    it('should live-fetch missing currencies in parallel', async () => {
      dbMock.orm.ExchangeRate.all.mockResolvedValueOnce([] as never);
      const resolvers = new Map<string, (rate: number) => void>();
      mockCurrencyService.getExchangeRate.mockImplementation(
        (from: string) =>
          new Promise<number>((resolve) => {
            resolvers.set(from, resolve);
          })
      );
      dbMock.orm.ExchangeRate.upsert.mockResolvedValue({});

      const promise = service.getRatesToBaseCurrency(['USD', 'EUR']);
      await Promise.resolve();

      expect(resolvers.has('USD')).toBe(true);
      expect(resolvers.has('EUR')).toBe(true);

      resolvers.get('USD')!(90.5);
      resolvers.get('EUR')!(98.2);
      const result = await promise;

      expect(result.get('USD')).toBe(90.5);
      expect(result.get('EUR')).toBe(98.2);
    });
  });

  describe('lifecycle', () => {
    it('should start the initial sync in the background without blocking bootstrap', () => {
      mockCurrencyService.getExchangeRate.mockReturnValue(new Promise(() => {}));

      const result = service.onApplicationBootstrap();

      expect(result).toBeUndefined();
      expect(mockCurrencyService.getExchangeRate).toHaveBeenCalledWith('USD', 'RUB');
      expect(jest.getTimerCount()).toBe(1);
    });

    it('should clear the sync interval on module destroy', () => {
      mockCurrencyService.getExchangeRate.mockResolvedValue(90);
      dbMock.orm.ExchangeRate.upsert.mockResolvedValue({});

      service.onApplicationBootstrap();
      const callsBeforeDestroy: number = mockCurrencyService.getExchangeRate.mock.calls.length;
      expect(callsBeforeDestroy).toBeGreaterThan(0);
      expect(jest.getTimerCount()).toBe(1);

      service.onModuleDestroy();
      expect(jest.getTimerCount()).toBe(0);

      jest.advanceTimersByTime(3 * 60 * 60 * 1000);
      expect(mockCurrencyService.getExchangeRate).toHaveBeenCalledTimes(callsBeforeDestroy);
    });
  });

  describe('syncRates()', () => {
    it('should fetch and upsert rates for all non-RUB currencies', async () => {
      mockCurrencyService.getExchangeRate.mockImplementation((from: string) => {
        const rates: Record<string, number> = { USD: 90.5, EUR: 98.2 };
        return Promise.resolve(rates[from] ?? null);
      });
      dbMock.orm.ExchangeRate.upsert.mockResolvedValue({});

      await service.syncRates();

      expect(mockCurrencyService.getExchangeRate).toHaveBeenCalledWith('USD', 'RUB');
      expect(mockCurrencyService.getExchangeRate).toHaveBeenCalledWith('EUR', 'RUB');
      expect(dbMock.orm.ExchangeRate.upsert).toHaveBeenCalled();
    });

    it('should fetch all currencies concurrently', async () => {
      const resolvers = new Map<string, (rate: number) => void>();
      mockCurrencyService.getExchangeRate.mockImplementation(
        (from: string) =>
          new Promise<number>((resolve) => {
            resolvers.set(from, resolve);
          })
      );
      dbMock.orm.ExchangeRate.upsert.mockResolvedValue({});

      const promise = service.syncRates();

      expect(resolvers.has('USD')).toBe(true);
      expect(resolvers.has('EUR')).toBe(true);

      for (const resolve of resolvers.values()) resolve(50);
      await promise;

      expect(dbMock.orm.ExchangeRate.upsert).toHaveBeenCalledTimes(resolvers.size);
    });

    it('should continue syncing other currencies when one fails', async () => {
      mockCurrencyService.getExchangeRate.mockImplementation((from: string) => {
        if (from === 'USD') return Promise.reject(new Error('API down'));
        return Promise.resolve(50);
      });
      dbMock.orm.ExchangeRate.upsert.mockResolvedValue({});

      await service.syncRates();

      const nonBaseCurrencies = Object.values(CurrencyCode).filter((c) => c !== BASE_CURRENCY);
      expect(dbMock.orm.ExchangeRate.upsert).toHaveBeenCalledTimes(nonBaseCurrencies.length - 1);
    });

    // Individual API failures should not prevent other currencies from syncing.
    it('should skip currencies that throw', async () => {
      mockCurrencyService.getExchangeRate.mockRejectedValue(new Error('API down'));
      dbMock.orm.ExchangeRate.upsert.mockResolvedValue({});

      await service.syncRates();

      expect(dbMock.orm.ExchangeRate.upsert).not.toHaveBeenCalled();
    });
  });
});
