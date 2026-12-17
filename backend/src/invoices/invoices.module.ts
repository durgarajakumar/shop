import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Invoice, InvoiceSchema } from '../schemas/invoice.schema';
import { Product, ProductSchema } from '../schemas/product.schema';
import { Customer, CustomerSchema } from '../schemas/customer.schema';
import { StockMovement, StockMovementSchema } from '../schemas/stock-movement.schema';
import { Setting, SettingSchema } from '../schemas/setting.schema';
import { InvoicesService } from './invoices.service';
import { InvoicesController } from './invoices.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Invoice.name, schema: InvoiceSchema },
      { name: Product.name, schema: ProductSchema },
      { name: Customer.name, schema: CustomerSchema },
      { name: StockMovement.name, schema: StockMovementSchema },
      { name: Setting.name, schema: SettingSchema },
    ]),
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
