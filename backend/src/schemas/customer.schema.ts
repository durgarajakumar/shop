import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CustomerDocument = HydratedDocument<Customer>;

@Schema({ collection: 'customers', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class Customer {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  phone: string;

  @Prop({ default: '', trim: true })
  email: string;

  @Prop({ default: '', trim: true })
  address: string;

  @Prop({ default: '', trim: true })
  dateOfBirth: string; // Format: YYYY-MM-DD

  @Prop({ type: Number, default: null })
  birthdayWishedYear: number | null;

  @Prop({ default: '', trim: true })
  birthdayWishedDate: string;

  @Prop({ type: Date, default: null })
  birthdayWishedAt: Date | null;

  @Prop({ default: true })
  marketingConsent: boolean;

  @Prop({ default: false })
  optedOut: boolean;

  @Prop({ type: Date, default: null })
  optedOutAt: Date | null;

  @Prop({ default: true })
  whatsappOptIn: boolean;

  @Prop({ default: true })
  smsOptIn: boolean;

  @Prop({ default: 0, min: 0 })
  totalDueBalance: number;

  createdAt?: Date;
}

export const CustomerSchema = SchemaFactory.createForClass(Customer);
CustomerSchema.index({ phone: 1 });
