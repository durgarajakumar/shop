import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SupplierDocument = HydratedDocument<Supplier>;

@Schema({ collection: 'suppliers', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class Supplier {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  phone: string;

  @Prop({ default: '', trim: true })
  email: string;

  @Prop({ default: '', trim: true })
  address: string;

  @Prop({ default: '', trim: true })
  gstin: string;

  createdAt?: Date;
}

export const SupplierSchema = SchemaFactory.createForClass(Supplier);
