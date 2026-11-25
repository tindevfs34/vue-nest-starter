// -- NestJS Core --
import { ConfigService } from '@nestjs/config';

// -- Constants & Enums --
import { NodeEnvironment } from '@/common/enums/node-environment.enum';

export class StorageUtil {
  static isProduction(configService?: ConfigService): boolean {
    const currentEnv = (
      process.env.NODE_ENV ||
      (configService ? configService.get<string>('NODE_ENV') : undefined) ||
      'development'
    ).toLowerCase();
    return currentEnv === NodeEnvironment.Production.toLowerCase();
  }
}
