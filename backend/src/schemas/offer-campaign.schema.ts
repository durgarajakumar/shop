import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type OfferCampaignDocument = HydratedDocument<OfferCampaign>;

@Schema({ collection: 'offer_campaigns', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class OfferCampaign {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true, trim: true })
  discount: string;

  @Prop({ default: '' })
  validTill: string;

  @Prop({ default: '' })
  customNote: string;

  @Prop({ default: 'WHATSAPP_WEB' })
  mode: string;

  @Prop({ default: 0 })
  totalTargets: number;

  @Prop({ default: 0 })
  sentCount: number;

  @Prop({ default: 0 })
  failedCount: number;

  @Prop({
    type: [
      {
        customerId: String,
        name: String,
        phone: String,
        status: String,
        error: String,
      },
    ],
    default: [],
  })
  results: { customerId: string; name: string; phone: string; status: string; error?: string }[];

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  createdBy?: Types.ObjectId;

  createdAt?: Date;
}

export const OfferCampaignSchema = SchemaFactory.createForClass(OfferCampaign);
OfferCampaignSchema.index({ createdAt: -1 });
