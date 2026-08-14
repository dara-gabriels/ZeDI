import { Global, Module } from '@nestjs/common';
import { JwtTokenService } from '../auth/jwt.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Global()
@Module({
  providers: [JwtTokenService, JwtAuthGuard],
  exports: [JwtTokenService, JwtAuthGuard],
})
export class JwtGlobalModule {}
