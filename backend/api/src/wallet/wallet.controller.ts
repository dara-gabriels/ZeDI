import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';
import { WalletService } from './wallet.service';
import { AllocationService } from './allocation.service';
import { WalletService as WS } from './wallet.service';

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
    private readonly allocationService: AllocationService,
  ) {}

  /** GET /v1/wallet — wallet balance + virtual account number */
  @Get()
  async getWallet(@CurrentUser() user: AccessTokenPayload) {
    const wallet = await this.walletService.getWallet(user.sub);
    return {
      unallocatedKobo: wallet.unallocatedKobo.toString(),
      virtualAccount: wallet.virtualAccount,
    };
  }

  /**
   * POST /v1/wallet/allocate
   * Body: { expenseId, amountKobo: string, idempotencyKey? }
   */
  @Post('allocate')
  @HttpCode(HttpStatus.NO_CONTENT)
  async allocate(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      expenseId: string;
      amountKobo: string; // bigint serialised as string from client
      idempotencyKey?: string;
    },
  ) {
    const key =
      body.idempotencyKey ??
      WS.buildIdempotencyKey(user.sub, 'allocate', body.expenseId, body.amountKobo, Date.now().toString());

    await this.allocationService.allocate(
      user.sub,
      body.expenseId,
      BigInt(body.amountKobo),
      key,
    );
  }

  /**
   * POST /v1/wallet/deallocate
   * Body: { expenseId, amountKobo: string, idempotencyKey? }
   */
  @Post('deallocate')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deallocate(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      expenseId: string;
      amountKobo: string;
      idempotencyKey?: string;
    },
  ) {
    const key =
      body.idempotencyKey ??
      WS.buildIdempotencyKey(user.sub, 'deallocate', body.expenseId, body.amountKobo, Date.now().toString());

    await this.allocationService.deallocate(
      user.sub,
      body.expenseId,
      BigInt(body.amountKobo),
      key,
    );
  }
}
