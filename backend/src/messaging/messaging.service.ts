import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { Customer, CustomerDocument } from '../schemas/customer.schema';
import {
  BulkCampaign,
  BulkCampaignDocument,
  BulkRecipient,
  BulkRecipientDocument,
  CampaignStatus,
  MessagingChannel,
  RecipientDeliveryStatus,
} from '../schemas/bulk-campaign.schema';
import { CreateBulkCampaignDto, UpdateBatchRecipientStatusDto } from './messaging.dto';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

function normalizePhoneE164(phone: string, defaultCountryCode = '91'): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 8) return '';
  if (digits.length === 10) return `+${defaultCountryCode}${digits}`;
  if (phone.trim().startsWith('+')) return `+${digits}`;
  return `+${digits}`;
}

@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);
  private readonly activeQueue: string[] = [];
  private isProcessingQueue = false;

  constructor(
    @InjectModel(Customer.name) private customerModel: Model<CustomerDocument>,
    @InjectModel(BulkCampaign.name) private campaignModel: Model<BulkCampaignDocument>,
    @InjectModel(BulkRecipient.name) private recipientModel: Model<BulkRecipientDocument>,
    private configService: ConfigService,
    private auditService: AuditService,
  ) {}

  getProviderStatus() {
    const waToken = this.configService.get<string>('WHATSAPP_CLOUD_TOKEN')?.trim();
    const waPhoneId = this.configService.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    const waWebhookToken = this.configService.get<string>('WHATSAPP_WEBHOOK_VERIFY_TOKEN')?.trim();

    const twilioSid = this.configService.get<string>('TWILIO_ACCOUNT_SID')?.trim();
    const twilioToken = this.configService.get<string>('TWILIO_AUTH_TOKEN')?.trim();
    const twilioFrom = this.configService.get<string>('TWILIO_FROM_NUMBER')?.trim();

    const smsGatewayUrl = this.configService.get<string>('SMS_GATEWAY_URL')?.trim();

    const whatsappConfigured = Boolean(waToken && waPhoneId);
    const twilioConfigured = Boolean(twilioSid && twilioToken && twilioFrom);
    const customSmsConfigured = Boolean(smsGatewayUrl);

    return {
      whatsappConfigured,
      whatsappWebhookConfigured: Boolean(waWebhookToken),
      smsConfigured: twilioConfigured || customSmsConfigured,
      smsProvider: twilioConfigured
        ? 'Twilio SMS'
        : customSmsConfigured
        ? 'Custom SMS Gateway'
        : 'Not Configured',
    };
  }

  async getEligibilitySummary() {
    const customers = await this.customerModel.find().lean();
    const seenWa = new Set<string>();
    const seenSms = new Set<string>();
    const seenAny = new Set<string>();
    let optedOutCount = 0;
    let invalidPhoneCount = 0;
    let duplicateCount = 0;

    for (const c of customers) {
      const normalized = normalizePhoneE164(c.phone);
      const hasConsent = c.marketingConsent !== false && c.optedOut !== true;
      if (!hasConsent) {
        optedOutCount++;
        continue;
      }
      if (!normalized) {
        invalidPhoneCount++;
        continue;
      }
      if (seenAny.has(normalized)) {
        duplicateCount++;
      }
      seenAny.add(normalized);
      if (c.whatsappOptIn !== false) seenWa.add(normalized);
      if (c.smsOptIn !== false) seenSms.add(normalized);
    }

    return {
      totalRegistered: customers.length,
      eligibleAny: seenAny.size,
      eligibleWhatsApp: seenWa.size,
      eligibleSms: seenSms.size,
      optedOutCount,
      invalidPhoneCount,
      duplicateCount,
      providers: this.getProviderStatus(),
    };
  }

  async createAndQueueCampaign(dto: CreateBulkCampaignDto, actor: AuthUser) {
    const customers = await this.customerModel.find().lean();
    const trimmedMsg = dto.message.trim();

    const recipientJobs: {
      customerId: Types.ObjectId;
      customerName: string;
      phone: string;
      normalizedPhone: string;
      channel: 'WHATSAPP_WEB' | 'WHATSAPP' | 'SMS';
      waUrl: string;
    }[] = [];

    const eligibleCustomerSet = new Set<string>();
    const seenWaPhones = new Set<string>();
    const seenSmsPhones = new Set<string>();

    for (const c of customers) {
      const hasConsent = c.marketingConsent !== false && c.optedOut !== true;
      const normalized = normalizePhoneE164(c.phone);
      if (!hasConsent || !normalized) continue;

      if (dto.channel === MessagingChannel.WHATSAPP_WEB && c.whatsappOptIn !== false) {
        if (!seenWaPhones.has(normalized)) {
          seenWaPhones.add(normalized);
          eligibleCustomerSet.add(c._id.toString());
          const waDigits = normalized.replace(/\D/g, '');
          recipientJobs.push({
            customerId: c._id,
            customerName: c.name,
            phone: c.phone,
            normalizedPhone: normalized,
            channel: 'WHATSAPP_WEB',
            waUrl: `https://wa.me/${waDigits}?text=${encodeURIComponent(trimmedMsg)}`,
          });
        }
      }

      if (
        (dto.channel === MessagingChannel.WHATSAPP || dto.channel === MessagingChannel.BOTH) &&
        c.whatsappOptIn !== false
      ) {
        if (!seenWaPhones.has(normalized)) {
          seenWaPhones.add(normalized);
          eligibleCustomerSet.add(c._id.toString());
          recipientJobs.push({
            customerId: c._id,
            customerName: c.name,
            phone: c.phone,
            normalizedPhone: normalized,
            channel: 'WHATSAPP',
            waUrl: '',
          });
        }
      }

      if (
        (dto.channel === MessagingChannel.SMS || dto.channel === MessagingChannel.BOTH) &&
        c.smsOptIn !== false
      ) {
        if (!seenSmsPhones.has(normalized)) {
          seenSmsPhones.add(normalized);
          eligibleCustomerSet.add(c._id.toString());
          recipientJobs.push({
            customerId: c._id,
            customerName: c.name,
            phone: c.phone,
            normalizedPhone: normalized,
            channel: 'SMS',
            waUrl: '',
          });
        }
      }
    }

    if (recipientJobs.length === 0) {
      throw new BadRequestException(
        'No eligible customers found (check customer consent/opt-out preferences and phone numbers).',
      );
    }

    const whatsappMode = dto.whatsappMode || 'TEMPLATE';
    if (
      (dto.channel === MessagingChannel.WHATSAPP || dto.channel === MessagingChannel.BOTH) &&
      whatsappMode === 'TEMPLATE' &&
      !dto.templateName?.trim()
    ) {
      throw new BadRequestException(
        'WhatsApp Template Name is required when sending via Approved WhatsApp Template mode.',
      );
    }

    const isWaWeb = dto.channel === MessagingChannel.WHATSAPP_WEB;

    const campaign = await this.campaignModel.create({
      title:
        dto.title?.trim() ||
        (isWaWeb ? 'WhatsApp Web Batch Broadcast' : `Bulk ${dto.channel} Broadcast`),
      message: trimmedMsg,
      channel: dto.channel,
      whatsappMode: isWaWeb ? 'TEXT' : whatsappMode,
      templateName: isWaWeb ? '' : dto.templateName?.trim() || '',
      templateLanguage: dto.templateLanguage?.trim() || 'en',
      status: isWaWeb ? CampaignStatus.PROCESSING : CampaignStatus.QUEUED,
      startedAt: isWaWeb ? new Date() : null,
      totalRegisteredCustomers: customers.length,
      eligibleCustomers: eligibleCustomerSet.size,
      totalJobs: recipientJobs.length,
      pendingCount: recipientJobs.length,
      openedCount: 0,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      createdBy: new Types.ObjectId(actor.userId),
      createdByName: actor.name,
    });

    await this.recipientModel.insertMany(
      recipientJobs.map((job) => ({
        campaignId: campaign._id,
        customerId: job.customerId,
        customerName: job.customerName,
        phone: job.phone,
        normalizedPhone: job.normalizedPhone,
        channel: job.channel,
        waUrl: job.waUrl,
        status: RecipientDeliveryStatus.PENDING,
        attempts: 0,
      })),
    );

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'CREATE_BULK_MESSAGE_CAMPAIGN',
      entity: 'BulkCampaign',
      entityId: campaign._id.toString(),
      newValue: {
        channel: campaign.channel,
        eligibleCustomers: campaign.eligibleCustomers,
        totalJobs: campaign.totalJobs,
      },
    });

    if (!isWaWeb) {
      this.enqueueCampaign(campaign._id.toString());
    }

    return campaign;
  }

  async updateBatchRecipientStatuses(
    campaignId: string,
    dto: UpdateBatchRecipientStatusDto,
    actor: AuthUser,
  ) {
    const campaign = await this.campaignModel.findById(campaignId);
    if (!campaign) throw new NotFoundException('Campaign not found');

    if (
      campaign.channel === MessagingChannel.WHATSAPP_WEB &&
      dto.status === RecipientDeliveryStatus.DELIVERED
    ) {
      throw new BadRequestException(
        'Normal WhatsApp Web cannot confirm Delivered status without Cloud API delivery webhooks.',
      );
    }

    const ids = (dto.recipientIds || [])
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    if (ids.length === 0) {
      throw new BadRequestException('No valid recipientIds supplied');
    }

    const recipients = await this.recipientModel.find({
      _id: { $in: ids },
      campaignId: campaign._id,
    });

    const now = new Date();
    let updatedCount = 0;

    for (const r of recipients) {
      // Never downgrade or duplicate already SENT / DELIVERED recipients
      if (
        r.status === RecipientDeliveryStatus.SENT ||
        r.status === RecipientDeliveryStatus.DELIVERED
      ) {
        continue;
      }

      if (dto.status === RecipientDeliveryStatus.OPENED) {
        r.status = RecipientDeliveryStatus.OPENED;
        r.openedAt = r.openedAt || now;
        r.attempts += 1;
        r.errorMessage = '';
        updatedCount++;
      } else if (dto.status === RecipientDeliveryStatus.SENT) {
        r.status = RecipientDeliveryStatus.SENT;
        r.openedAt = r.openedAt || now;
        r.sentAt = now;
        r.errorMessage = '';
        updatedCount++;
      } else if (dto.status === RecipientDeliveryStatus.FAILED) {
        r.status = RecipientDeliveryStatus.FAILED;
        r.errorMessage = dto.errorMessage || 'Pop-up blocked or skipped by admin';
        updatedCount++;
      } else if (dto.status === RecipientDeliveryStatus.PENDING) {
        r.status = RecipientDeliveryStatus.PENDING;
        r.errorMessage = '';
        updatedCount++;
      }

      await r.save();
    }

    await this.recalculateCampaignCounts(campaignId);

    if (dto.status === RecipientDeliveryStatus.SENT && updatedCount > 0) {
      await this.auditService.log({
        userId: actor.userId,
        userName: actor.name,
        action: 'CONFIRM_WHATSAPP_WEB_SENT',
        entity: 'BulkCampaign',
        entityId: campaignId,
        newValue: { confirmedSentCount: updatedCount },
      });
    }

    return this.getCampaignDetails(campaignId);
  }

  async retryFailedRecipients(campaignId: string, actor: AuthUser) {
    const campaign = await this.campaignModel.findById(campaignId);
    if (!campaign) throw new NotFoundException('Campaign not found');

    const res = await this.recipientModel.updateMany(
      {
        campaignId: campaign._id,
        status: RecipientDeliveryStatus.FAILED,
      },
      {
        $set: {
          status: RecipientDeliveryStatus.PENDING,
          errorMessage: '',
        },
      },
    );

    if (res.modifiedCount === 0) {
      throw new BadRequestException('No failed recipients found to retry.');
    }

    await this.recalculateCampaignCounts(campaign._id.toString());

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'RETRY_FAILED_BULK_MESSAGES',
      entity: 'BulkCampaign',
      entityId: campaignId,
      newValue: { retriedCount: res.modifiedCount },
    });

    if (campaign.channel !== MessagingChannel.WHATSAPP_WEB) {
      this.enqueueCampaign(campaignId);
    }
    return this.getCampaignDetails(campaignId);
  }

  async listCampaigns() {
    return this.campaignModel.find().sort({ createdAt: -1 }).limit(50).lean();
  }

  async getCampaignDetails(campaignId: string) {
    const campaign = await this.campaignModel.findById(campaignId).lean();
    if (!campaign) throw new NotFoundException('Campaign not found');
    const recipients = await this.recipientModel
      .find({ campaignId: new Types.ObjectId(campaignId) })
      .sort({ status: 1, customerName: 1 })
      .lean();
    return { campaign, recipients };
  }

  private enqueueCampaign(campaignId: string) {
    if (!this.activeQueue.includes(campaignId)) {
      this.activeQueue.push(campaignId);
    }
    if (!this.isProcessingQueue) {
      setImmediate(() => this.processQueue());
    }
  }

  private async processQueue() {
    if (this.isProcessingQueue) return;
    this.isProcessingQueue = true;

    try {
      while (this.activeQueue.length > 0) {
        const campaignId = this.activeQueue.shift()!;
        await this.processSingleCampaign(campaignId);
      }
    } finally {
      this.isProcessingQueue = false;
    }
  }

  private async processSingleCampaign(campaignId: string) {
    const campaign = await this.campaignModel.findById(campaignId);
    if (!campaign) return;

    campaign.status = CampaignStatus.PROCESSING;
    if (!campaign.startedAt) campaign.startedAt = new Date();
    await campaign.save();

    const pendingRecipients = await this.recipientModel
      .find({
        campaignId: campaign._id,
        status: RecipientDeliveryStatus.PENDING,
      })
      .exec();

    // Process in batches of 5 to respect provider API rate limits cleanly
    const batchSize = 5;
    for (let i = 0; i < pendingRecipients.length; i += batchSize) {
      const batch = pendingRecipients.slice(i, i + batchSize);

      await Promise.all(
        batch.map(async (recipient) => {
          // Double-check customer hasn't opted out right before send
          const freshCustomer = await this.customerModel.findById(recipient.customerId).lean();
          if (!freshCustomer || freshCustomer.optedOut || freshCustomer.marketingConsent === false) {
            recipient.status = RecipientDeliveryStatus.FAILED;
            recipient.errorMessage = 'Customer opted out before dispatch';
            recipient.attempts += 1;
            await recipient.save();
            return;
          }

          recipient.attempts += 1;
          const result =
            recipient.channel === 'WHATSAPP'
              ? await this.sendViaWhatsAppCloud(recipient, campaign)
              : await this.sendViaSmsGateway(recipient, campaign);

          if (result.ok) {
            recipient.status = RecipientDeliveryStatus.SENT;
            recipient.providerMessageId = result.messageId || '';
            recipient.sentAt = new Date();
            recipient.errorMessage = '';
          } else {
            recipient.status = RecipientDeliveryStatus.FAILED;
            recipient.errorMessage = result.error || 'Provider delivery rejected';
          }
          await recipient.save();
        }),
      );

      await this.recalculateCampaignCounts(campaignId);

      if (i + batchSize < pendingRecipients.length) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }

    await this.recalculateCampaignCounts(campaignId);
  }

  private async recalculateCampaignCounts(campaignId: string) {
    const objId = new Types.ObjectId(campaignId);
    const counts = await this.recipientModel.aggregate([
      { $match: { campaignId: objId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const map: Record<string, number> = {
      PENDING: 0,
      OPENED: 0,
      SENT: 0,
      DELIVERED: 0,
      FAILED: 0,
    };
    for (const row of counts) {
      map[row._id] = row.count;
    }

    const totalJobs =
      map.PENDING + map.OPENED + map.SENT + map.DELIVERED + map.FAILED;
    let status = CampaignStatus.PROCESSING;
    let completedAt: Date | null = null;

    if (map.PENDING === 0 && map.OPENED === 0) {
      status =
        map.FAILED > 0 ? CampaignStatus.COMPLETED_WITH_ERRORS : CampaignStatus.COMPLETED;
      completedAt = new Date();
    }

    await this.campaignModel.findByIdAndUpdate(campaignId, {
      $set: {
        totalJobs,
        pendingCount: map.PENDING,
        openedCount: map.OPENED,
        sentCount: map.SENT,
        deliveredCount: map.DELIVERED,
        failedCount: map.FAILED,
        status,
        completedAt,
      },
    });
  }

  private async sendViaWhatsAppCloud(
    recipient: BulkRecipientDocument,
    campaign: BulkCampaignDocument,
  ): Promise<{ ok: boolean; messageId?: string; error?: string }> {
    const token = this.configService.get<string>('WHATSAPP_CLOUD_TOKEN')?.trim();
    const phoneNumberId = this.configService.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();

    if (!token || !phoneNumberId) {
      return {
        ok: false,
        error:
          'WhatsApp Business Cloud API credentials (WHATSAPP_CLOUD_TOKEN / WHATSAPP_PHONE_NUMBER_ID) are not configured in backend/.env',
      };
    }

    const toDigits = recipient.normalizedPhone.replace(/\D/g, '');
    const payload: Record<string, any> =
      campaign.whatsappMode === 'TEMPLATE' && campaign.templateName
        ? {
            messaging_product: 'whatsapp',
            to: toDigits,
            type: 'template',
            template: {
              name: campaign.templateName,
              language: { code: campaign.templateLanguage || 'en' },
              components: [
                {
                  type: 'body',
                  parameters: [{ type: 'text', text: campaign.message }],
                },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: toDigits,
            type: 'text',
            text: { preview_url: false, body: campaign.message },
          };

    try {
      const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errMsg = data?.error?.message || `HTTP ${resp.status}`;
        return { ok: false, error: `WhatsApp API: ${errMsg}` };
      }
      return { ok: true, messageId: data?.messages?.[0]?.id || '' };
    } catch (err: any) {
      return { ok: false, error: `WhatsApp network error: ${err.message}` };
    }
  }

  private async sendViaSmsGateway(
    recipient: BulkRecipientDocument,
    campaign: BulkCampaignDocument,
  ): Promise<{ ok: boolean; messageId?: string; error?: string }> {
    const twilioSid = this.configService.get<string>('TWILIO_ACCOUNT_SID')?.trim();
    const twilioToken = this.configService.get<string>('TWILIO_AUTH_TOKEN')?.trim();
    const twilioFrom = this.configService.get<string>('TWILIO_FROM_NUMBER')?.trim();
    const statusCallbackUrl = this.configService.get<string>('SMS_WEBHOOK_URL')?.trim();

    if (twilioSid && twilioToken && twilioFrom) {
      try {
        const formBody = new URLSearchParams({
          To: recipient.normalizedPhone,
          From: twilioFrom,
          Body: campaign.message,
        });
        if (statusCallbackUrl) {
          formBody.set('StatusCallback', statusCallbackUrl);
        }
        const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
        const resp = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: formBody.toString(),
          },
        );
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          return { ok: false, error: `Twilio SMS: ${data?.message || `HTTP ${resp.status}`}` };
        }
        return { ok: true, messageId: data?.sid || '' };
      } catch (err: any) {
        return { ok: false, error: `Twilio network error: ${err.message}` };
      }
    }

    const gatewayUrl = this.configService.get<string>('SMS_GATEWAY_URL')?.trim();
    const gatewayApiKey = this.configService.get<string>('SMS_GATEWAY_API_KEY')?.trim();
    if (gatewayUrl) {
      try {
        const resp = await fetch(gatewayUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(gatewayApiKey ? { Authorization: `Bearer ${gatewayApiKey}` } : {}),
          },
          body: JSON.stringify({
            to: recipient.normalizedPhone,
            message: campaign.message,
            senderId: this.configService.get<string>('SMS_SENDER_ID') || 'GLORRY',
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          return { ok: false, error: `SMS Gateway: ${data?.message || `HTTP ${resp.status}`}` };
        }
        return { ok: true, messageId: data?.messageId || data?.id || '' };
      } catch (err: any) {
        return { ok: false, error: `SMS Gateway error: ${err.message}` };
      }
    }

    return {
      ok: false,
      error:
        'SMS Gateway credentials (TWILIO_ACCOUNT_SID/AUTH_TOKEN/FROM_NUMBER or SMS_GATEWAY_URL) are not configured in backend/.env',
    };
  }

  verifyWhatsAppWebhook(mode: string, token: string, challenge: string) {
    const verifyToken =
      this.configService.get<string>('WHATSAPP_WEBHOOK_VERIFY_TOKEN')?.trim() || '';
    if (mode === 'subscribe' && verifyToken && token === verifyToken) {
      return challenge;
    }
    throw new BadRequestException('Invalid WhatsApp webhook verification token');
  }

  async handleWhatsAppWebhook(payload: any) {
    const entries = payload?.entry || [];
    const affectedCampaigns = new Set<string>();

    for (const entry of entries) {
      for (const change of entry?.changes || []) {
        const value = change?.value || {};

        // 1. Delivery status callbacks
        for (const st of value?.statuses || []) {
          const msgId = st.id;
          if (!msgId) continue;
          const recipient = await this.recipientModel.findOne({ providerMessageId: msgId });
          if (!recipient) continue;

          if (st.status === 'delivered' || st.status === 'read') {
            recipient.status = RecipientDeliveryStatus.DELIVERED;
            recipient.deliveredAt = new Date();
          } else if (st.status === 'sent') {
            if (recipient.status !== RecipientDeliveryStatus.DELIVERED) {
              recipient.status = RecipientDeliveryStatus.SENT;
            }
          } else if (st.status === 'failed') {
            recipient.status = RecipientDeliveryStatus.FAILED;
            recipient.errorMessage =
              st.errors?.[0]?.title || st.errors?.[0]?.message || 'WhatsApp delivery failed';
          }
          await recipient.save();
          affectedCampaigns.add(recipient.campaignId.toString());
        }

        // 2. Incoming customer opt-out (STOP / UNSUBSCRIBE)
        for (const msg of value?.messages || []) {
          const bodyText = (msg?.text?.body || '').trim().toUpperCase();
          const fromPhone = msg?.from || '';
          if (['STOP', 'UNSUBSCRIBE', 'OPTOUT', 'OPT OUT'].includes(bodyText) && fromPhone) {
            await this.optOutCustomerByPhone(fromPhone);
          }
        }
      }
    }

    for (const cid of affectedCampaigns) {
      await this.recalculateCampaignCounts(cid);
    }

    return { received: true, updatedCampaigns: affectedCampaigns.size };
  }

  async handleSmsWebhook(payload: any) {
    const messageId = payload?.MessageSid || payload?.messageId || payload?.id;
    const rawStatus = (payload?.MessageStatus || payload?.status || '').toLowerCase();
    const optOutText = (payload?.Body || payload?.text || '').trim().toUpperCase();
    const fromPhone = payload?.From || payload?.from || '';

    if (['STOP', 'UNSUBSCRIBE', 'CANCEL'].includes(optOutText) && fromPhone) {
      await this.optOutCustomerByPhone(fromPhone);
    }

    if (!messageId) {
      return { received: true };
    }

    const recipient = await this.recipientModel.findOne({ providerMessageId: messageId });
    if (!recipient) {
      return { received: true, matched: false };
    }

    if (rawStatus === 'delivered') {
      recipient.status = RecipientDeliveryStatus.DELIVERED;
      recipient.deliveredAt = new Date();
    } else if (rawStatus === 'sent' || rawStatus === 'queued') {
      if (recipient.status !== RecipientDeliveryStatus.DELIVERED) {
        recipient.status = RecipientDeliveryStatus.SENT;
      }
    } else if (rawStatus === 'failed' || rawStatus === 'undelivered') {
      recipient.status = RecipientDeliveryStatus.FAILED;
      recipient.errorMessage =
        payload?.ErrorMessage || payload?.error || `SMS ${rawStatus}`;
    }
    await recipient.save();
    await this.recalculateCampaignCounts(recipient.campaignId.toString());
    this.logger.log(`SMS webhook updated ${messageId} -> ${recipient.status}`);

    return { received: true, matched: true, status: recipient.status };
  }

  private async optOutCustomerByPhone(rawPhone: string) {
    const digits = rawPhone.replace(/\D/g, '');
    const last10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (last10.length < 8) return;

    const customers = await this.customerModel.find();
    for (const c of customers) {
      const cDigits = (c.phone || '').replace(/\D/g, '');
      const cLast10 = cDigits.length > 10 ? cDigits.slice(-10) : cDigits;
      if (cDigits === digits || cLast10 === last10) {
        c.optedOut = true;
        c.marketingConsent = false;
        c.optedOutAt = new Date();
        await c.save();
      }
    }
  }
}
