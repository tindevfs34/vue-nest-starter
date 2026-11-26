export const AUTH_CONFIG = {
  BCRYPT_SALT_ROUNDS: 10,
  /** Giới hạn số request theo IP (ThrottlerGuard) */
  LOGIN_THROTTLE: { LIMIT: 5, TTL_MS: 60_000 },
  REFRESH_THROTTLE: { LIMIT: 20, TTL_MS: 60_000 },
} as const;

export const AUTH_MESSAGES = {
  INVALID_OR_EXPIRED_REFRESH_TOKEN:
    'Refresh token không hợp lệ hoặc đã hết hạn',
  ACCOUNT_LOCKED_OR_NOT_FOUND: 'Tài khoản không tồn tại hoặc đã bị khóa',
  LOGOUT_SUCCESS: 'Đăng xuất thành công',
  TOO_MANY_REQUESTS: 'Bạn thao tác quá nhiều lần, vui lòng thử lại sau',
} as const;
