import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Setting, SettingDocument } from '../schemas/setting.schema';
import { Category, CategoryDocument } from '../schemas/category.schema';
import { Supplier, SupplierDocument } from '../schemas/supplier.schema';
import { Product, ProductDocument } from '../schemas/product.schema';
import { StockMovement, StockMovementDocument } from '../schemas/stock-movement.schema';
import { Customer, CustomerDocument } from '../schemas/customer.schema';
import { Invoice, InvoiceDocument } from '../schemas/invoice.schema';
import { Expense, ExpenseDocument } from '../schemas/expense.schema';
import { CashReconciliation, CashReconciliationDocument } from '../schemas/cash-reconciliation.schema';
import { UpdateSettingsDto } from './settings.dto';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(Setting.name) private settingModel: Model<SettingDocument>,
    @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    @InjectModel(Supplier.name) private supplierModel: Model<SupplierDocument>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(StockMovement.name) private movementModel: Model<StockMovementDocument>,
    @InjectModel(Customer.name) private customerModel: Model<CustomerDocument>,
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(Expense.name) private expenseModel: Model<ExpenseDocument>,
    @InjectModel(CashReconciliation.name) private reconModel: Model<CashReconciliationDocument>,
    private auditService: AuditService,
  ) {}

  async getSettings(): Promise<any> {
    let setting: any = await this.settingModel.findOne().lean();
    if (!setting) {
      setting = (await this.settingModel.create({})).toObject();
    }
    return setting;
  }

  async updateSettings(dto: UpdateSettingsDto, actor: AuthUser) {
    let setting = await this.settingModel.findOne();
    if (!setting) {
      setting = await this.settingModel.create({});
    }
    const oldVal = setting.toObject();
    Object.assign(setting, dto);
    await setting.save();

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'UPDATE_SETTINGS',
      entity: 'Setting',
      entityId: setting._id.toString(),
      oldValue: { defaultGstRate: oldVal.defaultGstRate, shopName: oldVal.shopName, upiId: oldVal.upiId },
      newValue: { defaultGstRate: setting.defaultGstRate, shopName: setting.shopName, upiId: setting.upiId },
    });

    return setting;
  }

  async getAuditLogs() {
    return this.auditService.findRecent(150);
  }

  async clearDummyData(actor: AuthUser) {
    await Promise.all([
      this.invoiceModel.deleteMany({}),
      this.movementModel.deleteMany({}),
      this.expenseModel.deleteMany({}),
      this.reconModel.deleteMany({}),
      this.productModel.deleteMany({}),
      this.categoryModel.deleteMany({}),
      this.supplierModel.deleteMany({}),
      this.customerModel.deleteMany({}),
    ]);

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'CLEAR_DUMMY_DATA',
      entity: 'System',
      newValue: { clearedAt: new Date() },
    });

    return { cleared: true, message: 'All operational demo records cleared. Ready for live shop data.' };
  }
}
