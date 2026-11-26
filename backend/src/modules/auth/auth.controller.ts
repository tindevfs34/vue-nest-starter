// -- NestJS Core --
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

// -- Third-party Libraries --
import { AuthGuard as PassportAuthGuard } from '@nestjs/passport';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

// -- Internal Services --
import { AuthService } from '@/modules/auth/auth.service';

// -- DTOs --
import { LoginAuthDto } from '@/modules/auth/dto/login-auth.dto';
import { RefreshTokenDto } from '@/modules/auth/dto/refresh-token.dto';

// -- Types & Constants --
import {
  AUTH_CONFIG,
  AUTH_MESSAGES,
} from '@/modules/auth/common/constants';
import {
  AuthenticatedRequest,
  LoginResponse,
  RefreshResponse,
} from '@/modules/auth/types/auth.types';

// -- Guards --
import { AuthGuard } from '@/common/guards/auth.guard';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('admin/login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard, PassportAuthGuard('local-admin'))
  @Throttle({
    default: {
      limit: AUTH_CONFIG.LOGIN_THROTTLE.LIMIT,
      ttl: AUTH_CONFIG.LOGIN_THROTTLE.TTL_MS,
    },
  })
  @ApiOperation({
    summary: 'Login admin',
    description:
      'Đăng nhập tài khoản admin CMS, trả về access token và refresh token.',
  })
  @ApiBody({ type: LoginAuthDto })
  @ApiResponse({ status: 200, description: 'Login successful.' })
  @ApiResponse({ status: 401, description: 'Sai thông tin đăng nhập.' })
  @ApiResponse({ status: 429, description: AUTH_MESSAGES.TOO_MANY_REQUESTS })
  loginAdmin(@Request() req: AuthenticatedRequest): Promise<LoginResponse> {
    return this.authService.login(req.user);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({
    default: {
      limit: AUTH_CONFIG.REFRESH_THROTTLE.LIMIT,
      ttl: AUTH_CONFIG.REFRESH_THROTTLE.TTL_MS,
    },
  })
  @ApiOperation({ summary: 'Cấp mới Access Token bằng Refresh Token' })
  @ApiBody({ type: RefreshTokenDto })
  @ApiResponse({ status: 200, description: 'Refresh token thành công' })
  @ApiResponse({
    status: 401,
    description: AUTH_MESSAGES.INVALID_OR_EXPIRED_REFRESH_TOKEN,
  })
  @ApiResponse({ status: 429, description: AUTH_MESSAGES.TOO_MANY_REQUESTS })
  refreshToken(
    @Body() refreshTokenDto: RefreshTokenDto,
  ): Promise<RefreshResponse> {
    return this.authService.refreshToken(refreshTokenDto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Đăng xuất khỏi hệ thống CMS' })
  @ApiResponse({ status: 200, description: AUTH_MESSAGES.LOGOUT_SUCCESS })
  logout(): Promise<{ message: string }> {
    return this.authService.logout();
  }
}
