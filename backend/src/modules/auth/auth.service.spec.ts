// -- NestJS Core & Testing --
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

// -- Third-party Libraries --
import * as bcrypt from 'bcryptjs';

jest.mock('bcryptjs', () => {
  const actual = jest.requireActual<typeof import('bcryptjs')>('bcryptjs');
  return {
    ...actual,
    compare: jest.fn(actual.compare),
  };
});

// -- Entities & Services --
import { RoleEnum } from '@/common/enums/role.enum';
import { AuthService } from '@/modules/auth/auth.service';
import { AUTH_MESSAGES } from '@/modules/auth/common/constants';
import { User } from '@/modules/users/entities/user.entity';

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  let usersRepositoryMock: {
    createQueryBuilder: jest.Mock;
    findOne: jest.Mock;
  };
  let queryBuilderMock: {
    addSelect: jest.Mock;
    leftJoinAndSelect: jest.Mock;
    where: jest.Mock;
    getOne: jest.Mock;
  };

  const ACCESS_SECRET = 'test_access_secret';
  const REFRESH_SECRET = 'test_refresh_secret';

  beforeEach(async () => {
    queryBuilderMock = {
      addSelect: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn(),
    };

    usersRepositoryMock = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilderMock),
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useValue: usersRepositoryMock,
        },
        {
          provide: JwtService,
          useValue: new JwtService({
            secret: ACCESS_SECRET,
            signOptions: { expiresIn: '15m' },
          }),
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: unknown) => {
              if (key === 'jwt.refresh_expires_in') return '7d';
              return defaultValue;
            }),
            getOrThrow: jest.fn((key: string) => {
              if (key === 'jwt.refresh_secret') return REFRESH_SECRET;
              throw new Error(`Missing config: ${key}`);
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jwtService = module.get<JwtService>(JwtService);
  });

  describe('validateUser', () => {
    it('returns sanitized user without passwordHash when credentials match', async () => {
      const passwordHash = await bcrypt.hash('Secret@123', 4);
      queryBuilderMock.getOne.mockResolvedValue({
        id: 'user-1',
        email: 'admin@example.com',
        passwordHash,
        role: { name: RoleEnum.SuperAdmin },
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const result = await service.validateUser({
        email: '  admin@example.com  ',
        password: 'Secret@123',
      });

      expect(result).not.toBeNull();
      expect(result?.id).toBe('user-1');
      expect(result?.isSuperAdmin).toBe(true);
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('still runs bcrypt.compare when email does not exist (timing-safe)', async () => {
      queryBuilderMock.getOne.mockResolvedValue(null);
      (bcrypt.compare as jest.Mock).mockClear();

      const result = await service.validateUser({
        email: 'nonexistent@example.com',
        password: 'Secret@123',
      });

      expect(result).toBeNull();
      expect(bcrypt.compare).toHaveBeenCalledTimes(1);
    });

    it('does not swallow unexpected database errors', async () => {
      queryBuilderMock.getOne.mockRejectedValue(new Error('DB connection lost'));

      await expect(
        service.validateUser({
          email: 'admin@example.com',
          password: 'Secret@123',
        }),
      ).rejects.toThrow('DB connection lost');
    });
  });

  describe('login & refreshToken (stateless)', () => {
    const mockValidatedUser: any = {
      id: 'user-1',
      email: 'admin@example.com',
      role: { name: RoleEnum.Admin },
      isActive: true,
      isSuperAdmin: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('signs access token with access secret and refresh token with refresh secret', async () => {
      const res = await service.login(mockValidatedUser);

      const accessPayload = jwtService.verify(res.accessToken, {
        secret: ACCESS_SECRET,
      });
      const refreshPayload = jwtService.verify(res.refreshToken, {
        secret: REFRESH_SECRET,
      });

      expect(accessPayload).toMatchObject({
        userId: 'user-1',
        email: 'admin@example.com',
        roleName: RoleEnum.Admin,
        type: 'access',
      });
      expect(refreshPayload).toMatchObject({
        userId: 'user-1',
        type: 'refresh',
      });
      expect(() =>
        jwtService.verify(res.refreshToken, { secret: ACCESS_SECRET }),
      ).toThrow();
    });

    it('issues new access & refresh tokens when refreshToken is valid and user is active', async () => {
      const loginRes = await service.login(mockValidatedUser);
      usersRepositoryMock.findOne.mockResolvedValue({
        id: 'user-1',
        email: 'admin@example.com',
        role: { name: RoleEnum.Admin },
        isActive: true,
      });

      const refreshed = await service.refreshToken({
        refreshToken: loginRes.refreshToken,
      });

      expect(refreshed.accessToken).toBeDefined();
      expect(refreshed.refreshToken).toBeDefined();
      expect(refreshed.refreshToken).not.toBe(loginRes.refreshToken);
    });

    it('rejects access token passed into refreshToken even if signed with refresh secret', async () => {
      const forgedAccessTypeToken = jwtService.sign(
        { userId: 'user-1', type: 'access' },
        { secret: REFRESH_SECRET },
      );

      await expect(
        service.refreshToken({ refreshToken: forgedAccessTypeToken }),
      ).rejects.toThrow(
        new UnauthorizedException(
          AUTH_MESSAGES.INVALID_OR_EXPIRED_REFRESH_TOKEN,
        ),
      );
    });

    it('rejects refresh when account is locked or missing', async () => {
      const loginRes = await service.login(mockValidatedUser);
      usersRepositoryMock.findOne.mockResolvedValue({
        id: 'user-1',
        email: 'admin@example.com',
        isActive: false,
      });

      await expect(
        service.refreshToken({ refreshToken: loginRes.refreshToken }),
      ).rejects.toThrow(
        new UnauthorizedException(AUTH_MESSAGES.ACCOUNT_LOCKED_OR_NOT_FOUND),
      );
    });
  });

  describe('logout', () => {
    it('returns logout success message', async () => {
      await expect(service.logout()).resolves.toEqual({
        message: AUTH_MESSAGES.LOGOUT_SUCCESS,
      });
    });
  });
});
