import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

export enum UserRole {
  ADMIN = 'ADMIN',
  STAFF = 'STAFF',
  AUDITOR = 'AUDITOR',
}

@Schema({ collection: 'users', timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ type: String, enum: Object.values(UserRole), default: UserRole.STAFF })
  role: UserRole;

  @Prop({ default: '', trim: true })
  phone: string;

  @Prop({ default: '', trim: true })
  dateOfBirth: string;

  @Prop({ type: Number, default: null })
  birthdayWishedYear: number | null;

  @Prop({ default: '', trim: true })
  birthdayWishedDate: string;

  @Prop({ type: Date, default: null })
  birthdayWishedAt: Date | null;

  @Prop({ default: true })
  isActive: boolean;

  createdAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
