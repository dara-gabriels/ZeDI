import {
  Controller,
  Get,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  /** GET /v1/analytics/breakdown?period=30 — spending by category */
  @Get('breakdown')
  async getBreakdown(
    @CurrentUser() user: AccessTokenPayload,
    @Query('period') period: string,
  ) {
    const periodDays = period ? parseInt(period, 10) : 30;
    if (isNaN(periodDays) || periodDays < 1 || periodDays > 365) {
      throw new BadRequestException('period must be between 1 and 365 days');
    }
    return this.analyticsService.getSpendingBreakdown(user.sub, periodDays);
  }

  /** GET /v1/analytics/weekly — last 8 weeks spending */
  @Get('weekly')
  async getWeekly(
    @CurrentUser() user: AccessTokenPayload,
    @Query('weeks') weeks: string,
  ) {
    const numWeeks = weeks ? parseInt(weeks, 10) : 8;
    if (isNaN(numWeeks) || numWeeks < 1 || numWeeks > 52) {
      throw new BadRequestException('weeks must be between 1 and 52');
    }
    return this.analyticsService.getWeeklyBars(user.sub, numWeeks);
  }

  /** GET /v1/analytics/summary — period summary with top category */
  @Get('summary')
  async getSummary(
    @CurrentUser() user: AccessTokenPayload,
    @Query('period') period: string,
  ) {
    const periodDays = period ? parseInt(period, 10) : 30;
    if (isNaN(periodDays) || periodDays < 1 || periodDays > 365) {
      throw new BadRequestException('period must be between 1 and 365 days');
    }
    return this.analyticsService.getPeriodSummary(user.sub, periodDays);
  }
}
