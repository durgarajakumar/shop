import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Expense, ExpenseSchema } from '../schemas/expense.schema';
import { Invoice, InvoiceSchema } from '../schemas/invoice.schema';
import { CashReconciliation, CashReconciliationSchema } from '../schemas/cash-reconciliation.schema';
import { Setting, SettingSchema } from '../schemas/setting.schema';
import { ExpensesService } from './expenses.service';
import { ExpensesController } from './expenses.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Expense.name, schema: ExpenseSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: CashReconciliation.name, schema: CashReconciliationSchema },
      { name: Setting.name, schema: SettingSchema },
    ]),
  ],
  controllers: [ExpensesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
