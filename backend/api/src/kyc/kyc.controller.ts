import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { KycService, Level2Input } from './kyc.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('kyc')
export class KycController {
  private readonly logger = new Logger(KycController.name);

  constructor(private kycService: KycService) {}

  /** POST /v1/kyc/nin — Level 1 */
  @Post('nin')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async verifyNin(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { nin: string },
  ) {
    const { fullName } = await this.kycService.verifyNin(user.sub, body.nin);
    return { message: 'NIN verified successfully.', fullName, kycLevel: 1 };
  }

  /** GET /v1/kyc/status */
  @Get('status')
  @UseGuards(JwtAuthGuard)
  async getStatus(@CurrentUser() user: AccessTokenPayload) {
    return this.kycService.getStatus(user.sub);
  }

  /** POST /v1/kyc/level-2 — address, NOK, employment */
  @Post('level-2')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async submitLevel2(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: Level2Input,
  ) {
    const { kycLevel } = await this.kycService.submitLevel2(user.sub, body);
    return { message: 'Level 2 KYC submitted successfully.', kycLevel };
  }

  /** POST /v1/kyc/bvn — Level 3 step 1 */
  @Post('bvn')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async verifyBvn(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { bvn: string },
  ) {
    const { verified } = await this.kycService.verifyBvn(user.sub, body.bvn);
    return { message: 'BVN verified successfully.', verified };
  }

  /** POST /v1/kyc/liveness/initiate — Level 3 step 2 */
  @Post('liveness/initiate')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async initiateLiveness(@CurrentUser() user: AccessTokenPayload) {
    return this.kycService.initiateLiveness(user.sub);
  }

  /** POST /v1/kyc/liveness/callback — Smile Identity webhook (no JWT) */
  @Post('liveness/callback')
  @HttpCode(HttpStatus.OK)
  async livenessCallback(
    @Body() body: { partner_params?: { job_id?: string }; success?: boolean; Actions?: { Verify_ID_Number?: string } },
  ) {
    const reference = body.partner_params?.job_id;
    const success = body.success === true ||
      body.Actions?.Verify_ID_Number === 'Approved';

    if (!reference) {
      this.logger.warn('Liveness callback missing partner_params.job_id');
      return { received: true };
    }

    await this.kycService.completeLiveness(reference, success);
    return { received: true };
  }

  /** POST /v1/kyc/pep — Level 3 step 3 */
  @Post('pep')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async runPepCheck(@CurrentUser() user: AccessTokenPayload) {
    return this.kycService.runPepCheck(user.sub);
  }
}
