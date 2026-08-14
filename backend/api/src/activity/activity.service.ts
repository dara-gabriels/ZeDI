import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ActivityItem {
  id: string;
  type: 'FUNDING' | 'ALLOCATION' | 'SPEND' | 'BILL_PAYMENT' | 'REVERSAL';
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED';
  amountKobo: string;
  description: string;
  recipientName: string | null;
  recipientAccount: string | null;
  recipientBank: string | null;
  expenseId: string | null;
  expenseName: string | null;
  createdAt: string;
}

export interface ActivityPage {
  items: ActivityItem[];
  nextCursor: string | null;
}

const PAGE_SIZE = 30;

@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    opts: {
      type?: string;
      cursor?: string;
    },
  ): Promise<ActivityPage> {
    const where: Record<string, unknown> = { userId };

    if (opts.type && opts.type !== 'all') {
      where['type'] = opts.type.toUpperCase();
    }

    const rows = await this.prisma.transaction.findMany({
      where,
      take: PAGE_SIZE + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      orderBy: { createdAt: 'desc' },
      include: { expense: { select: { name: true } } },
    });

    const hasMore = rows.length > PAGE_SIZE;
    const items = (hasMore ? rows.slice(0, PAGE_SIZE) : rows).map((r) => ({
      id: r.id,
      type: r.type as ActivityItem['type'],
      status: r.status as ActivityItem['status'],
      amountKobo: r.amountKobo.toString(),
      description: r.description,
      recipientName: r.recipientName ?? null,
      recipientAccount: r.recipientAccount ?? null,
      recipientBank: r.recipientBank ?? null,
      expenseId: r.expenseId ?? null,
      expenseName: (r as { expense?: { name: string } | null }).expense?.name ?? null,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      items,
      nextCursor: hasMore ? items[items.length - 1].id : null,
    };
  }
}
