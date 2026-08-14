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
} from '@nestjs/common';
import { AgentService } from './agent.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AccessTokenPayload } from '../auth/jwt.service';

@Controller('agent')
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(private agentService: AgentService) {}

  /** GET /v1/agent/settings */
  @Get('settings')
  async getSettings(@CurrentUser() user: AccessTokenPayload) {
    return this.agentService.getSettings(user.sub);
  }

  /** PATCH /v1/agent/settings */
  @Patch('settings')
  @HttpCode(HttpStatus.OK)
  async updateSettings(
    @CurrentUser() user: AccessTokenPayload,
    @Body()
    body: {
      enabled?: boolean;
      autoAllocate?: boolean;
      autoFundBills?: boolean;
      autoPayServices?: boolean;
    },
  ) {
    return this.agentService.updateSettings(user.sub, body);
  }

  /** GET /v1/agent/suggestions */
  @Get('suggestions')
  async listSuggestions(@CurrentUser() user: AccessTokenPayload) {
    return this.agentService.listSuggestions(user.sub);
  }

  /** POST /v1/agent/suggestions/generate */
  @Post('suggestions/generate')
  @HttpCode(HttpStatus.OK)
  async generateSuggestions(@CurrentUser() user: AccessTokenPayload) {
    return this.agentService.generateSuggestions(user.sub);
  }

  /** POST /v1/agent/suggestions/:id/approve */
  @Post('suggestions/:id/approve')
  @HttpCode(HttpStatus.OK)
  async approveSuggestion(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ) {
    return this.agentService.approveSuggestion(user.sub, id);
  }

  /** POST /v1/agent/suggestions/:id/reject */
  @Post('suggestions/:id/reject')
  @HttpCode(HttpStatus.OK)
  async rejectSuggestion(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ) {
    return this.agentService.rejectSuggestion(user.sub, id);
  }

  /** GET /v1/agent/actions */
  @Get('actions')
  async listActions(@CurrentUser() user: AccessTokenPayload) {
    return this.agentService.listActions(user.sub);
  }

  /** POST /v1/agent/actions/:id/reverse */
  @Post('actions/:id/reverse')
  @HttpCode(HttpStatus.OK)
  async reverseAction(
    @CurrentUser() user: AccessTokenPayload,
    @Param('id') id: string,
  ) {
    return this.agentService.reverseAction(user.sub, id);
  }

  // ── LLM-Powered Intelligence (Phase 13) ───────────────────────────────────

  /** GET /v1/agent/weekly-summary
   * Generate investment-grade weekly financial summary via LLM
   */
  @Get('weekly-summary')
  async getWeeklySummary(@CurrentUser() user: AccessTokenPayload) {
    return this.agentService.generateWeeklySummary(user.sub);
  }

  /** POST /v1/agent/voice-command
   * Parse voice command to financial action (MVP)
   */
  @Post('voice-command')
  @HttpCode(HttpStatus.OK)
  async parseVoiceCommand(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: { transcript: string },
  ) {
    return this.agentService.parseVoiceCommand(user.sub, body.transcript);
  }

  /** GET /v1/agent/goal-recommendations
   * Get AI-powered savings goal recommendations
   */
  @Get('goal-recommendations')
  async getGoalRecommendations(@CurrentUser() user: AccessTokenPayload) {
    return this.agentService.generateGoalRecommendations(user.sub);
  }
}
