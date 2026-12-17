import { Controller, Get, Post, Patch, Body, Param, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { MessagingService } from './messaging.service';
import { CreateBulkCampaignDto, UpdateBatchRecipientStatusDto } from './messaging.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('messaging')
export class MessagingController {
  constructor(private readonly messagingService: MessagingService) {}

  @Get('eligibility')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  getEligibility() {
    return this.messagingService.getEligibilitySummary();
  }

  @Get('campaigns')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF, UserRole.AUDITOR)
  listCampaigns() {
    return this.messagingService.listCampaigns();
  }

  @Get('campaigns/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF, UserRole.AUDITOR)
  getCampaign(@Param('id') id: string) {
    return this.messagingService.getCampaignDetails(id);
  }

  @Post('campaigns')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  createCampaign(@Body() dto: CreateBulkCampaignDto, @CurrentUser() actor: AuthUser) {
    return this.messagingService.createAndQueueCampaign(dto, actor);
  }

  @Post('campaigns/:id/retry-failed')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  retryFailed(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.messagingService.retryFailedRecipients(id, actor);
  }

  @Patch('campaigns/:id/recipients/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  updateRecipientStatuses(
    @Param('id') id: string,
    @Body() dto: UpdateBatchRecipientStatusDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.messagingService.updateBatchRecipientStatuses(id, dto, actor);
  }

  // Public Provider Delivery Webhooks (Meta WhatsApp Cloud API & Twilio / SMS Gateway)
  @Get('webhooks/whatsapp')
  verifyWhatsApp(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response,
  ) {
    const out = this.messagingService.verifyWhatsAppWebhook(mode, token, challenge);
    res.status(200).send(out);
  }

  @Post('webhooks/whatsapp')
  whatsAppWebhook(@Body() body: any) {
    return this.messagingService.handleWhatsAppWebhook(body);
  }

  @Post('webhooks/sms')
  smsWebhook(@Body() body: any) {
    return this.messagingService.handleSmsWebhook(body);
  }
}
