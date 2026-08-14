import { Module } from '@nestjs/common';
import { DevController } from './dev.controller';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [RedisModule],
  controllers: [DevController],
})
export class DevModule {}
