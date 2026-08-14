import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { HealthController } from './health/health.controller';
import { JwtGlobalModule } from './common/jwt-global.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { ProvidersModule } from './providers/providers.module';
import { OtpModule } from './otp/otp.module';
import { AuthModule } from './auth/auth.module';
import { KycModule } from './kyc/kyc.module';
import { UserModule } from './user/user.module';
import { WalletModule } from './wallet/wallet.module';
import { ExpenseModule } from './expenses/expense.module';
import { SpendModule } from './spend/spend.module';
import { ActivityModule } from './activity/activity.module';
import { BillsModule } from './bills/bills.module';
import { SavingsModule } from './savings/savings.module';
import { TreeModule } from './tree/tree.module';
import { AgentModule } from './agent/agent.module';
import { RewardsModule } from './rewards/rewards.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ConnectionModule } from './connections/connection.module';
import { SupportModule } from './support/support.module';
import { SettingsModule } from './settings/settings.module';
import { AdminModule } from './admin/admin.module';
import { DevModule } from './dev/dev.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1000, limit: 10 },      // 10 req/s per IP
      { name: 'medium', ttl: 60_000, limit: 200 },   // 200 req/min per IP
      { name: 'long', ttl: 3_600_000, limit: 2000 }, // 2000 req/hr per IP
    ]),
    TerminusModule,
    JwtGlobalModule,
    PrismaModule,
    RedisModule,
    ProvidersModule,
    OtpModule,
    AuthModule,
    KycModule,
    UserModule,
    WalletModule,
    ExpenseModule,
    SpendModule,
    ActivityModule,
    BillsModule,
    SavingsModule,
    TreeModule,
    AgentModule,
    RewardsModule,
    AnalyticsModule,
    NotificationsModule,
    ConnectionModule,
    SupportModule,
    SettingsModule,
    AdminModule,
    ...(process.env.NODE_ENV !== 'production' ? [DevModule] : []),
  ],
  controllers: [HealthController],
  providers: [
    // Rate-limiting applied globally to all routes
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
