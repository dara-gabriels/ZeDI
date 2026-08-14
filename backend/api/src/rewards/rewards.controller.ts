import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { RewardsService } from './rewards.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('rewards')
@UseGuards(JwtAuthGuard)
export class RewardsController {
  constructor(private rewardsService: RewardsService) {}

  /** GET /v1/rewards — stats: code, usage, earned, unredeemed, events */
  @Get()
  async getStats(@CurrentUser() user: AccessTokenPayload) {
    return this.rewardsService.getStats(user.sub);
  }

  /** POST /v1/rewards/redeem — redeem all pending cashback to wallet */
  @Post('redeem')
  @HttpCode(HttpStatus.OK)
  async redeem(@CurrentUser() user: AccessTokenPayload) {
    return this.rewardsService.redeem(user.sub);
  }

  /** POST /v1/rewards/apply-code — apply referral code */
  @Post('apply-code')
  @HttpCode(HttpStatus.OK)
  async applyCode(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { code: string },
  ) {
    if (!body.code?.trim()) throw new BadRequestException('code is required.');
    await this.rewardsService.applyReferralCode(user.sub, body.code.trim());
    return { message: 'Referral code applied successfully.' };
  }

  /** GET /v1/rewards/code — get or create referral code */
  @Get('code')
  async getOrCreateCode(@CurrentUser() user: AccessTokenPayload) {
    return this.rewardsService.getOrCreateCode(user.sub);
  }
}
