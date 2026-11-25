
export const LIMIT_PER_PAGE = 10;

export const USER_STATUS = {
  ACTIVE: 1,
  INACTIVE: 0,
} as const;

export const STORAGE_CONSTANTS = {
  DEFAULT_BUCKET: 'vue-nest-starter-bucket',
  ENV_S3_BUCKET: 'S3_BUCKET_NAME',
  ENV_MINIO_BUCKET: 'MINIO_BUCKET_NAME',
} as const;

