import { Module } from '@nestjs/common';
import { SpendService } from './spend.service';
import { SpendController } from './spend.controller';
import { ProvidersModule } from '../providers/providers.module';
import { AuthModule } from '../auth/auth.module';
import { RewardsModule } from '../rewards/rewards.module';

@Module({
  imports: [ProvidersModule, AuthModule, RewardsModule],
  providers: [SpendService],
  controllers: [SpendController],
  exports: [SpendService],
})
export class SpendModule {}
