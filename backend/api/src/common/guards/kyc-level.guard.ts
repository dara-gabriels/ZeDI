import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MIN_KYC_LEVEL_KEY } from '../decorators/min-kyc-level.decorator';
import type { AccessTokenPayload } from '../../auth/jwt.service';

/**
 * Guards an endpoint by minimum KYC level.
 * Returns 403 KYC_LEVEL_REQUIRED with the required level and upgrade deep-link.
 * Must be applied AFTER JwtAuthGuard (user must already be on request).
 */
@Injectable()
export class KycLevelGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<number>(MIN_KYC_LEVEL_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (required === undefined) return true;

    const request = context.switchToHttp().getRequest<{ user: AccessTokenPayload }>();
    const user = request.user;

    if (user.kycLevel < required) {
      throw new ForbiddenException({
        code: 'KYC_LEVEL_REQUIRED',
        requiredLevel: required,
        currentLevel: user.kycLevel,
        upgradeUrl: `/upgrade/${required}`,
        message: `This action requires KYC Level ${required}. Your current level is ${user.kycLevel}.`,
      });
    }

    return true;
  }
}
