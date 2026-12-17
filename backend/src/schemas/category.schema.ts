import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CategoryDocument = HydratedDocument<Category>;

@Schema({ collection: 'categories', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class Category {
  @Prop({ required: true, unique: true, trim: true })
  name: string;

  @Prop({ default: '', trim: true })
  description: string;

  @Prop({ default: true })
  isActive: boolean;

  createdAt?: Date;
}

export const CategorySchema = SchemaFactory.createForClass(Category);
