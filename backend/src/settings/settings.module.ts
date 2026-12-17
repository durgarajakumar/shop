import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Setting,
  SettingSchema,
  Category,
  CategorySchema,
  Supplier,
  SupplierSchema,
  Product,
  ProductSchema,
  StockMovement,
  StockMovementSchema,
  Customer,
  CustomerSchema,
  Invoice,
  InvoiceSchema,
  Expense,
  ExpenseSchema,
  CashReconciliation,
  CashReconciliationSchema,
} from '../schemas';
import { SettingsService } from './settings.service';
import { SettingsController } from './settings.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Setting.name, schema: SettingSchema },
      { name: Category.name, schema: CategorySchema },
      { name: Supplier.name, schema: SupplierSchema },
      { name: Product.name, schema: ProductSchema },
      { name: StockMovement.name, schema: StockMovementSchema },
      { name: Customer.name, schema: CustomerSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: Expense.name, schema: ExpenseSchema },
      { name: CashReconciliation.name, schema: CashReconciliationSchema },
    ]),
  ],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
