import { IsArray, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { MessagingChannel, RecipientDeliveryStatus } from '../schemas/bulk-campaign.schema';

export class CreateBulkCampaignDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsString()
  @MinLength(3)
  message: string;

  @IsEnum(MessagingChannel)
  channel: MessagingChannel;

  @IsOptional()
  @IsEnum(['TEMPLATE', 'TEXT'])
  whatsappMode?: 'TEMPLATE' | 'TEXT';

  @IsOptional()
  @IsString()
  templateName?: string;

  @IsOptional()
  @IsString()
  templateLanguage?: string;
}

export class UpdateBatchRecipientStatusDto {
  @IsArray()
  @IsString({ each: true })
  recipientIds: string[];

  @IsEnum(RecipientDeliveryStatus)
  status: RecipientDeliveryStatus;

  @IsOptional()
  @IsString()
  errorMessage?: string;
}
