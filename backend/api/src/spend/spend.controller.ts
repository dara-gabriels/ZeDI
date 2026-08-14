import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { SpendService, SpendResult } from './spend.service';
import type { NameEnquiryResult } from '../providers/name-enquiry/name-enquiry.adapter';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

interface AuthRequest {
  user: { sub: string };
}

class ResolveNameDto {
  accountNumber!: string;
  bankCode!: string;
}

class InitiateSpendDto {
  expenseId!: string;
  /** Amount in kobo as a string (BigInt-safe over JSON) */
  amountKobo!: string;
  recipientAccount!: string;
  recipientBank!: string;
  recipientName!: string;
  description!: string;
  pin!: string;
  idempotencyKey!: string;
  /** Required when expenseId is the user's Tree expense — see SpendInput. */
  treeMemberId?: string;
}

@Controller('spend')
@UseGuards(JwtAuthGuard)
export class SpendController {
  constructor(private readonly spendService: SpendService) {}

  /** §2.10 — name enquiry before transfer */
  @Post('resolve-name')
  @HttpCode(HttpStatus.OK)
  resolveName(
    @Body() dto: ResolveNameDto,
  ): Promise<NameEnquiryResult> {
    return this.spendService.resolveAccountName(dto.accountNumber, dto.bankCode);
  }

  /** Initiate an outbound spend from an expense envelope */
  @Post()
  @HttpCode(HttpStatus.OK)
  initiateSpend(
    @Request() req: AuthRequest,
    @Body() dto: InitiateSpendDto,
  ): Promise<SpendResult> {
    return this.spendService.initiateSpend({
      userId: req.user.sub,
      expenseId: dto.expenseId,
      amountKobo: BigInt(dto.amountKobo),
      recipientAccount: dto.recipientAccount,
      recipientBank: dto.recipientBank,
      recipientName: dto.recipientName,
      description: dto.description,
      pin: dto.pin,
      idempotencyKey: dto.idempotencyKey,
      treeMemberId: dto.treeMemberId,
    });
  }
}
