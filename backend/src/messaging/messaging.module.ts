import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Customer, CustomerSchema } from '../schemas/customer.schema';
import { BulkCampaign, BulkCampaignSchema, BulkRecipient, BulkRecipientSchema } from '../schemas/bulk-campaign.schema';
import { MessagingService } from './messaging.service';
import { MessagingController } from './messaging.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Customer.name, schema: CustomerSchema },
      { name: BulkCampaign.name, schema: BulkCampaignSchema },
      { name: BulkRecipient.name, schema: BulkRecipientSchema },
    ]),
  ],
  controllers: [MessagingController],
  providers: [MessagingService],
  exports: [MessagingService],
})
export class MessagingModule {}
