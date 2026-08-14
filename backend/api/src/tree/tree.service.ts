import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TreeMemberStatus } from '@prisma/client';

const MEMBER_STATUS = {
  ACTIVE: 'ACTIVE' as TreeMemberStatus,
  PAUSED: 'PAUSED' as TreeMemberStatus,
};

export interface TreeMemberDto {
  id: string;
  name: string;
  relationship: string;
  allocatedKobo: string;
  spentKobo: string;
  remainingKobo: string;
  status: TreeMemberStatus;
  createdAt: string;
}

export interface TreeAllocatorDto {
  id: string;
  allocatorName: string;
  allocatorRelationship: string;
  totalAllocatedKobo: string;
  lastAllocatedAt: string | null;
}

export interface TreeSummaryDto {
  treeExpenseId: string;
  treeBalanceKobo: string;
  totalAllocatedKobo: string;
  totalSpentKobo: string;
  members: TreeMemberDto[];
  allocators: TreeAllocatorDto[];
}

@Injectable()
export class TreeService {
  private readonly logger = new Logger(TreeService.name);

  constructor(private prisma: PrismaService) {}

  // ── Summary ────────────────────────────────────────────────────────────────

  async getSummary(userId: string): Promise<TreeSummaryDto> {
    const treeExpense = await this.getTreeExpense(userId);

    const [members, allocators] = await Promise.all([
      this.prisma.treeMember.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.treeAllocator.findMany({
        where: { recipientUserId: userId },
        orderBy: { lastAllocatedAt: 'desc' },
      }),
    ]);

    const totalAllocatedKobo = members.reduce((sum, m) => sum + m.allocatedKobo, BigInt(0));
    const totalSpentKobo = members.reduce((sum, m) => sum + m.spentKobo, BigInt(0));

    return {
      treeExpenseId: treeExpense.id,
      treeBalanceKobo: treeExpense.balanceKobo.toString(),
      totalAllocatedKobo: totalAllocatedKobo.toString(),
      totalSpentKobo: totalSpentKobo.toString(),
      members: members.map((m) => this.memberToDto(m)),
      allocators: allocators.map((a) => this.allocatorToDto(a)),
    };
  }

  // ── Members CRUD ───────────────────────────────────────────────────────────

  async addMember(
    userId: string,
    input: { name: string; relationship: string; initialAllocationKobo?: bigint },
  ): Promise<TreeMemberDto> {
    if (!input.name.trim()) throw new BadRequestException('Name is required.');
    if (!input.relationship.trim()) throw new BadRequestException('Relationship is required.');

    const treeExpense = await this.getTreeExpense(userId);

    let member = await this.prisma.treeMember.create({
      data: {
        userId,
        treeExpenseId: treeExpense.id,
        name: input.name.trim(),
        relationship: input.relationship.trim(),
      },
    });

    if (input.initialAllocationKobo && input.initialAllocationKobo > BigInt(0)) {
      member = await this.allocateToMember(userId, member.id, input.initialAllocationKobo);
    }

    this.logger.log(`Tree member "${input.name}" added for user ${userId}`);
    return this.memberToDto(member);
  }

  async updateMember(
    userId: string,
    memberId: string,
    patch: { name?: string; relationship?: string },
  ): Promise<TreeMemberDto> {
    await this.findMember(userId, memberId);
    const updated = await this.prisma.treeMember.update({
      where: { id: memberId },
      data: {
        ...(patch.name ? { name: patch.name.trim() } : {}),
        ...(patch.relationship ? { relationship: patch.relationship.trim() } : {}),
      },
    });
    return this.memberToDto(updated);
  }

  async toggleMember(userId: string, memberId: string): Promise<TreeMemberDto> {
    const member = await this.findMember(userId, memberId);
    const next = member.status === MEMBER_STATUS.ACTIVE ? MEMBER_STATUS.PAUSED : MEMBER_STATUS.ACTIVE;
    const updated = await this.prisma.treeMember.update({
      where: { id: memberId },
      data: { status: next },
    });
    this.logger.log(`Tree member ${memberId} → ${next}`);
    return this.memberToDto(updated);
  }

  // ── Allocation to member ───────────────────────────────────────────────────

  async allocateToMember(
    userId: string,
    memberId: string,
    amountKobo: bigint,
  ): Promise<import('@prisma/client').TreeMember> {
    if (amountKobo <= BigInt(0)) throw new BadRequestException('Amount must be greater than zero.');

    const member = await this.findMember(userId, memberId);
    if (member.status === MEMBER_STATUS.PAUSED) {
      throw new BadRequestException('Cannot allocate to a paused tree member.');
    }

    const treeExpense = await this.getTreeExpense(userId);

    // Same TOCTOU fix as AllocationService.allocate() / SpendService — the
    // balance check and the decrement used to be separate steps (a pre-read
    // `if` here, then a batch $transaction([...]) that didn't re-check
    // anything). Two concurrent allocations to different members could both
    // pass the stale check and both decrement, driving the Tree expense
    // balance negative. Folding the check into the UPDATE's WHERE clause
    // makes it one atomic DB operation.
    const updated = await this.prisma.$transaction(async (tx) => {
      const affected: number = await tx.$executeRaw`
        UPDATE expenses
        SET balance_kobo = balance_kobo - ${amountKobo}
        WHERE id = ${treeExpense.id} AND balance_kobo >= ${amountKobo}
      `;
      if (affected === 0) {
        throw new ForbiddenException(
          'Insufficient Tree expense balance. Please allocate more to Tree first.',
        );
      }

      return tx.treeMember.update({
        where: { id: memberId },
        data: { allocatedKobo: { increment: amountKobo } },
      });
    });

    this.logger.log(`Allocated ${amountKobo} kobo to tree member ${memberId}`);
    return updated;
  }

  async allocateToMemberAndReturnDto(
    userId: string,
    memberId: string,
    amountKobo: bigint,
  ): Promise<TreeMemberDto> {
    const updated = await this.allocateToMember(userId, memberId, amountKobo);
    return this.memberToDto(updated);
  }

  // ── Allocators (received from others) ─────────────────────────────────────

  /** Record an incoming allocation from an external party (no ZeDI account required). */
  async recordIncomingAllocation(
    recipientUserId: string,
    input: {
      allocatorName: string;
      allocatorRelationship: string;
      amountKobo: bigint;
      allocatorId?: string; // update existing record if provided
    },
  ): Promise<TreeAllocatorDto> {
    if (input.amountKobo <= BigInt(0)) throw new BadRequestException('Amount must be greater than zero.');

    let allocator;
    if (input.allocatorId) {
      allocator = await this.prisma.treeAllocator.findFirst({
        where: { id: input.allocatorId, recipientUserId },
      });
      if (!allocator) throw new NotFoundException('Allocator record not found.');
      allocator = await this.prisma.treeAllocator.update({
        where: { id: input.allocatorId },
        data: {
          totalAllocatedKobo: { increment: input.amountKobo },
          lastAllocatedAt: new Date(),
        },
      });
    } else {
      allocator = await this.prisma.treeAllocator.create({
        data: {
          recipientUserId,
          allocatorName: input.allocatorName,
          allocatorRelationship: input.allocatorRelationship,
          totalAllocatedKobo: input.amountKobo,
          lastAllocatedAt: new Date(),
        },
      });
    }

    // Credit the recipient's wallet.unallocatedKobo (they can then allocate)
    await this.prisma.wallet.update({
      where: { userId: recipientUserId },
      data: { unallocatedKobo: { increment: input.amountKobo } },
    });

    this.logger.log(
      `Incoming allocation of ${input.amountKobo} kobo from "${input.allocatorName}" to user ${recipientUserId}`,
    );
    return this.allocatorToDto(allocator);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private async getTreeExpense(userId: string) {
    const exp = await this.prisma.expense.findUnique({
      where: { id: `system-tree-${userId}` },
    });
    if (!exp) throw new NotFoundException('Tree expense not found for this user.');
    return exp;
  }

  private async findMember(userId: string, memberId: string) {
    const member = await this.prisma.treeMember.findFirst({
      where: { id: memberId, userId },
    });
    if (!member) throw new NotFoundException('Tree member not found.');
    return member;
  }

  private memberToDto(m: {
    id: string;
    name: string;
    relationship: string;
    allocatedKobo: bigint;
    spentKobo: bigint;
    status: TreeMemberStatus;
    createdAt: Date;
  }): TreeMemberDto {
    return {
      id: m.id,
      name: m.name,
      relationship: m.relationship,
      allocatedKobo: m.allocatedKobo.toString(),
      spentKobo: m.spentKobo.toString(),
      remainingKobo: (m.allocatedKobo - m.spentKobo).toString(),
      status: m.status,
      createdAt: m.createdAt.toISOString(),
    };
  }

  private allocatorToDto(a: {
    id: string;
    allocatorName: string;
    allocatorRelationship: string;
    totalAllocatedKobo: bigint;
    lastAllocatedAt: Date | null;
  }): TreeAllocatorDto {
    return {
      id: a.id,
      allocatorName: a.allocatorName,
      allocatorRelationship: a.allocatorRelationship,
      totalAllocatedKobo: a.totalAllocatedKobo.toString(),
      lastAllocatedAt: a.lastAllocatedAt?.toISOString() ?? null,
    };
  }
}
