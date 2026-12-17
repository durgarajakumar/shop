import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SettingDocument = HydratedDocument<Setting>;

@Schema({ collection: 'settings', timestamps: true })
export class Setting {
  @Prop({ default: 'Glorry Bibbles' })
  shopName: string;

  @Prop({ default: '42 Cathedral Road, Anna Salai, Chennai, Tamil Nadu 600002' })
  address: string;

  @Prop({ default: '+91 98400 12345' })
  phone: string;

  @Prop({ default: '33AABCG1234F1Z5' })
  gstin: string;

  @Prop({ default: 'glorrybibbles@okicici' })
  upiId: string;

  @Prop({ default: '' })
  logoUrl: string;

  @Prop({ default: 'GB-INV' })
  invoicePrefix: string;

  @Prop({ default: 18, min: 0, max: 28 })
  defaultGstRate: number;

  @Prop({ default: '#0F172A' })
  primaryColor: string;

  @Prop({ default: '#0D9488' })
  accentColor: string;

  @Prop({ default: '#F8FAFC' })
  backgroundColor: string;

  @Prop({
    type: [String],
    default: ['Purchase', 'Salary', 'Rent', 'Electricity', 'Transport', 'Maintenance', 'Other'],
  })
  expenseCategories: string[];

  @Prop({ default: 'auditor@glorrybibbles.com' })
  auditorEmail: string;

  @Prop({ default: '+919840012345' })
  auditorWhatsapp: string;

  @Prop({ enum: ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY'], default: 'WEEKLY' })
  reportSchedule: string;

  @Prop({ type: Date, default: null })
  lastReportDispatchedAt: Date | null;
}

export const SettingSchema = SchemaFactory.createForClass(Setting);
