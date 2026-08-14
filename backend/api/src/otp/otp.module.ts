import { Module } from '@nestjs/common';
import { OtpService } from './otp.service';
import { ProvidersModule } from '../providers/providers.module';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [ProvidersModule, RedisModule],
  providers: [OtpService],
  exports: [OtpService],
})
export class OtpModule {}
