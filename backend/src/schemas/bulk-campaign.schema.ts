import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type BulkCampaignDocument = HydratedDocument<BulkCampaign>;
export type BulkRecipientDocument = HydratedDocument<BulkRecipient>;

export enum MessagingChannel {
  WHATSAPP_WEB = 'WHATSAPP_WEB',
  WHATSAPP = 'WHATSAPP',
  SMS = 'SMS',
  BOTH = 'BOTH',
}

export enum CampaignStatus {
  QUEUED = 'QUEUED',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  COMPLETED_WITH_ERRORS = 'COMPLETED_WITH_ERRORS',
}

export enum RecipientDeliveryStatus {
  PENDING = 'PENDING',
  OPENED = 'OPENED',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  FAILED = 'FAILED',
}

@Schema({ collection: 'bulk_campaigns', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class BulkCampaign {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true, trim: true })
  message: string;

  @Prop({ type: String, enum: Object.values(MessagingChannel), required: true })
  channel: MessagingChannel;

  @Prop({ default: 'TEMPLATE' })
  whatsappMode: 'TEMPLATE' | 'TEXT';

  @Prop({ default: '' })
  templateName: string;

  @Prop({ default: 'en' })
  templateLanguage: string;

  @Prop({ type: String, enum: Object.values(CampaignStatus), default: CampaignStatus.QUEUED })
  status: CampaignStatus;

  @Prop({ default: 0 })
  totalRegisteredCustomers: number;

  @Prop({ default: 0 })
  eligibleCustomers: number;

  @Prop({ default: 0 })
  totalJobs: number;

  @Prop({ default: 0 })
  pendingCount: number;

  @Prop({ default: 0 })
  openedCount: number;

  @Prop({ default: 0 })
  sentCount: number;

  @Prop({ default: 0 })
  deliveredCount: number;

  @Prop({ default: 0 })
  failedCount: number;

  @Prop({ type: Date, default: null })
  startedAt: Date | null;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  createdBy?: Types.ObjectId;

  @Prop({ default: '' })
  createdByName: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const BulkCampaignSchema = SchemaFactory.createForClass(BulkCampaign);
BulkCampaignSchema.index({ createdAt: -1 });

@Schema({ collection: 'bulk_recipients', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class BulkRecipient {
  @Prop({ type: Types.ObjectId, ref: 'BulkCampaign', required: true, index: true })
  campaignId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: true })
  customerId: Types.ObjectId;

  @Prop({ required: true })
  customerName: string;

  @Prop({ required: true })
  phone: string;

  @Prop({ required: true })
  normalizedPhone: string;

  @Prop({ type: String, enum: ['WHATSAPP_WEB', 'WHATSAPP', 'SMS'], required: true })
  channel: 'WHATSAPP_WEB' | 'WHATSAPP' | 'SMS';

  @Prop({ default: '' })
  waUrl: string;

  @Prop({
    type: String,
    enum: Object.values(RecipientDeliveryStatus),
    default: RecipientDeliveryStatus.PENDING,
    index: true,
  })
  status: RecipientDeliveryStatus;

  @Prop({ default: '', index: true })
  providerMessageId: string;

  @Prop({ default: '' })
  errorMessage: string;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ type: Date, default: null })
  openedAt: Date | null;

  @Prop({ type: Date, default: null })
  sentAt: Date | null;

  @Prop({ type: Date, default: null })
  deliveredAt: Date | null;
}

export const BulkRecipientSchema = SchemaFactory.createForClass(BulkRecipient);
BulkRecipientSchema.index({ campaignId: 1, status: 1 });
