import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CashReconciliationDocument = HydratedDocument<CashReconciliation>;

@Schema({ collection: 'cash_reconciliations', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class CashReconciliation {
  @Prop({ required: true })
  date: string; // YYYY-MM-DD

  @Prop({ required: true, min: 0 })
  openingCash: number;

  @Prop({ required: true, min: 0 })
  cashSales: number;

  @Prop({ required: true, min: 0 })
  cashExpenses: number;

  @Prop({ required: true })
  expectedClosingCash: number;

  @Prop({ required: true, min: 0 })
  actualClosingCash: number;

  @Prop({ required: true })
  variance: number;

  @Prop({ default: '' })
  note: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  closedBy?: Types.ObjectId;

  createdAt?: Date;
}

export const CashReconciliationSchema = SchemaFactory.createForClass(CashReconciliation);
CashReconciliationSchema.index({ date: -1 });
