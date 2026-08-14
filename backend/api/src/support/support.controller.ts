import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { SupportService } from './support.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';
import { TicketCategory, TicketPriority } from '@prisma/client';

@Controller('support')
@UseGuards(JwtAuthGuard)
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  /** Create a new support ticket */
  @Post('tickets')
  async createTicket(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      subject: string;
      description: string;
      category: TicketCategory;
      priority?: TicketPriority;
    },
  ) {
    const ticket = await this.supportService.createTicket({
      userId: user.sub,
      subject: body.subject,
      description: body.description,
      category: body.category,
      priority: body.priority,
    });
    return { ticket };
  }

  /** List user's tickets */
  @Get('tickets')
  async listTickets(@CurrentUser() user: AccessTokenPayload) {
    const tickets = await this.supportService.listUserTickets(user.sub);
    return { tickets };
  }

  /** Get ticket detail with replies */
  @Get('tickets/:id')
  async getTicket(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') ticketId: string,
  ) {
    const ticket = await this.supportService.getTicketDetail(user.sub, ticketId);
    return { ticket };
  }

  /** Add reply to ticket */
  @Post('tickets/:id/replies')
  async addReply(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') ticketId: string,
    @Body() body: { message: string },
  ) {
    const reply = await this.supportService.addReply({
      ticketId,
      userId: user.sub,
      message: body.message,
      isStaff: false,
    });
    return { reply };
  }

  /** Close a ticket */
  @Post('tickets/:id/close')
  @HttpCode(HttpStatus.NO_CONTENT)
  async closeTicket(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') ticketId: string,
  ) {
    await this.supportService.closeTicket(user.sub, ticketId);
  }
}
