import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';
import { ExpenseService } from './expense.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('expenses')
@UseGuards(JwtAuthGuard)
export class ExpenseController {
  constructor(
    private readonly expenseService: ExpenseService,
    private readonly prisma: PrismaService,
  ) {}

  /** GET /v1/expenses */
  @Get()
  async list(@CurrentUser() user: AccessTokenPayload) {
    return this.expenseService.list(user.sub);
  }

  /** GET /v1/expenses/:id */
  @Get(':id')
  async getOne(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ) {
    return this.expenseService.getById(user.sub, id);
  }

  /**
   * POST /v1/expenses
   * Body: { name, icon, allocPeriodDays?, dailyLimitKobo?, totalLimitKobo? }
   */
  @Post()
  async create(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      name: string;
      icon: string;
      allocPeriodDays?: number;
      dailyLimitKobo?: string;
      totalLimitKobo?: string;
    },
  ) {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId: user.sub } });
    if (!wallet) {
      return { error: 'Wallet not yet provisioned.' };
    }

    return this.expenseService.create(user.sub, wallet.id, {
      name: body.name,
      icon: body.icon,
      allocPeriodDays: body.allocPeriodDays,
      dailyLimitKobo: body.dailyLimitKobo ? BigInt(body.dailyLimitKobo) : undefined,
      totalLimitKobo: body.totalLimitKobo ? BigInt(body.totalLimitKobo) : undefined,
    });
  }

  /**
   * PATCH /v1/expenses/:id
   * Body: { name?, icon?, status?, allocPeriodDays?, dailyLimitKobo?, totalLimitKobo? }
   */
  @Patch(':id')
  async update(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      icon?: string;
      status?: 'ACTIVE' | 'PAUSED';
      allocPeriodDays?: number;
      dailyLimitKobo?: string | null;
      totalLimitKobo?: string | null;
    },
  ) {
    return this.expenseService.update(user.sub, id, {
      name: body.name,
      icon: body.icon,
      status: body.status,
      allocPeriodDays: body.allocPeriodDays,
      dailyLimitKobo: body.dailyLimitKobo != null ? BigInt(body.dailyLimitKobo) : body.dailyLimitKobo,
      totalLimitKobo: body.totalLimitKobo != null ? BigInt(body.totalLimitKobo) : body.totalLimitKobo,
    });
  }

  /** DELETE /v1/expenses/:id */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ) {
    await this.expenseService.delete(user.sub, id);
  }
}
