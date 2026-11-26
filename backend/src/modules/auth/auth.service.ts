// -- Node Core --
import { randomUUID } from 'crypto';

// -- NestJS Core --
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// -- Third-party Libraries --
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';

// -- DTOs & Entities --
import { User } from '@/modules/users/entities/user.entity';
import { LoginAuthDto } from '@/modules/auth/dto/login-auth.dto';
import { RefreshTokenDto } from '@/modules/auth/dto/refresh-token.dto';

// -- Types, Constants & Enums --
import { RoleEnum } from '@/common/enums/role.enum';
import {
  AUTH_CONFIG,
  AUTH_MESSAGES,
} from '@/modules/auth/common/constants';
import {
  JwtPayload,
  JwtRefreshPayload,
  LoginResponse,
  RefreshResponse,
  UserProfile,
  ValidatedUser,
} from '@/modules/auth/types/auth.types';

@Injectable()
export class AuthService {
  private readonly dummyPasswordHash = bcrypt.hashSync(
    randomUUID(),
    AUTH_CONFIG.BCRYPT_SALT_ROUNDS,
  );

  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async validateUser(
    loginAuthDto: LoginAuthDto,
  ): Promise<ValidatedUser | null> {
    const email = loginAuthDto.email?.trim();
    const password = loginAuthDto.password;
    if (!email || !password) return null;

    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .leftJoinAndSelect('user.role', 'role')
      .where('user.email = :email', { email })
      .getOne();

    const isMatch = await bcrypt.compare(
      password,
      user?.passwordHash ?? this.dummyPasswordHash,
    );
    if (!user || !user.passwordHash || !isMatch) return null;

    const { passwordHash: _passwordHash, ...safeUser } = user;

    return {
      ...safeUser,
      role: user.role,
      isSuperAdmin: user.role?.name === RoleEnum.SuperAdmin,
    };
  }

  async login(user: ValidatedUser): Promise<LoginResponse> {
    return {
      info: user,
      accessToken: this.signAccessToken(user),
      refreshToken: this.signRefreshToken(user.id),
    };
  }

  async refreshToken(
    refreshTokenDto: RefreshTokenDto,
  ): Promise<RefreshResponse> {
    const payload = this.verifyRefreshToken(refreshTokenDto.refreshToken);

    if (!payload) {
      throw new UnauthorizedException(
        AUTH_MESSAGES.INVALID_OR_EXPIRED_REFRESH_TOKEN,
      );
    }

    const user = await this.usersRepository.findOne({
      where: { id: payload.userId },
      relations: { role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException(
        AUTH_MESSAGES.ACCOUNT_LOCKED_OR_NOT_FOUND,
      );
    }

    return {
      accessToken: this.signAccessToken({
        id: user.id,
        email: user.email,
        role: user.role,
      }),
      refreshToken: this.signRefreshToken(user.id),
    };
  }

  async logout(): Promise<{ message: string }> {
    return { message: AUTH_MESSAGES.LOGOUT_SUCCESS };
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      relations: {
        role: true,
      },
    });

    if (!user) return null;

    return {
      ...user,
      isSuperAdmin: user.role?.name === RoleEnum.SuperAdmin,
    };
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private signAccessToken(
    user: Pick<ValidatedUser, 'id' | 'email' | 'role'>,
  ): string {
    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      roleName: user.role?.name,
      type: 'access',
    };
    return this.jwtService.sign(payload, {
      jwtid: randomUUID(),
    });
  }

  private signRefreshToken(userId: string): string {
    const payload: JwtRefreshPayload = {
      userId,
      type: 'refresh',
    };
    return this.jwtService.sign(payload, {
      secret: this.refreshSecret,
      expiresIn: this.configService.get<string>('jwt.refresh_expires_in', '7d'),
      jwtid: randomUUID(),
    });
  }

  private verifyRefreshToken(token: string): JwtRefreshPayload | null {
    try {
      const payload = this.jwtService.verify<JwtRefreshPayload>(token, {
        secret: this.refreshSecret,
      });
      if (!payload?.userId || payload.type !== 'refresh') {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

  private get refreshSecret(): string {
    return this.configService.getOrThrow<string>('jwt.refresh_secret');
  }
}
