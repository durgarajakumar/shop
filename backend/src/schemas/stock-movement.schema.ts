import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type StockMovementDocument = HydratedDocument<StockMovement>;

export enum StockMovementType {
  IN = 'IN',
  OUT = 'OUT',
  RETURN = 'RETURN',
  ADJUSTMENT = 'ADJUSTMENT',
}

@Schema({ collection: 'stock_movements' })
export class StockMovement {
  @Prop({ type: Types.ObjectId, ref: 'Product', required: true })
  productId: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(StockMovementType), required: true })
  type: StockMovementType;

  @Prop({ required: true })
  quantity: number;

  @Prop({ default: '' })
  referenceId: string;

  @Prop({ default: '' })
  note: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: false })
  performedBy?: Types.ObjectId;

  @Prop({ default: () => new Date() })
  timestamp: Date;
}

export const StockMovementSchema = SchemaFactory.createForClass(StockMovement);
StockMovementSchema.index({ productId: 1, timestamp: -1 });
