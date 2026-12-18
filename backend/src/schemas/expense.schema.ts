import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ExpenseDocument = HydratedDocument<Expense>;

export enum ExpensePaymentMethod {
  CASH = 'CASH',
  UPI = 'UPI',
  BANK = 'BANK',
  CARD = 'CARD',
}

@Schema({ collection: 'expenses', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class Expense {
  @Prop({ required: true })
  date: Date;

  @Prop({ required: true, trim: true })
  category: string;

  @Prop({ default: '', trim: true })
  subcategory: string;

  @Prop({ default: '', trim: true })
  vendor: string;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ type: String, enum: Object.values(ExpensePaymentMethod), default: ExpensePaymentMethod.CASH })
  paymentMethod: ExpensePaymentMethod;

  @Prop({ default: '', trim: true })
  description: string;

  @Prop({ default: '' })
  receiptUrl: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  createdBy?: Types.ObjectId;

  createdAt?: Date;
}

export const ExpenseSchema = SchemaFactory.createForClass(Expense);
ExpenseSchema.index({ date: -1, category: 1 });
