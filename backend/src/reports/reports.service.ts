import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import PDFDocument from 'pdfkit';
import * as ExcelJS from 'exceljs';
import { Invoice, InvoiceDocument } from '../schemas/invoice.schema';
import { Product, ProductDocument } from '../schemas/product.schema';
import { Expense, ExpenseDocument } from '../schemas/expense.schema';
import { Category, CategoryDocument } from '../schemas/category.schema';
import { Setting, SettingDocument } from '../schemas/setting.schema';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(Expense.name) private expenseModel: Model<ExpenseDocument>,
    @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    @InjectModel(Setting.name) private settingModel: Model<SettingDocument>,
    private auditService: AuditService,
  ) {}

  async getDashboard(period: 'weekly' | 'monthly' = 'weekly') {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [invoices, products, expenses, categories] = await Promise.all([
      this.invoiceModel.find({ isCancelled: false }).sort({ createdAt: -1 }).lean(),
      this.productModel.find({ isArchived: false }).populate('categoryId', 'name').sort({ createdAt: -1 }).lean(),
      this.expenseModel.find().sort({ date: -1 }).lean(),
      this.categoryModel.find({ isActive: true }).lean(),
    ]);

    const totalSales = round2(invoices.reduce((s, i) => s + i.grandTotal, 0));
    const todayRevenue = round2(
      invoices
        .filter((i) => i.createdAt && new Date(i.createdAt) >= todayStart)
        .reduce((s, i) => s + i.grandTotal, 0),
    );

    const totalProducts = products.length;
    const totalStockValue = round2(
      products.reduce((s, p) => s + p.stockQty * p.purchasePrice, 0),
    );
    const totalExpenses = round2(expenses.reduce((s, e) => s + e.amount, 0));

    const netSalesExclTax = invoices.reduce((s, i) => s + i.netAmount, 0);
    const cogs = invoices.reduce(
      (s, i) =>
        s +
        i.items.reduce((is, item) => is + item.qty * (item.purchasePrice || 0), 0),
      0,
    );
    const estimatedProfit = round2(netSalesExclTax - cogs - totalExpenses);

    // Trend chart buckets
    const trend: { label: string; sales: number; expenses: number }[] = [];
    if (period === 'monthly') {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const nextD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
        const sales = round2(
          invoices
            .filter((inv) => inv.createdAt && new Date(inv.createdAt) >= d && new Date(inv.createdAt) < nextD)
            .reduce((s, inv) => s + inv.grandTotal, 0),
        );
        const exp = round2(
          expenses
            .filter((e) => new Date(e.date) >= d && new Date(e.date) < nextD)
            .reduce((s, e) => s + e.amount, 0),
        );
        trend.push({ label, sales, expenses: exp });
      }
    } else {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const nextD = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
        const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        const sales = round2(
          invoices
            .filter((inv) => inv.createdAt && new Date(inv.createdAt) >= d && new Date(inv.createdAt) < nextD)
            .reduce((s, inv) => s + inv.grandTotal, 0),
        );
        const exp = round2(
          expenses
            .filter((e) => new Date(e.date) >= d && new Date(e.date) < nextD)
            .reduce((s, e) => s + e.amount, 0),
        );
        trend.push({ label, sales, expenses: exp });
      }
    }

    const lowStockAlerts = products
      .filter((p) => p.stockQty <= p.reorderLevel)
      .sort((a, b) => a.stockQty - b.stockQty)
      .slice(0, 8);

    const categoryStats = categories.map((c) => {
      const count = products.filter(
        (p: any) => p.categoryId && p.categoryId._id?.toString() === c._id.toString(),
      ).length;
      return { _id: c._id, name: c.name, count };
    });

    return {
      kpis: {
        totalSales,
        todayRevenue,
        totalProducts,
        totalStockValue,
        totalExpenses,
        estimatedProfit,
      },
      trend,
      recentInvoices: invoices.slice(0, 6),
      recentProducts: products.slice(0, 8),
      lowStockAlerts,
      recentExpenses: expenses.slice(0, 5),
      categoryStats,
    };
  }

  async getAuditorSummary(from?: string, to?: string) {
    const invFilter: Record<string, any> = { isCancelled: false };
    const expFilter: Record<string, any> = {};

    if (from || to) {
      invFilter.createdAt = {};
      expFilter.date = {};
      if (from) {
        const start = new Date(from);
        invFilter.createdAt.$gte = start;
        expFilter.date.$gte = start;
      }
      if (to) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        invFilter.createdAt.$lte = end;
        expFilter.date.$lte = end;
      }
    }

    const [invoices, expenses, products, setting] = await Promise.all([
      this.invoiceModel.find(invFilter).sort({ createdAt: -1 }).lean(),
      this.expenseModel.find(expFilter).sort({ date: -1 }).lean(),
      this.productModel.find({ isArchived: false }).populate('categoryId', 'name').lean(),
      this.settingModel.findOne().lean(),
    ]);

    const grossSales = round2(invoices.reduce((s, i) => s + i.subtotal, 0));
    const totalDiscounts = round2(invoices.reduce((s, i) => s + i.discountAmount, 0));
    const netSalesInclTax = round2(invoices.reduce((s, i) => s + i.grandTotal, 0));
    const netSalesExclTax = round2(invoices.reduce((s, i) => s + i.netAmount, 0));
    const totalGstCollected = round2(invoices.reduce((s, i) => s + i.totalGst, 0));
    const totalCgst = round2(invoices.reduce((s, i) => s + i.cgst, 0));
    const totalSgst = round2(invoices.reduce((s, i) => s + i.sgst, 0));

    const cogs = round2(
      invoices.reduce(
        (s, i) =>
          s + i.items.reduce((is, item) => is + item.qty * (item.purchasePrice || 0), 0),
        0,
      ),
    );
    const grossProfit = round2(netSalesExclTax - cogs);
    const totalOperatingExpenses = round2(expenses.reduce((s, e) => s + e.amount, 0));
    const operatingProfit = round2(grossProfit - totalOperatingExpenses);

    const paymentBreakdown = { CASH: 0, UPI: 0, CARD: 0, SPLIT: 0 };
    for (const inv of invoices) {
      paymentBreakdown[inv.paymentMethod] = round2(
        (paymentBreakdown[inv.paymentMethod] || 0) + inv.amountPaid,
      );
    }

    const expenseByCategory: Record<string, number> = {};
    for (const exp of expenses) {
      expenseByCategory[exp.category] = round2(
        (expenseByCategory[exp.category] || 0) + exp.amount,
      );
    }

    const stockValuation = products.map((p: any) => ({
      _id: p._id,
      name: p.name,
      sku: p.sku,
      category: p.categoryId?.name || 'Uncategorized',
      stockQty: p.stockQty,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      totalCostValue: round2(p.stockQty * p.purchasePrice),
      totalRetailValue: round2(p.stockQty * p.sellingPrice),
    }));

    const totalStockCostValue = round2(
      stockValuation.reduce((s, item) => s + item.totalCostValue, 0),
    );

    return {
      period: { from: from || 'All Time', to: to || 'Present' },
      shop: setting,
      salesReport: {
        invoiceCount: invoices.length,
        grossSales,
        totalDiscounts,
        netSalesInclTax,
        netSalesExclTax,
        totalGstCollected,
        totalCgst,
        totalSgst,
        paymentBreakdown,
      },
      pnl: {
        netSalesExclTax,
        cogs,
        grossProfit,
        totalOperatingExpenses,
        operatingProfit,
        expenseByCategory,
      },
      stockSummary: {
        skuCount: stockValuation.length,
        totalUnits: stockValuation.reduce((s, item) => s + item.stockQty, 0),
        totalStockCostValue,
      },
      invoices,
      expenses,
      stockValuation,
    };
  }

  async generateReportPdf(from?: string, to?: string): Promise<Buffer> {
    const data = await this.getAuditorSummary(from, to);

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.rect(0, 0, doc.page.width, 85).fill('#0F172A');
      doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold')
        .text(`${data.shop?.shopName || 'Glorry Bibbles'} — Auditor Financial Report`, 40, 24);
      doc.fontSize(9).font('Helvetica').fillColor('#CBD5E1')
        .text(`Period: ${data.period.from} to ${data.period.to} | GSTIN: ${data.shop?.gstin || 'N/A'}`, 40, 50)
        .text(`Generated: ${new Date().toLocaleString('en-IN')}`, 40, 64);

      let y = 105;
      const sectionTitle = (title: string) => {
        doc.fillColor('#0D9488').fontSize(12).font('Helvetica-Bold').text(title, 40, y);
        y += 18;
        doc.moveTo(40, y - 4).lineTo(555, y - 4).strokeColor('#CBD5E1').stroke();
      };
      const kv = (label: string, value: string, bold = false) => {
        doc.fillColor('#0F172A').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10)
          .text(label, 48, y)
          .text(value, 360, y, { width: 190, align: 'right' });
        y += 18;
      };

      sectionTitle('1. Sales & GST Summary');
      kv('Total Invoices:', String(data.salesReport.invoiceCount));
      kv('Gross Sales (incl. discounts):', `Rs. ${data.salesReport.grossSales.toFixed(2)}`);
      kv('Total Discounts:', `- Rs. ${data.salesReport.totalDiscounts.toFixed(2)}`);
      kv('Net Sales (incl. GST):', `Rs. ${data.salesReport.netSalesInclTax.toFixed(2)}`, true);
      kv('Net Taxable Value (excl. GST):', `Rs. ${data.salesReport.netSalesExclTax.toFixed(2)}`);
      kv('CGST Collected:', `Rs. ${data.salesReport.totalCgst.toFixed(2)}`);
      kv('SGST Collected:', `Rs. ${data.salesReport.totalSgst.toFixed(2)}`);
      kv('Total GST Collected:', `Rs. ${data.salesReport.totalGstCollected.toFixed(2)}`, true);

      y += 10;
      sectionTitle('2. Profit & Loss (P&L) Statement');
      kv('Net Sales (excl. Tax):', `Rs. ${data.pnl.netSalesExclTax.toFixed(2)}`);
      kv('Cost of Goods Sold (COGS):', `- Rs. ${data.pnl.cogs.toFixed(2)}`);
      kv('Gross Profit:', `Rs. ${data.pnl.grossProfit.toFixed(2)}`, true);
      kv('Total Operating Expenses:', `- Rs. ${data.pnl.totalOperatingExpenses.toFixed(2)}`);
      kv('Estimated Operating Profit:', `Rs. ${data.pnl.operatingProfit.toFixed(2)}`, true);

      y += 10;
      sectionTitle('3. Stock Valuation Summary');
      kv('Active SKUs:', String(data.stockSummary.skuCount));
      kv('Total Units in Stock:', String(data.stockSummary.totalUnits));
      kv('Total Stock Cost Valuation:', `Rs. ${data.stockSummary.totalStockCostValue.toFixed(2)}`, true);

      doc.end();
    });
  }

  async generateReportExcel(from?: string, to?: string): Promise<Buffer> {
    const data = await this.getAuditorSummary(from, to);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Glorry Bibbles Shop Management System';

    // Sheet 1: P&L Summary
    const summarySheet = workbook.addWorksheet('Summary & P&L');
    summarySheet.columns = [
      { header: 'Metric', key: 'metric', width: 35 },
      { header: 'Amount (INR / Count)', key: 'value', width: 25 },
    ];
    summarySheet.addRows([
      { metric: 'Shop Name', value: data.shop?.shopName || 'Glorry Bibbles' },
      { metric: 'Period', value: `${data.period.from} to ${data.period.to}` },
      { metric: 'Total Invoices', value: data.salesReport.invoiceCount },
      { metric: 'Gross Sales', value: data.salesReport.grossSales },
      { metric: 'Total Discounts', value: data.salesReport.totalDiscounts },
      { metric: 'Net Sales (Incl. GST)', value: data.salesReport.netSalesInclTax },
      { metric: 'Net Taxable Sales (Excl. GST)', value: data.salesReport.netSalesExclTax },
      { metric: 'Total GST Collected', value: data.salesReport.totalGstCollected },
      { metric: 'COGS', value: data.pnl.cogs },
      { metric: 'Gross Profit', value: data.pnl.grossProfit },
      { metric: 'Total Operating Expenses', value: data.pnl.totalOperatingExpenses },
      { metric: 'Operating Profit', value: data.pnl.operatingProfit },
      { metric: 'Current Stock Cost Valuation', value: data.stockSummary.totalStockCostValue },
    ]);

    // Sheet 2: Billing Transaction Register
    const invSheet = workbook.addWorksheet('Billing Register');
    invSheet.columns = [
      { header: 'Invoice #', key: 'invoiceNumber', width: 22 },
      { header: 'Date', key: 'date', width: 16 },
      { header: 'Customer', key: 'customerName', width: 24 },
      { header: 'Subtotal', key: 'subtotal', width: 14 },
      { header: 'Discount', key: 'discountAmount', width: 14 },
      { header: 'Net Taxable', key: 'netAmount', width: 14 },
      { header: 'Total GST', key: 'totalGst', width: 14 },
      { header: 'Grand Total', key: 'grandTotal', width: 14 },
      { header: 'Paid', key: 'amountPaid', width: 14 },
      { header: 'Balance', key: 'balanceAmount', width: 14 },
      { header: 'Method', key: 'paymentMethod', width: 12 },
      { header: 'Status', key: 'paymentStatus', width: 12 },
    ];
    data.invoices.forEach((inv: any) => {
      invSheet.addRow({
        invoiceNumber: inv.invoiceNumber,
        date: inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('en-IN') : '',
        customerName: inv.customerName,
        subtotal: inv.subtotal,
        discountAmount: inv.discountAmount,
        netAmount: inv.netAmount,
        totalGst: inv.totalGst,
        grandTotal: inv.grandTotal,
        amountPaid: inv.amountPaid,
        balanceAmount: inv.balanceAmount,
        paymentMethod: inv.paymentMethod,
        paymentStatus: inv.paymentStatus,
      });
    });

    // Sheet 3: Expenses
    const expSheet = workbook.addWorksheet('Expenses');
    expSheet.columns = [
      { header: 'Date', key: 'date', width: 16 },
      { header: 'Category', key: 'category', width: 18 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'Payment Method', key: 'paymentMethod', width: 16 },
      { header: 'Description', key: 'description', width: 40 },
    ];
    data.expenses.forEach((e: any) => {
      expSheet.addRow({
        date: new Date(e.date).toLocaleDateString('en-IN'),
        category: e.category,
        amount: e.amount,
        paymentMethod: e.paymentMethod,
        description: e.description,
      });
    });

    // Sheet 4: Stock Valuation
    const stockSheet = workbook.addWorksheet('Stock Valuation');
    stockSheet.columns = [
      { header: 'SKU', key: 'sku', width: 18 },
      { header: 'Product Name', key: 'name', width: 32 },
      { header: 'Category', key: 'category', width: 20 },
      { header: 'Stock Qty', key: 'stockQty', width: 12 },
      { header: 'Purchase Price', key: 'purchasePrice', width: 16 },
      { header: 'Selling Price', key: 'sellingPrice', width: 16 },
      { header: 'Cost Valuation', key: 'totalCostValue', width: 16 },
    ];
    stockSheet.addRows(data.stockValuation);

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  async dispatchAuditorReport(actor: AuthUser, from?: string, to?: string) {
    const summary = await this.getAuditorSummary(from, to);
    const setting = await this.settingModel.findOne();
    if (setting) {
      setting.lastReportDispatchedAt = new Date();
      await setting.save();
    }

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'DISPATCH_AUDITOR_REPORT',
      entity: 'Report',
      entityId: `${summary.period.from}_${summary.period.to}`,
      newValue: {
        auditorEmail: setting?.auditorEmail,
        auditorWhatsapp: setting?.auditorWhatsapp,
        operatingProfit: summary.pnl.operatingProfit,
      },
    });

    const textMessage = [
      `*${setting?.shopName || 'Glorry Bibbles'} - Auditor Summary*`,
      `Period: ${summary.period.from} to ${summary.period.to}`,
      `Invoices: ${summary.salesReport.invoiceCount}`,
      `Net Sales (Incl. GST): Rs.${summary.salesReport.netSalesInclTax.toFixed(2)}`,
      `GST Collected: Rs.${summary.salesReport.totalGstCollected.toFixed(2)}`,
      `Expenses: Rs.${summary.pnl.totalOperatingExpenses.toFixed(2)}`,
      `Operating Profit: Rs.${summary.pnl.operatingProfit.toFixed(2)}`,
      `Stock Valuation: Rs.${summary.stockSummary.totalStockCostValue.toFixed(2)}`,
    ].join('\n');

    return {
      dispatchedAt: new Date(),
      auditorEmail: setting?.auditorEmail || '',
      auditorWhatsapp: setting?.auditorWhatsapp || '',
      summaryText: textMessage,
    };
  }
}
