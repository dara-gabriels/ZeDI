import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { SavingsService } from './savings.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('savings')
@UseGuards(JwtAuthGuard)
export class SavingsController {
  constructor(private savingsService: SavingsService) {}

  /** POST /v1/savings */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      name: string;
      targetKobo: string;
      contributionAmountKobo: string;
      contributionFreqDays: number;
      linkedExpenseId?: string;
      payoutToWallet?: boolean;
      maturityDate: string;
      autoRenew?: boolean;
    },
  ) {
    if (!body.name || !body.targetKobo || !body.contributionAmountKobo || !body.maturityDate) {
      throw new BadRequestException('name, targetKobo, contributionAmountKobo, and maturityDate are required.');
    }
    return this.savingsService.create(user.sub, {
      name: body.name,
      targetKobo: BigInt(body.targetKobo),
      contributionAmountKobo: BigInt(body.contributionAmountKobo),
      contributionFreqDays: body.contributionFreqDays ?? 30,
      linkedExpenseId: body.linkedExpenseId,
      payoutToWallet: body.payoutToWallet,
      maturityDate: new Date(body.maturityDate),
      autoRenew: body.autoRenew ?? false,
    });
  }

  /** GET /v1/savings */
  @Get()
  async list(@CurrentUser() user: AccessTokenPayload) {
    return this.savingsService.list(user.sub);
  }

  /** GET /v1/savings/:id */
  @Get(':id')
  async getOne(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.savingsService.get(user.sub, id);
  }

  /** PATCH /v1/savings/:id */
  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      status?: 'ACTIVE' | 'PAUSED';
      autoRenew?: boolean;
      linkedExpenseId?: string | null;
      payoutToWallet?: boolean;
    },
  ) {
    return this.savingsService.update(user.sub, id, body);
  }

  /** DELETE /v1/savings/:id — requires PIN, refunds balance to wallet */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body() body: { pin: string },
  ) {
    if (!body.pin) throw new BadRequestException('PIN is required to cancel a plan.');
    return this.savingsService.cancel(user.sub, id, body.pin);
  }

  /** POST /v1/savings/:id/contribute */
  @Post(':id/contribute')
  @HttpCode(HttpStatus.OK)
  async contribute(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body() body: { amountKobo: string; pin: string; idempotencyKey: string },
  ) {
    if (!body.amountKobo || !body.pin || !body.idempotencyKey) {
      throw new BadRequestException('amountKobo, pin, and idempotencyKey are required.');
    }
    return this.savingsService.contribute(
      user.sub,
      id,
      BigInt(body.amountKobo),
      body.pin,
      body.idempotencyKey,
    );
  }
}
