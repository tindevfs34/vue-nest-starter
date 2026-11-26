// -- NestJS Core & Testing --
import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

// -- Third-party Libraries --
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard } from '@nestjs/throttler';

// -- Internal Services --
import { AuthController } from '@/modules/auth/auth.controller';
import { AuthService } from '@/modules/auth/auth.service';

// -- Types, Constants & Enums --
import { RoleEnum } from '@/common/enums/role.enum';
import { AUTH_MESSAGES } from '@/modules/auth/common/constants';
import {
  AuthenticatedRequest,
  LoginResponse,
} from '@/modules/auth/types/auth.types';

// -- Guards --
import { AuthGuard } from '@/common/guards/auth.guard';

describe('AuthController', () => {
  let controller: AuthController;
  let authServiceMock: jest.Mocked<
    Pick<AuthService, 'login' | 'refreshToken' | 'logout' | 'getProfile'>
  >;

  beforeEach(async () => {
    authServiceMock = {
      login: jest.fn(),
      refreshToken: jest.fn(),
      logout: jest.fn(),
      getProfile: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verifyAsync: jest.fn(),
          },
        },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('T-AUTH-C01: API POST /auth/admin/login — Response 200 + Token', () => {
    it('should return 200 OK with access & refresh tokens when login requested', async () => {
      const mockRequest = {
        user: {
          id: 'user-123',
          email: 'admin@example.com',
          role: { name: RoleEnum.Admin },
          isActive: true,
          isSuperAdmin: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      } as unknown as AuthenticatedRequest;

      const mockResponse: LoginResponse = {
        info: mockRequest.user,
        accessToken: 'jwt.access.token.123',
        refreshToken: 'jwt.refresh.token.123',
      };

      authServiceMock.login.mockResolvedValue(mockResponse);

      const result = await controller.loginAdmin(mockRequest);

      expect(result).toEqual(mockResponse);
      expect(authServiceMock.login).toHaveBeenCalledWith(mockRequest.user);
    });
  });

  describe('T-AUTH-C02: API POST /auth/admin/login — Validation Fail (400 Bad Request)', () => {
    it('should propagate BadRequestException when service throws', async () => {
      authServiceMock.login.mockRejectedValue(
        new BadRequestException('Validation failed'),
      );

      const mockInvalidReq = { user: null } as unknown as AuthenticatedRequest;

      await expect(controller.loginAdmin(mockInvalidReq)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('T-AUTH-C03: API POST /auth/refresh — Cấp lại Access Token', () => {
    it('should return new access & refresh tokens on valid refresh token body', async () => {
      authServiceMock.refreshToken.mockResolvedValue({
        accessToken: 'new.access.token',
        refreshToken: 'new.refresh.token',
      });

      const result = await controller.refreshToken({
        refreshToken: 'valid.refresh.token',
      });

      expect(result).toEqual({
        accessToken: 'new.access.token',
        refreshToken: 'new.refresh.token',
      });
      expect(authServiceMock.refreshToken).toHaveBeenCalledWith({
        refreshToken: 'valid.refresh.token',
      });
    });
  });

  describe('T-AUTH-C04: API POST /auth/logout — Đăng xuất thành công', () => {
    it('should return logout success message', async () => {
      authServiceMock.logout.mockResolvedValue({
        message: AUTH_MESSAGES.LOGOUT_SUCCESS,
      });

      const result = await controller.logout();

      expect(result).toEqual({ message: AUTH_MESSAGES.LOGOUT_SUCCESS });
      expect(authServiceMock.logout).toHaveBeenCalledTimes(1);
    });
  });
});
