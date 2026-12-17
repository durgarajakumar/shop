import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type InvoiceDocument = HydratedDocument<Invoice>;

export enum OfferType {
  NONE = 'NONE',
  FLAT = 'FLAT',
  PERCENTAGE = 'PERCENTAGE',
}

export enum PaymentMethod {
  CASH = 'CASH',
  UPI = 'UPI',
  CARD = 'CARD',
  SPLIT = 'SPLIT',
}

export enum PaymentStatus {
  PAID = 'PAID',
  PARTIAL = 'PARTIAL',
  UNPAID = 'UNPAID',
}

@Schema({ _id: false })
export class InvoiceItem {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ required: true })
  name: string;

  @Prop({ default: '' })
  sku: string;

  @Prop({ required: true, min: 1 })
  qty: number;

  @Prop({ required: true, min: 0 })
  unitPrice: number;

  @Prop({ required: true, min: 0, default: 0 })
  purchasePrice: number;

  @Prop({ required: true, min: 0 })
  lineTotal: number;

  @Prop({ default: '' })
  imageUrl: string;
}

export const InvoiceItemSchema = SchemaFactory.createForClass(InvoiceItem);

@Schema({ collection: 'invoices', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class Invoice {
  @Prop({ required: true, unique: true })
  invoiceNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'Customer', required: false })
  customerId?: Types.ObjectId;

  @Prop({ default: 'Walk-in Customer' })
  customerName: string;

  @Prop({ default: '' })
  customerPhone: string;

  @Prop({ type: [InvoiceItemSchema], required: true })
  items: InvoiceItem[];

  @Prop({ required: true, min: 0 })
  subtotal: number;

  @Prop({ type: String, enum: Object.values(OfferType), default: OfferType.NONE })
  offerType: OfferType;

  @Prop({ default: 0, min: 0 })
  offerValue: number;

  @Prop({ default: 0, min: 0 })
  discountAmount: number;

  @Prop({ default: true })
  gstApplied: boolean;

  @Prop({ default: 18, min: 0 })
  gstRate: number;

  @Prop({ required: true, min: 0 })
  netAmount: number;

  @Prop({ required: true, min: 0 })
  cgst: number;

  @Prop({ required: true, min: 0 })
  sgst: number;

  @Prop({ required: true, min: 0 })
  totalGst: number;

  @Prop({ required: true, min: 0 })
  grandTotal: number;

  @Prop({ required: true, min: 0 })
  amountPaid: number;

  @Prop({ required: true, min: 0 })
  balanceAmount: number;

  @Prop({ type: String, enum: Object.values(PaymentMethod), default: PaymentMethod.CASH })
  paymentMethod: PaymentMethod;

  @Prop({
    type: {
      cash: { type: Number, default: 0 },
      upi: { type: Number, default: 0 },
      card: { type: Number, default: 0 },
    },
    default: { cash: 0, upi: 0, card: 0 },
  })
  paymentDetails: { cash: number; upi: number; card: number };

  @Prop({ type: String, enum: Object.values(PaymentStatus), default: PaymentStatus.PAID })
  paymentStatus: PaymentStatus;

  @Prop({ default: '' })
  pdfUrl: string;

  @Prop({ default: false })
  isCancelled: boolean;

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  createdBy?: Types.ObjectId;

  createdAt?: Date;
}

export const InvoiceSchema = SchemaFactory.createForClass(Invoice);
InvoiceSchema.index({ createdAt: -1 });
