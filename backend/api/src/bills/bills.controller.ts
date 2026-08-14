import {
  Controller,
  Post,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { BillsService, BillPayInput } from './bills.service';
import type { CustomerValidationResult, BillPaymentResult, BillCategory } from '../providers/bills/bills.adapter';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

interface AuthRequest {
  user: { sub: string };
}

class ValidateCustomerDto {
  category!: BillCategory;
  billerCode!: string;
  customerId!: string;
}

class PayBillDto {
  category!: BillCategory;
  billerCode!: string;
  customerId!: string;
  customerName!: string;
  /** Amount in kobo as string */
  amountKobo!: string;
  planCode?: string;
  description!: string;
  pin!: string;
  idempotencyKey!: string;
}

@Controller('bills')
@UseGuards(JwtAuthGuard)
export class BillsController {
  constructor(private readonly billsService: BillsService) {}

  /** §2.10 — customer name confirmation before PIN */
  @Post('validate-customer')
  @HttpCode(HttpStatus.OK)
  validateCustomer(
    @Body() dto: ValidateCustomerDto,
  ): Promise<CustomerValidationResult> {
    return this.billsService.validateCustomer(dto.category, dto.billerCode, dto.customerId);
  }

  @Post('pay')
  @HttpCode(HttpStatus.OK)
  payBill(
    @Request() req: AuthRequest,
    @Body() dto: PayBillDto,
  ): Promise<BillPaymentResult> {
    const input: BillPayInput = {
      userId: req.user.sub,
      category: dto.category,
      billerCode: dto.billerCode,
      customerId: dto.customerId,
      customerName: dto.customerName,
      amountKobo: BigInt(dto.amountKobo),
      planCode: dto.planCode,
      description: dto.description,
      pin: dto.pin,
      idempotencyKey: dto.idempotencyKey,
    };
    return this.billsService.payBill(input);
  }
}
