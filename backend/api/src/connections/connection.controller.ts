import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ConnectionService } from './connection.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SocialPlatform } from '@prisma/client';

@Controller('connections')
@UseGuards(JwtAuthGuard)
export class ConnectionController {
  constructor(private readonly connectionService: ConnectionService) {}

  /** Search users to connect with */
  @Get('search')
  async searchUsers(
    @Request() req: { user: { userId: string } },
    @Query('q') query: string,
    @Query('limit') limit?: string,
  ) {
    const users = await this.connectionService.searchUsers(
      req.user.userId,
      query,
      limit ? parseInt(limit, 10) : 20,
    );
    return { users };
  }

  /** Send a connection request */
  @Post('request')
  async sendRequest(
    @Request() req: { user: { userId: string } },
    @Body() body: { recipientId: string; message?: string },
  ) {
    const connection = await this.connectionService.sendRequest(
      req.user.userId,
      body.recipientId,
      body.message,
    );
    return { connection };
  }

  /** Accept a pending connection request */
  @Post(':id/accept')
  async acceptRequest(
    @Request() req: { user: { userId: string } },
    @Param('id') connectionId: string,
  ) {
    const connection = await this.connectionService.acceptRequest(
      req.user.userId,
      connectionId,
    );
    return { connection };
  }

  /** Decline a pending connection request */
  @Post(':id/decline')
  async declineRequest(
    @Request() req: { user: { userId: string } },
    @Param('id') connectionId: string,
  ) {
    const connection = await this.connectionService.declineRequest(
      req.user.userId,
      connectionId,
    );
    return { connection };
  }

  /** Cancel a sent connection request */
  @Delete(':id/cancel')
  async cancelRequest(
    @Request() req: { user: { userId: string } },
    @Param('id') connectionId: string,
  ) {
    // Use decline as cancel for the requester
    await this.connectionService.declineRequest(req.user.userId, connectionId);
    return { message: 'Request cancelled' };
  }

  /** Block a user */
  @Post('block')
  async blockUser(
    @Request() req: { user: { userId: string } },
    @Body() body: { userId: string },
  ) {
    const connection = await this.connectionService.blockUser(
      req.user.userId,
      body.userId,
    );
    return { connection };
  }

  /** Unblock a user */
  @Delete(':id/unblock')
  async unblockUser(
    @Request() req: { user: { userId: string } },
    @Param('id') connectionId: string,
  ) {
    await this.connectionService.unblockUser(req.user.userId, connectionId);
    return { message: 'User unblocked' };
  }

  /** List all accepted connections */
  @Get()
  async listConnections(@Request() req: { user: { userId: string } }) {
    const connections = await this.connectionService.listConnections(
      req.user.userId,
    );
    return { connections };
  }

  /** List pending requests received */
  @Get('requests/received')
  async listPendingRequests(@Request() req: { user: { userId: string } }) {
    const requests = await this.connectionService.listPendingRequests(
      req.user.userId,
    );
    return { requests };
  }

  /** List pending requests sent */
  @Get('requests/sent')
  async listSentRequests(@Request() req: { user: { userId: string } }) {
    const requests = await this.connectionService.listSentRequests(
      req.user.userId,
    );
    return { requests };
  }

  /** List blocked users */
  @Get('blocked')
  async listBlocked(@Request() req: { user: { userId: string } }) {
    const blocked = await this.connectionService.listBlocked(req.user.userId);
    return { blocked };
  }

  /** Get connection status with another user */
  @Get('status/:userId')
  async getConnectionStatus(
    @Request() req: { user: { userId: string } },
    @Param('userId') otherUserId: string,
  ) {
    const status = await this.connectionService.getConnectionStatus(
      req.user.userId,
      otherUserId,
    );
    return status;
  }

  /** List own social links */
  @Get('social-links')
  async listSocialLinks(@Request() req: { user: { userId: string } }) {
    const links = await this.connectionService.listSocialLinks(req.user.userId);
    return { links };
  }

  /** Add or update a social link */
  @Post('social-links')
  async connectSocialLink(
    @Request() req: { user: { userId: string } },
    @Body() body: { platform: SocialPlatform; profileUrl: string; username?: string },
  ) {
    const link = await this.connectionService.connectSocialLink(
      req.user.userId,
      body.platform,
      body.profileUrl, // use URL as platformUserId for manual (non-OAuth) linking
      body.username,
      body.profileUrl,
    );
    return { link };
  }

  /** Remove a social link */
  @Delete('social-links/:id')
  async disconnectSocialLink(
    @Request() req: { user: { userId: string } },
    @Param('id') linkId: string,
  ) {
    await this.connectionService.disconnectSocialLink(req.user.userId, linkId);
    return { message: 'Social link removed' };
  }
}
