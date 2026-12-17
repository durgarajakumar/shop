import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Expense, ExpenseDocument, ExpensePaymentMethod } from '../schemas/expense.schema';
import { Invoice, InvoiceDocument, PaymentMethod } from '../schemas/invoice.schema';
import { CashReconciliation, CashReconciliationDocument } from '../schemas/cash-reconciliation.schema';
import { Setting, SettingDocument } from '../schemas/setting.schema';
import { CashReconciliationDto, CreateExpenseDto } from './expenses.dto';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class ExpensesService {
  constructor(
    @InjectModel(Expense.name) private expenseModel: Model<ExpenseDocument>,
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(CashReconciliation.name) private reconModel: Model<CashReconciliationDocument>,
    @InjectModel(Setting.name) private settingModel: Model<SettingDocument>,
  ) {}

  async findAll(params: { from?: string; to?: string; category?: string }) {
    const filter: Record<string, any> = {};
    if (params.category && params.category !== 'ALL') {
      filter.category = params.category;
    }
    if (params.from || params.to) {
      filter.date = {};
      if (params.from) filter.date.$gte = new Date(params.from);
      if (params.to) {
        const end = new Date(params.to);
        end.setHours(23, 59, 59, 999);
        filter.date.$lte = end;
      }
    }

    const expenses = await this.expenseModel
      .find(filter)
      .populate('createdBy', 'name')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const total = expenses.reduce((sum, e) => sum + e.amount, 0);
    return { expenses, total: Number(total.toFixed(2)) };
  }

  async create(dto: CreateExpenseDto, actor: AuthUser) {
    // Automatically add custom category to settings if new
    const catName = dto.category.trim();
    const setting = await this.settingModel.findOne();
    if (setting && !setting.expenseCategories.includes(catName)) {
      setting.expenseCategories.push(catName);
      await setting.save();
    }

    return this.expenseModel.create({
      date: new Date(dto.date),
      category: catName,
      amount: dto.amount,
      paymentMethod: dto.paymentMethod,
      description: dto.description?.trim() || '',
      receiptUrl: dto.receiptUrl || '',
      createdBy: new Types.ObjectId(actor.userId),
    });
  }

  async remove(id: string) {
    const deleted = await this.expenseModel.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundException('Expense not found');
    return { deleted: true, id };
  }

  async getDailyCashSummary(dateStr: string) {
    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(`${dateStr}T23:59:59.999Z`);

    const [invoices, cashExpenses, history] = await Promise.all([
      this.invoiceModel
        .find({
          isCancelled: false,
          createdAt: { $gte: start, $lte: end },
        })
        .lean(),
      this.expenseModel
        .find({
          paymentMethod: ExpensePaymentMethod.CASH,
          date: { $gte: start, $lte: end },
        })
        .lean(),
      this.reconModel.find().sort({ date: -1 }).limit(15).populate('closedBy', 'name').lean(),
    ]);

    const cashSales = invoices.reduce((sum, inv) => {
      if (inv.paymentMethod === PaymentMethod.CASH) return sum + inv.amountPaid;
      if (inv.paymentMethod === PaymentMethod.SPLIT) return sum + (inv.paymentDetails?.cash || 0);
      return sum;
    }, 0);

    const totalCashExpenses = cashExpenses.reduce((sum, e) => sum + e.amount, 0);

    return {
      date: dateStr,
      cashSales: Number(cashSales.toFixed(2)),
      cashExpenses: Number(totalCashExpenses.toFixed(2)),
      history,
    };
  }

  async saveCashReconciliation(dto: CashReconciliationDto, actor: AuthUser) {
    const summary = await this.getDailyCashSummary(dto.date);
    const expectedClosingCash = Number(
      (dto.openingCash + summary.cashSales - summary.cashExpenses).toFixed(2),
    );
    const variance = Number((dto.actualClosingCash - expectedClosingCash).toFixed(2));

    return this.reconModel.create({
      date: dto.date,
      openingCash: dto.openingCash,
      cashSales: summary.cashSales,
      cashExpenses: summary.cashExpenses,
      expectedClosingCash,
      actualClosingCash: dto.actualClosingCash,
      variance,
      note: dto.note || '',
      closedBy: new Types.ObjectId(actor.userId),
    });
  }
}
