import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { PasswordService } from './password.service';
import { PinService } from './pin.service';
import { SessionService } from './session.service';
import { DeviceService } from './device.service';
import { BiometricService } from './biometric.service';
import { JwtTokenService } from './jwt.service';
import { OtpModule } from '../otp/otp.module';
import { WalletModule } from '../wallet/wallet.module';
import { ExpenseModule } from '../expenses/expense.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [OtpModule, WalletModule, ExpenseModule, PrismaModule],
  providers: [
    AuthService,
    PasswordService,
    PinService,
    SessionService,
    DeviceService,
    BiometricService,
    JwtTokenService,
  ],
  controllers: [AuthController],
  exports: [PinService, DeviceService, SessionService, PasswordService, BiometricService],
})
export class AuthModule {}
