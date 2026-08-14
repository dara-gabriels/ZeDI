import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { NotificationType } from '@prisma/client';

// Use string constants so tests work before prisma generate runs
const NOTIF_TYPE = {
  DEPOSIT: 'DEPOSIT' as NotificationType,
  RED_ZONE: 'RED_ZONE' as NotificationType,
  SAVINGS_MATURITY: 'SAVINGS_MATURITY' as NotificationType,
  AGENT_SUGGESTION: 'AGENT_SUGGESTION' as NotificationType,
  BILL_DUE: 'BILL_DUE' as NotificationType,
};

export interface NotificationDto {
  id: string;
  title: string;
  body: string;
  type: NotificationType;
  refId: string | null;
  read: boolean;
  createdAt: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Create a new notification */
  async create(
    userId: string,
    title: string,
    body: string,
    type: NotificationType,
    refId?: string,
  ): Promise<NotificationDto> {
    const notif = await this.prisma.notification.create({
      data: {
        userId,
        title,
        body,
        type,
        refId: refId ?? null,
      },
    });
    return this.toDto(notif);
  }

  /** List notifications for a user */
  async list(userId: string, limit = 50): Promise<NotificationDto[]> {
    const notifs = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return notifs.map((n) => this.toDto(n));
  }

  /** Get unread count */
  async getUnreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { userId, read: false },
    });
  }

  /** Mark a single notification as read */
  async markAsRead(userId: string, id: string): Promise<NotificationDto> {
    const notif = await this.prisma.notification.update({
      where: { id, userId },
      data: { read: true },
    });
    return this.toDto(notif);
  }

  /** Mark all notifications as read */
  async markAllAsRead(userId: string): Promise<{ count: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
    return { count: result.count };
  }

  // ─── Convenience methods for triggering notifications ────────────────────────

  async notifyDeposit(userId: string, amountKobo: bigint, txId: string): Promise<void> {
    const amount = Number(amountKobo) / 100;
    await this.create(
      userId,
      'Wallet Funded',
      `₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })} has been credited to your wallet.`,
      NOTIF_TYPE.DEPOSIT,
      txId,
    );
  }

  async notifyRedZone(userId: string, expenseName: string, expenseId: string): Promise<void> {
    await this.create(
      userId,
      'Budget Alert',
      `You've hit the red zone in ${expenseName}. Consider slowing down your spending.`,
      NOTIF_TYPE.RED_ZONE,
      expenseId,
    );
  }

  async notifySavingsMaturity(
    userId: string,
    planName: string,
    amountKobo: bigint,
    planId: string,
  ): Promise<void> {
    const amount = Number(amountKobo) / 100;
    await this.create(
      userId,
      'Savings Plan Matured',
      `Your "${planName}" plan has matured with ₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}.`,
      NOTIF_TYPE.SAVINGS_MATURITY,
      planId,
    );
  }

  async notifyAgentSuggestion(userId: string, suggestionTitle: string, suggestionId: string): Promise<void> {
    await this.create(
      userId,
      'New Suggestion',
      suggestionTitle,
      NOTIF_TYPE.AGENT_SUGGESTION,
      suggestionId,
    );
  }

  async notifyBillDue(
    userId: string,
    billDescription: string,
    daysUntilDue: number,
    recurringBillId: string,
  ): Promise<void> {
    await this.create(
      userId,
      'Bill Due Soon',
      `${billDescription} is due in ${daysUntilDue} day${daysUntilDue > 1 ? 's' : ''}.`,
      NOTIF_TYPE.BILL_DUE,
      recurringBillId,
    );
  }

  // ─── Helpers ────────────────────────────────────────────────────────────────────

  private toDto(notif: {
    id: string;
    title: string;
    body: string;
    type: NotificationType;
    refId: string | null;
    read: boolean;
    createdAt: Date;
  }): NotificationDto {
    return {
      id: notif.id,
      title: notif.title,
      body: notif.body,
      type: notif.type,
      refId: notif.refId,
      read: notif.read,
      createdAt: notif.createdAt.toISOString(),
    };
  }
}
