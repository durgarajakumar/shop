import { IsArray, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCustomerDto {
  @IsString()
  @MinLength(2)
  name: string;

  @IsString()
  @MinLength(5)
  phone: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  dateOfBirth?: string;

  @IsOptional()
  marketingConsent?: boolean;

  @IsOptional()
  optedOut?: boolean;

  @IsOptional()
  whatsappOptIn?: boolean;

  @IsOptional()
  smsOptIn?: boolean;
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  dateOfBirth?: string;

  @IsOptional()
  marketingConsent?: boolean;

  @IsOptional()
  optedOut?: boolean;

  @IsOptional()
  whatsappOptIn?: boolean;

  @IsOptional()
  smsOptIn?: boolean;
}

export class CollectDueDto {
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amount: number;

  @IsOptional()
  @IsString()
  note?: string;
}

export class BroadcastOfferDto {
  @IsString()
  @MinLength(2)
  title: string;

  @IsString()
  @MinLength(2)
  discount: string;

  @IsOptional()
  @IsString()
  validTill?: string;

  @IsOptional()
  @IsString()
  customNote?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  customerIds?: string[];
}

export class SendBirthdayWishDto {
  @IsString()
  @MinLength(2)
  message: string;

  @IsOptional()
  @IsString()
  channel?: 'WHATSAPP_WEB' | 'CLOUD_API';
}
