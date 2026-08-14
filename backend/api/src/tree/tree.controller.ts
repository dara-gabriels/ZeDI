import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { TreeService } from './tree.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('tree')
@UseGuards(JwtAuthGuard)
export class TreeController {
  constructor(private treeService: TreeService) {}

  /** GET /v1/tree — summary: tree balance, members, allocators */
  @Get()
  async getSummary(@CurrentUser() user: AccessTokenPayload) {
    return this.treeService.getSummary(user.sub);
  }

  /** POST /v1/tree/members */
  @Post('members')
  @HttpCode(HttpStatus.CREATED)
  async addMember(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { name: string; relationship: string; initialAllocationKobo?: string },
  ) {
    if (!body.name?.trim()) throw new BadRequestException('name is required.');
    if (!body.relationship?.trim()) throw new BadRequestException('relationship is required.');
    return this.treeService.addMember(user.sub, {
      name: body.name,
      relationship: body.relationship,
      initialAllocationKobo: body.initialAllocationKobo ? BigInt(body.initialAllocationKobo) : undefined,
    });
  }

  /** PATCH /v1/tree/members/:id */
  @Patch('members/:id')
  @HttpCode(HttpStatus.OK)
  async updateMember(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body() body: { name?: string; relationship?: string },
  ) {
    return this.treeService.updateMember(user.sub, id, body);
  }

  /** POST /v1/tree/members/:id/toggle — pause / resume */
  @Post('members/:id/toggle')
  @HttpCode(HttpStatus.OK)
  async toggleMember(@CurrentUser() user: AccessTokenPayload, @Param('id') id: string) {
    return this.treeService.toggleMember(user.sub, id);
  }

  /** POST /v1/tree/members/:id/allocate */
  @Post('members/:id/allocate')
  @HttpCode(HttpStatus.OK)
  async allocate(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
    @Body() body: { amountKobo: string },
  ) {
    if (!body.amountKobo) throw new BadRequestException('amountKobo is required.');
    return this.treeService.allocateToMemberAndReturnDto(user.sub, id, BigInt(body.amountKobo));
  }

  /** POST /v1/tree/allocators — record incoming allocation from someone else */
  @Post('allocators')
  @HttpCode(HttpStatus.CREATED)
  async recordIncoming(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      allocatorName: string;
      allocatorRelationship: string;
      amountKobo: string;
      allocatorId?: string;
    },
  ) {
    if (!body.allocatorName?.trim()) throw new BadRequestException('allocatorName is required.');
    if (!body.allocatorRelationship?.trim()) throw new BadRequestException('allocatorRelationship is required.');
    if (!body.amountKobo) throw new BadRequestException('amountKobo is required.');
    return this.treeService.recordIncomingAllocation(user.sub, {
      allocatorName: body.allocatorName,
      allocatorRelationship: body.allocatorRelationship,
      amountKobo: BigInt(body.amountKobo),
      allocatorId: body.allocatorId,
    });
  }
}
