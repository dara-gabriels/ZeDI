import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TicketStatus, TicketPriority, TicketCategory, SupportTicket, TicketReply } from '@prisma/client';

export interface TicketView {
  id: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  assignedTo: string | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
  replyCount: number;
}

export interface TicketDetailView extends TicketView {
  replies: Array<{
    id: string;
    message: string;
    isStaff: boolean;
    createdAt: Date;
  }>;
}

export interface CreateTicketInput {
  userId: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority?: TicketPriority;
}

export interface CreateReplyInput {
  ticketId: string;
  userId: string;
  message: string;
  isStaff?: boolean;
}

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  async createTicket(input: CreateTicketInput): Promise<TicketView> {
    const ticket = await this.prisma.supportTicket.create({
      data: {
        userId: input.userId,
        subject: input.subject,
        description: input.description,
        category: input.category,
        priority: input.priority || TicketPriority.MEDIUM,
        status: TicketStatus.OPEN,
      },
    });

    return this.toView(ticket, 0);
  }

  async listUserTickets(userId: string): Promise<TicketView[]> {
    const tickets = await this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { replies: true } },
      },
    });

    return tickets.map((t) => this.toView(t, t._count.replies));
  }

  async getTicketDetail(userId: string, ticketId: string): Promise<TicketDetailView> {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, userId },
      include: {
        replies: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            message: true,
            isStaff: true,
            createdAt: true,
          },
        },
        _count: { select: { replies: true } },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    return this.toDetailView(ticket, ticket._count.replies);
  }

  async addReply(input: CreateReplyInput): Promise<TicketReply> {
    // Verify ticket exists and belongs to user (if not staff)
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: input.ticketId },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    if (!input.isStaff && ticket.userId !== input.userId) {
      throw new ForbiddenException('Not authorized to reply to this ticket');
    }

    // Update ticket status if user is replying to a resolved/closed ticket
    if (!input.isStaff && (ticket.status === TicketStatus.RESOLVED || ticket.status === TicketStatus.CLOSED)) {
      await this.prisma.supportTicket.update({
        where: { id: input.ticketId },
        data: { status: TicketStatus.OPEN, updatedAt: new Date() },
      });
    }

    const reply = await this.prisma.ticketReply.create({
      data: {
        ticketId: input.ticketId,
        userId: input.userId,
        message: input.message,
        isStaff: input.isStaff || false,
      },
    });

    // Update ticket updatedAt
    await this.prisma.supportTicket.update({
      where: { id: input.ticketId },
      data: { updatedAt: new Date() },
    });

    return reply;
  }

  async closeTicket(userId: string, ticketId: string): Promise<void> {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, userId },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: TicketStatus.CLOSED,
        updatedAt: new Date(),
      },
    });
  }

  private toView(ticket: SupportTicket, replyCount: number): TicketView {
    return {
      id: ticket.id,
      subject: ticket.subject,
      description: ticket.description,
      category: ticket.category,
      priority: ticket.priority,
      status: ticket.status,
      assignedTo: ticket.assignedTo,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      resolvedAt: ticket.resolvedAt,
      replyCount,
    };
  }

  private toDetailView(
    ticket: SupportTicket & { replies: Array<{ id: string; message: string; isStaff: boolean; createdAt: Date }> },
    replyCount: number,
  ): TicketDetailView {
    return {
      ...this.toView(ticket, replyCount),
      replies: ticket.replies,
    };
  }
}
