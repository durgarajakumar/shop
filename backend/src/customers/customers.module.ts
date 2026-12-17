import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Customer, CustomerSchema } from '../schemas/customer.schema';
import { Invoice, InvoiceSchema } from '../schemas/invoice.schema';
import { OfferCampaign, OfferCampaignSchema } from '../schemas/offer-campaign.schema';
import { Setting, SettingSchema } from '../schemas/setting.schema';
import { CustomersService } from './customers.service';
import { CustomersController } from './customers.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Customer.name, schema: CustomerSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: OfferCampaign.name, schema: OfferCampaignSchema },
      { name: Setting.name, schema: SettingSchema },
    ]),
  ],
  controllers: [CustomersController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
