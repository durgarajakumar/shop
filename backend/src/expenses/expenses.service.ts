import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as ExcelJS from 'exceljs';
import { Expense, ExpenseDocument, ExpensePaymentMethod } from '../schemas/expense.schema';
import { Invoice, InvoiceDocument, PaymentMethod } from '../schemas/invoice.schema';
import { CashReconciliation, CashReconciliationDocument } from '../schemas/cash-reconciliation.schema';
import { Setting, SettingDocument } from '../schemas/setting.schema';
import { CashReconciliationDto, CreateExpenseDto, UpdateExpenseDto } from './expenses.dto';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class ExpensesService {
  constructor(
    @InjectModel(Expense.name) private expenseModel: Model<ExpenseDocument>,
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(CashReconciliation.name) private reconModel: Model<CashReconciliationDocument>,
    @InjectModel(Setting.name) private settingModel: Model<SettingDocument>,
  ) {}

  private buildExpenseFilter(params: {
    from?: string;
    to?: string;
    category?: string;
    paymentMethod?: string;
    vendor?: string;
    ids?: string;
  }) {
    const filter: Record<string, any> = {};
    if (params.ids?.trim()) {
      const idList = params.ids
        .split(',')
        .map((id) => id.trim())
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      if (idList.length > 0) filter._id = { $in: idList };
    }
    if (params.category && params.category !== 'ALL') {
      filter.category = params.category;
    }
    if (params.paymentMethod && params.paymentMethod !== 'ALL') {
      filter.paymentMethod = params.paymentMethod;
    }
    if (params.vendor && params.vendor !== 'ALL') {
      filter.vendor = params.vendor;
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
    return filter;
  }

  async findAll(params: {
    from?: string;
    to?: string;
    category?: string;
    paymentMethod?: string;
    vendor?: string;
  }) {
    const filter = this.buildExpenseFilter(params);
    const expenses = await this.expenseModel
      .find(filter)
      .populate('createdBy', 'name')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const total = expenses.reduce((sum, e) => sum + e.amount, 0);
    return { expenses, total: Number(total.toFixed(2)) };
  }

  async getPowerBiDataset() {
    const [expenses, invoices, setting] = await Promise.all([
      this.expenseModel
        .find()
        .populate('createdBy', 'name')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      this.invoiceModel
        .find({ isCancelled: false })
        .select('createdAt grandTotal netAmount items')
        .sort({ createdAt: -1 })
        .lean(),
      this.settingModel.findOne().select('expenseCategories').lean(),
    ]);

    const revenueSeries = invoices.map((inv: any) => {
      const cogs = (inv.items || []).reduce(
        (s: number, it: any) => s + Number(it.qty || 0) * Number(it.purchasePrice || 0),
        0,
      );
      return {
        date: inv.createdAt,
        grandTotal: Number((inv.grandTotal || 0).toFixed(2)),
        netAmount: Number((inv.netAmount || 0).toFixed(2)),
        cogs: Number(cogs.toFixed(2)),
      };
    });

    return {
      expenses,
      revenueSeries,
      categories: setting?.expenseCategories || [],
    };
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
      subcategory: dto.subcategory?.trim() || '',
      vendor: dto.vendor?.trim() || '',
      amount: dto.amount,
      paymentMethod: dto.paymentMethod,
      description: dto.description?.trim() || '',
      receiptUrl: dto.receiptUrl || '',
      createdBy: new Types.ObjectId(actor.userId),
    });
  }

  async update(id: string, dto: UpdateExpenseDto) {
    const existing = await this.expenseModel.findById(id);
    if (!existing) throw new NotFoundException('Expense not found');

    if (dto.date !== undefined) existing.date = new Date(dto.date);
    if (dto.category !== undefined) {
      const catName = dto.category.trim();
      existing.category = catName;
      const setting = await this.settingModel.findOne();
      if (setting && !setting.expenseCategories.includes(catName)) {
        setting.expenseCategories.push(catName);
        await setting.save();
      }
    }
    if (dto.subcategory !== undefined) existing.subcategory = dto.subcategory.trim();
    if (dto.vendor !== undefined) existing.vendor = dto.vendor.trim();
    if (dto.amount !== undefined) existing.amount = dto.amount;
    if (dto.paymentMethod !== undefined) existing.paymentMethod = dto.paymentMethod;
    if (dto.description !== undefined) existing.description = dto.description.trim();
    if (dto.receiptUrl !== undefined) existing.receiptUrl = dto.receiptUrl;

    return existing.save();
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

  async exportPowerBi(
    format: 'xlsx' | 'csv',
    params: {
      from?: string;
      to?: string;
      category?: string;
      paymentMethod?: string;
      vendor?: string;
      ids?: string;
    },
  ): Promise<Buffer> {
    const filter = this.buildExpenseFilter(params);
    const expenses = await this.expenseModel
      .find(filter)
      .populate('createdBy', 'name')
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const rows = expenses.map((e: any) => {
      const d = new Date(e.date);
      const ymd = Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
      const year = Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
      const month = Number.isNaN(d.getTime())
        ? ''
        : d.toLocaleString('en-US', { month: 'long' });
      const paymentLabel =
        e.paymentMethod === 'BANK'
          ? 'Bank Transfer'
          : e.paymentMethod === 'CARD'
          ? 'Card'
          : e.paymentMethod || 'CASH';

      return {
        Date: ymd,
        Year: year,
        Month: month,
        Category: e.category || '',
        Subcategory: e.subcategory || e.vendor || '',
        Payment_Mode: paymentLabel,
        Amount_INR: Number(Number(e.amount || 0).toFixed(2)),
        Notes: e.description || '',
      };
    });

    if (format === 'csv') {
      const headers = ['Date', 'Year', 'Month', 'Category', 'Subcategory', 'Payment_Mode', 'Amount_INR', 'Notes'];
      const esc = (v: any) => {
        const str = String(v ?? '');
        return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
      };
      const lines = [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => esc((r as any)[h])).join(',')),
      ];
      return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Glorry Bibbles Power BI Export';
    const sheet = workbook.addWorksheet('Expenses_PowerBI');
    sheet.columns = [
      { header: 'Date', key: 'Date', width: 14 },
      { header: 'Year', key: 'Year', width: 10 },
      { header: 'Month', key: 'Month', width: 14 },
      { header: 'Category', key: 'Category', width: 20 },
      { header: 'Subcategory', key: 'Subcategory', width: 22 },
      { header: 'Payment_Mode', key: 'Payment_Mode', width: 16 },
      { header: 'Amount_INR', key: 'Amount_INR', width: 16 },
      { header: 'Notes', key: 'Notes', width: 42 },
    ];
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    sheet.addRows(rows);
    sheet.getColumn('Year').numFmt = '0';
    sheet.getColumn('Amount_INR').numFmt = '0.00';

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
