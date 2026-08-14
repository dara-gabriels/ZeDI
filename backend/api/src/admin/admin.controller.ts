import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminGuard } from './admin.guard';
import { AccessTokenPayload } from '../auth/jwt.service';
import type { UserStatus, TicketStatus } from '@prisma/client';

type AuthRequest = Request & { user: AccessTokenPayload };

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ─── Dashboard ────────────────────────────────────────────────────────────────

  @Get('stats')
  getStats() {
    return this.adminService.getStats();
  }

  // ─── Users ────────────────────────────────────────────────────────────────────

  @Get('users')
  listUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('query') query?: string,
    @Query('status') status?: UserStatus,
    @Query('kycLevel') kycLevel?: string,
  ) {
    return this.adminService.listUsers({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      query,
      status,
      kycLevel: kycLevel !== undefined ? Number(kycLevel) : undefined,
    });
  }

  @Get('users/:id')
  getUserDetail(@Param('id') userId: string) {
    return this.adminService.getUserDetail(userId);
  }

  @Post('users/:id/suspend')
  @HttpCode(HttpStatus.NO_CONTENT)
  suspendUser(
    @Req() req: AuthRequest,
    @Param('id') userId: string,
    @Body() body: { reason: string },
  ) {
    return this.adminService.suspendUser(req.user.sub, userId, body.reason);
  }

  @Post('users/:id/unsuspend')
  @HttpCode(HttpStatus.NO_CONTENT)
  unsuspendUser(@Req() req: AuthRequest, @Param('id') userId: string) {
    return this.adminService.unsuspendUser(req.user.sub, userId);
  }

  @Get('users/:id/impersonate')
  impersonateUser(@Req() req: AuthRequest, @Param('id') userId: string) {
    return this.adminService.getImpersonationView(req.user.sub, userId);
  }

  // ─── KYC queue ────────────────────────────────────────────────────────────────

  @Get('kyc/queue')
  getKycQueue() {
    return this.adminService.getKycQueue();
  }

  @Post('kyc/:reference/approve')
  @HttpCode(HttpStatus.NO_CONTENT)
  approveKyc(@Req() req: AuthRequest, @Param('reference') reference: string) {
    return this.adminService.approveKyc(req.user.sub, reference);
  }

  @Post('kyc/:reference/reject')
  @HttpCode(HttpStatus.NO_CONTENT)
  rejectKyc(
    @Req() req: AuthRequest,
    @Param('reference') reference: string,
    @Body() body: { reason: string },
  ) {
    return this.adminService.rejectKyc(req.user.sub, reference, body.reason);
  }

  @Patch('users/:id/kyc-level')
  @HttpCode(HttpStatus.NO_CONTENT)
  overrideKycLevel(
    @Req() req: AuthRequest,
    @Param('id') userId: string,
    @Body() body: { level: number; reason: string },
  ) {
    return this.adminService.overrideKycLevel(req.user.sub, userId, body.level, body.reason);
  }

  // ─── Support tickets ──────────────────────────────────────────────────────────

  @Get('tickets')
  listTickets(
    @Query('status') status?: TicketStatus,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.listTickets({
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('tickets/:id/assign')
  @HttpCode(HttpStatus.NO_CONTENT)
  assignTicket(@Req() req: AuthRequest, @Param('id') ticketId: string) {
    return this.adminService.assignTicket(req.user.sub, ticketId);
  }

  @Post('tickets/:id/reply')
  replyToTicket(
    @Req() req: AuthRequest,
    @Param('id') ticketId: string,
    @Body() body: { message: string },
  ) {
    return this.adminService.replyToTicket(req.user.sub, ticketId, body.message);
  }

  @Post('tickets/:id/resolve')
  @HttpCode(HttpStatus.NO_CONTENT)
  resolveTicket(@Req() req: AuthRequest, @Param('id') ticketId: string) {
    return this.adminService.resolveTicket(req.user.sub, ticketId);
  }
}
