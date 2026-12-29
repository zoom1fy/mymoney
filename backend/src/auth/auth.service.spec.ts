import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { UserService } from '../user/user.service';
import { TasksService } from '../queue/tasks.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { TOKEN_CONFIG, TokenConfig } from '../config/token.config';
import { createPrismaDbMock } from '../prisma/fluent-mock';

jest.mock('argon2', () => ({
  verify: jest.fn(),
  hash: jest.fn(),
}));
import { verify } from 'argon2';

const TEST_EMAIL = 'test@example.com';
const TEST_PASSWORD = 'password123';
const TEST_USER_ID = 'user-uuid-1';

const mockTokenConfig: TokenConfig = {
  accessTokenExpiresIn: '15m',
  refreshTokenExpiresIn: '7d',
  refreshTokenName: 'refresh_token',
  refreshTokenCookieOptions: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
  } as const,
};

const mockResponse = {
  cookie: jest.fn(),
} as unknown as Response;

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  let userService: Partial<UserService>;
  let dbMock: ReturnType<typeof createPrismaDbMock>;
  let tokenConfig: TokenConfig;

  const dto: LoginDto = { email: TEST_EMAIL, password: TEST_PASSWORD };

  const mockUser = {
    id: TEST_USER_ID,
    email: TEST_EMAIL,
    passwordHash: 'hash',
    createdAt: new Date(),
    lastLogin: new Date(),
  };

  beforeEach(async () => {
    // Stub all external dependencies to isolate AuthService behavior
    const mockJwtService = {
      sign: jest.fn(),
      verifyAsync: jest.fn(),
      decode: jest.fn(),
    } as unknown as JwtService;

    const mockUserService: Partial<UserService> = {
      getByEmail: jest.fn(),
      create: jest.fn(),
      createFromHash: jest.fn(),
      findById: jest.fn(),
    };

    const mockTasksService = {
      sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
      seedNewUser: jest.fn().mockResolvedValue(undefined),
    };

    dbMock = createPrismaDbMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: JwtService, useValue: mockJwtService },
        { provide: UserService, useValue: mockUserService },
        { provide: TasksService, useValue: mockTasksService },
        { provide: PrismaService, useValue: { db: dbMock.db } },
        { provide: TOKEN_CONFIG, useValue: mockTokenConfig },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jwtService = module.get<JwtService>(JwtService);
    userService = module.get<UserService>(UserService);
    tokenConfig = mockTokenConfig;

    (jwtService.sign as jest.Mock).mockImplementation((payload: any, options: any) => {
      if (options?.expiresIn === tokenConfig.accessTokenExpiresIn) {
        return 'ACCESS_TOKEN';
      }
      if (options?.expiresIn === tokenConfig.refreshTokenExpiresIn) {
        return 'REFRESH_TOKEN';
      }
      return 'TOKEN';
    });

    (jwtService.verifyAsync as jest.Mock).mockImplementation(() => null);
    (verify as jest.Mock).mockResolvedValue(true);
  });

  describe('login()', () => {
    it('should return user and tokens when credentials are valid', async () => {
      (userService.getByEmail as jest.Mock).mockResolvedValueOnce(mockUser);
      dbMock.orm.User.update.mockResolvedValueOnce(mockUser);

      const result = await service.login(dto);

      expect(result.user).toEqual({ id: TEST_USER_ID, email: TEST_EMAIL });
      expect(result.accessToken).toBe('ACCESS_TOKEN');
      expect(result.refreshToken).toBe('REFRESH_TOKEN');
      expect(dbMock.orm.User.where).toHaveBeenCalledWith({ id: TEST_USER_ID });
    });

    it('should throw NotFoundException if user not found', async () => {
      (userService.getByEmail as jest.Mock).mockResolvedValueOnce(null);
      await expect(service.login(dto)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('should throw NotFoundException if password is invalid', async () => {
      (userService.getByEmail as jest.Mock).mockResolvedValueOnce(mockUser);
      (verify as jest.Mock).mockResolvedValueOnce(false);
      await expect(service.login(dto)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('register()', () => {
    it('should create pending user and return email', async () => {
      (userService.getByEmail as jest.Mock).mockResolvedValueOnce(null);
      dbMock.orm.PendingUser.create.mockResolvedValueOnce({});

      const result = await service.register(dto);

      expect(result).toEqual({ email: TEST_EMAIL });
      expect(dbMock.orm.PendingUser.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: TEST_EMAIL })
      );
    });

    it('should throw ConflictException if user already exists', async () => {
      (userService.getByEmail as jest.Mock).mockResolvedValueOnce(mockUser);
      await expect(service.register(dto)).rejects.toThrow('уже существует');
    });
  });

  describe('verifyEmail()', () => {
    it('should verify email and return tokens', async () => {
      const code = '123456';
      const pendingUser = {
        id: 'pending-1',
        email: TEST_EMAIL,
        passwordHash: 'hash',
        code,
        sentAt: new Date(),
      };
      dbMock.orm.PendingUser.first.mockResolvedValueOnce(pendingUser);
      (userService.createFromHash as jest.Mock).mockResolvedValueOnce(mockUser);
      dbMock.orm.PendingUser.delete.mockResolvedValueOnce({});

      const result = await service.verifyEmail(TEST_EMAIL, code);

      expect(result.accessToken).toBe('ACCESS_TOKEN');
      expect(result.refreshToken).toBe('REFRESH_TOKEN');
      expect(dbMock.orm.PendingUser.delete).toHaveBeenCalled();
    });

    it('should throw BadRequestException if code expired', async () => {
      const code = '123456';
      const oldDate = new Date(Date.now() - 20 * 60 * 1000);
      const pendingUser = {
        id: 'pending-1',
        email: TEST_EMAIL,
        passwordHash: 'hash',
        code,
        sentAt: oldDate,
      };
      dbMock.orm.PendingUser.first.mockResolvedValueOnce(pendingUser);

      await expect(service.verifyEmail(TEST_EMAIL, code)).rejects.toThrow('истёк');
    });
  });

  describe('resendCode()', () => {
    it('should generate new code and send email', async () => {
      const pendingUser = {
        id: 'pending-1',
        email: TEST_EMAIL,
        sentAt: new Date(Date.now() - 120 * 1000),
      };
      dbMock.orm.PendingUser.first.mockResolvedValueOnce(pendingUser);

      const result = await service.resendCode(TEST_EMAIL);

      expect(result).toEqual({ message: 'Новый код отправлен на почту' });
      expect(dbMock.orm.PendingUser.update).toHaveBeenCalled();
    });
  });

  describe('forgotPassword()', () => {
    it('should create reset token and send email', async () => {
      (userService.getByEmail as jest.Mock).mockResolvedValueOnce(mockUser);
      dbMock.orm.PasswordResetToken.create.mockResolvedValueOnce({});

      const result = await service.forgotPassword(TEST_EMAIL);

      expect(result).toEqual({ message: 'Код для восстановления пароля отправлен на почту' });
      expect(dbMock.orm.PasswordResetToken.create).toHaveBeenCalled();
    });
  });

  describe('resetPassword()', () => {
    it('should reset password with valid token', async () => {
      const code = '123456';
      const resetToken = {
        id: 'token-id',
        userId: TEST_USER_ID,
        code,
        expiresAt: new Date(Date.now() + 60000),
        usedAt: null,
      };
      (userService.getByEmail as jest.Mock).mockResolvedValueOnce(mockUser);
      dbMock.orm.PasswordResetToken.first.mockResolvedValueOnce(resetToken);

      const result = await service.resetPassword(TEST_EMAIL, code, 'newPass1');

      expect(result).toEqual({ message: 'Пароль успешно изменён' });
      expect(dbMock.db.transaction).toHaveBeenCalled();
      expect(dbMock.orm.User.update).toHaveBeenCalledWith(expect.objectContaining({}));
    });
  });

  describe('getNewTokens()', () => {
    it('should return new tokens when refresh token is valid', async () => {
      (jwtService.verifyAsync as jest.Mock).mockResolvedValueOnce({ id: TEST_USER_ID } as any);
      (userService.findById as jest.Mock).mockResolvedValueOnce(mockUser);

      const result = await (service as any).getNewTokens('VALID_REFRESH_TOKEN');

      expect(result.user).toMatchObject({ id: TEST_USER_ID, email: TEST_EMAIL });
      expect(result.accessToken).toBe('ACCESS_TOKEN');
      expect(result.refreshToken).toBe('REFRESH_TOKEN');
    });

    it('should throw UnauthorizedException if refresh token is invalid', async () => {
      (jwtService.verifyAsync as jest.Mock).mockResolvedValueOnce(null);
      await expect(service.getNewTokens('BAD_TOKEN')).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('should throw NotFoundException if user not found after token verification', async () => {
      (jwtService.verifyAsync as jest.Mock).mockResolvedValueOnce({ id: TEST_USER_ID } as any);
      (userService.findById as jest.Mock).mockResolvedValueOnce(undefined);
      await expect(service.getNewTokens('TOKEN')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('addRefreshTokenToResponse()', () => {
    const ORIGINAL_DATE = Date;
    const MOCK_DATE = new Date('2026-05-01T12:00:00Z');
    const REFRESH_TOKEN_EXP = Math.floor(new Date('2026-05-08T12:00:00Z').getTime() / 1000);
    beforeEach(() => {
      (global as any).Date = class extends ORIGINAL_DATE {
        constructor(...args: any[]) {
          if (args.length === 0) {
            super(MOCK_DATE.getTime());
          } else {
            super(...(args as [string | number | Date]));
          }
        }
        static now() {
          return MOCK_DATE.getTime();
        }
      } as any;
    });
    afterEach(() => {
      global.Date = ORIGINAL_DATE;
    });

    it('should set cookie expiry from the refresh token exp claim', () => {
      (jwtService.decode as jest.Mock).mockReturnValueOnce({
        id: TEST_USER_ID,
        exp: REFRESH_TOKEN_EXP,
      });

      service.addRefreshTokenToResponse(mockResponse, 'REFRESH_TOKEN');

      expect(jwtService.decode).toHaveBeenCalledWith('REFRESH_TOKEN');
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        tokenConfig.refreshTokenName,
        'REFRESH_TOKEN',
        expect.objectContaining({
          expires: new Date(REFRESH_TOKEN_EXP * 1000),
        })
      );
    });

    it('should fall back to one day when the decoded token has no exp', () => {
      (jwtService.decode as jest.Mock).mockReturnValueOnce(null);

      service.addRefreshTokenToResponse(mockResponse, 'REFRESH_TOKEN');

      expect(mockResponse.cookie).toHaveBeenCalledWith(
        tokenConfig.refreshTokenName,
        'REFRESH_TOKEN',
        expect.objectContaining({
          expires: new Date(MOCK_DATE.getTime() + 24 * 60 * 60 * 1000),
        })
      );
    });
  });

  describe('removeRefreshTokenFromResponse()', () => {
    it('should clear the refresh token cookie', () => {
      service.removeRefreshTokenFromResponse(mockResponse);
      expect(mockResponse.cookie).toHaveBeenCalledWith(
        tokenConfig.refreshTokenName,
        '',
        expect.objectContaining({ expires: new Date(0) })
      );
    });
  });
});
