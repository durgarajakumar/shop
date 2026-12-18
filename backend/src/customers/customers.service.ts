import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import * as ExcelJS from 'exceljs';
import { Customer, CustomerDocument } from '../schemas/customer.schema';
import { Invoice, InvoiceDocument, PaymentStatus } from '../schemas/invoice.schema';
import { OfferCampaign, OfferCampaignDocument } from '../schemas/offer-campaign.schema';
import { Setting, SettingDocument } from '../schemas/setting.schema';
import { BroadcastOfferDto, CollectDueDto, CreateCustomerDto, SendBirthdayWishDto, UpdateCustomerDto } from './customers.dto';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

function normalizeDigits(phone: string): string {
  return (phone || '').replace(/\D/g, '');
}

function getTodayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

@Injectable()
export class CustomersService {
  constructor(
    @InjectModel(Customer.name) private customerModel: Model<CustomerDocument>,
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(OfferCampaign.name) private campaignModel: Model<OfferCampaignDocument>,
    @InjectModel(Setting.name) private settingModel: Model<SettingDocument>,
    private configService: ConfigService,
    private auditService: AuditService,
  ) {}

  async findAll(search?: string) {
    const filter: Record<string, any> = {};
    if (search?.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { email: regex }, { address: regex }];
    }
    const [customers, spendAgg] = await Promise.all([
      this.customerModel.find(filter).sort({ totalDueBalance: -1, createdAt: -1 }).lean(),
      this.invoiceModel.aggregate([
        { $match: { isCancelled: false, customerId: { $ne: null } } },
        {
          $group: {
            _id: '$customerId',
            totalSpent: { $sum: '$grandTotal' },
            invoiceCount: { $sum: 1 },
            lastPurchaseDate: { $max: '$createdAt' },
          },
        },
      ]),
    ]);

    const spendMap = new Map<string, { totalSpent: number; invoiceCount: number; lastPurchaseDate: Date | null }>();
    for (const row of spendAgg) {
      if (row._id) {
        spendMap.set(row._id.toString(), {
          totalSpent: Number((row.totalSpent || 0).toFixed(2)),
          invoiceCount: row.invoiceCount || 0,
          lastPurchaseDate: row.lastPurchaseDate || null,
        });
      }
    }

    return customers.map((c: any) => {
      const stats = spendMap.get(c._id.toString());
      return {
        ...c,
        totalSpent: stats?.totalSpent || 0,
        invoiceCount: stats?.invoiceCount || 0,
        lastPurchaseDate: stats?.lastPurchaseDate || null,
      };
    });
  }

  async lookupByPhone(phoneQuery: string) {
    const digits = normalizeDigits(phoneQuery);
    if (digits.length < 5) {
      return { found: false };
    }
    const last10 = digits.length > 10 ? digits.slice(-10) : digits;
    const allCustomers = await this.customerModel.find().lean();
    const customer = allCustomers.find((c) => {
      const cDigits = normalizeDigits(c.phone);
      const cLast10 = cDigits.length > 10 ? cDigits.slice(-10) : cDigits;
      return cDigits === digits || (last10.length >= 8 && cLast10 === last10);
    });

    if (!customer) {
      return { found: false };
    }

    const invoices = await this.invoiceModel
      .find({ customerId: customer._id, isCancelled: false })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const itemMap = new Map<
      string,
      { name: string; sku: string; totalQty: number; lastPrice: number; lastBoughtAt: Date | null }
    >();
    for (const inv of invoices) {
      for (const item of inv.items || []) {
        const key = item.sku || item.name;
        const existing = itemMap.get(key);
        if (existing) {
          existing.totalQty += item.qty;
        } else {
          itemMap.set(key, {
            name: item.name,
            sku: item.sku || '',
            totalQty: item.qty,
            lastPrice: item.unitPrice,
            lastBoughtAt: inv.createdAt || null,
          });
        }
      }
    }

    return {
      found: true,
      customer,
      recentInvoices: invoices,
      purchasedItems: Array.from(itemMap.values()),
    };
  }

  async getUpcomingBirthdays(daysWindow = 3) {
    const customers = await this.customerModel
      .find({ dateOfBirth: { $exists: true, $ne: '' } })
      .lean();

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const results: {
      customer: any;
      daysUntil: number;
      birthdayDate: string;
      targetYear: number;
    }[] = [];

    for (const cust of customers) {
      const parts = (cust.dateOfBirth || '').split('-');
      if (parts.length < 3) continue;
      const month = Number(parts[1]) - 1;
      const day = Number(parts[2]);
      if (Number.isNaN(month) || Number.isNaN(day)) continue;

      let candidate = new Date(today.getFullYear(), month, day);
      if (candidate < today) {
        candidate = new Date(today.getFullYear() + 1, month, day);
      }

      const diffDays = Math.round((candidate.getTime() - today.getTime()) / 86400000);
      const targetYear = candidate.getFullYear();

      if (diffDays >= 0 && diffDays <= daysWindow && cust.birthdayWishedYear !== targetYear) {
        results.push({
          customer: cust,
          daysUntil: diffDays,
          birthdayDate: candidate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
          targetYear,
        });
      }
    }

    return results.sort((a, b) => a.daysUntil - b.daysUntil);
  }

  async markBirthdayDone(id: string, targetYear: number | undefined, actor: AuthUser) {
    const customer = await this.customerModel.findById(id);
    if (!customer) throw new NotFoundException('Customer not found');

    const year = targetYear || new Date().getFullYear();
    const todayStr = getTodayYmd();
    customer.birthdayWishedYear = year;
    customer.birthdayWishedDate = todayStr;
    customer.birthdayWishedAt = new Date();
    await customer.save();

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'BIRTHDAY_WISH_OFFER_DONE',
      entity: 'Customer',
      entityId: id,
      newValue: { name: customer.name, phone: customer.phone, wishedYear: year, wishedDate: todayStr },
    });

    return { done: true, customerId: id, birthdayWishedYear: year, birthdayWishedDate: todayStr };
  }

  async sendBirthdayWish(id: string, dto: SendBirthdayWishDto, actor: AuthUser) {
    const customer = await this.customerModel.findById(id);
    if (!customer) throw new NotFoundException('Customer not found');

    const todayStr = getTodayYmd();
    const currentYear = new Date().getFullYear();
    const digits = normalizeDigits(customer.phone);
    const waPhone = digits.length === 10 ? `91${digits}` : digits;

    const token = this.configService.get<string>('WHATSAPP_CLOUD_TOKEN')?.trim();
    const phoneNumberId = this.configService.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    const useCloudApi = dto.channel === 'CLOUD_API' && Boolean(token && phoneNumberId);

    if (dto.channel === 'CLOUD_API' && (!token || !phoneNumberId)) {
      throw new BadRequestException('WhatsApp Cloud API credentials are not configured on the server');
    }

    if (useCloudApi) {
      if (waPhone.length < 10) {
        throw new BadRequestException('Customer does not have a valid mobile number for WhatsApp Cloud API');
      }
      const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: waPhone,
          type: 'text',
          text: { body: dto.message.trim() },
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text();
        throw new BadRequestException(`WhatsApp API error: ${errBody.slice(0, 180)}`);
      }
    }

    customer.birthdayWishedYear = currentYear;
    customer.birthdayWishedDate = todayStr;
    customer.birthdayWishedAt = new Date();
    await customer.save();

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'CUSTOMER_BIRTHDAY_WISH_SENT',
      entity: 'Customer',
      entityId: id,
      newValue: {
        name: customer.name,
        phone: customer.phone,
        channel: useCloudApi ? 'CLOUD_API' : 'WHATSAPP_WEB',
        wishedDate: todayStr,
      },
    });

    return {
      sent: true,
      mode: useCloudApi ? 'CLOUD_API' : 'WHATSAPP_WEB',
      wishedDate: todayStr,
      customer,
    };
  }

  async exportCustomersExcel(): Promise<Buffer> {
    const customers = await this.findAll();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Glorry Bibbles Shop Management System';
    const sheet = workbook.addWorksheet('Customers');

    const columns = [
      { header: 'Customer Name', key: 'name', width: 26 },
      { header: 'Phone Number', key: 'phone', width: 18 },
      { header: 'Email', key: 'email', width: 28 },
      { header: 'Address', key: 'address', width: 32 },
      { header: 'Date of Birth', key: 'dateOfBirth', width: 15 },
      { header: 'Birthday Wish Status', key: 'wishStatus', width: 20 },
      { header: 'Marketing Consent', key: 'consent', width: 18 },
      { header: 'Total Orders', key: 'invoiceCount', width: 14 },
      { header: 'Total Spent (INR)', key: 'totalSpent', width: 18 },
      { header: 'Due Balance (INR)', key: 'totalDueBalance', width: 18 },
      { header: 'Last Purchase Date', key: 'lastPurchaseDate', width: 18 },
      { header: 'Joined Date', key: 'createdAt', width: 16 },
    ];
    sheet.columns = columns;

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
    headerRow.height = 24;

    const todayStr = getTodayYmd();
    const fmtDate = (val: any) => {
      if (!val) return '';
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const rowsData = customers.map((c: any) => {
      const wishedToday = c.birthdayWishedDate === todayStr;
      return {
        name: c.name || '',
        phone: c.phone || '',
        email: c.email || '',
        address: c.address || '',
        dateOfBirth: c.dateOfBirth ? fmtDate(c.dateOfBirth) : '',
        wishStatus: wishedToday ? 'Wish Sent Today' : c.birthdayWishedDate ? `Last Sent ${c.birthdayWishedDate}` : 'Not Sent',
        consent: c.optedOut || c.marketingConsent === false ? 'Opted Out' : 'Opted In',
        invoiceCount: Number(c.invoiceCount || 0),
        totalSpent: Number(c.totalSpent || 0),
        totalDueBalance: Number(c.totalDueBalance || 0),
        lastPurchaseDate: fmtDate(c.lastPurchaseDate),
        createdAt: fmtDate(c.createdAt),
      };
    });

    sheet.addRows(rowsData);

    // Format INR currency columns & auto-adjust widths
    sheet.getColumn('totalSpent').numFmt = '"₹"#,##0.00';
    sheet.getColumn('totalDueBalance').numFmt = '"₹"#,##0.00';
    sheet.getColumn('invoiceCount').numFmt = '#,##0';

    sheet.columns.forEach((col) => {
      let maxLen = String(col.header || '').length;
      col.eachCell?.({ includeEmpty: false }, (cell) => {
        const len = String(cell.value ?? '').length;
        if (len > maxLen) maxLen = len;
      });
      col.width = Math.min(Math.max(maxLen + 4, 14), 48);
    });

    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  async findOneWithHistory(id: string) {
    const customer = await this.customerModel.findById(id).lean();
    if (!customer) throw new NotFoundException('Customer not found');
    const invoices = await this.invoiceModel
      .find({ customerId: new Types.ObjectId(id), isCancelled: false })
      .sort({ createdAt: -1 })
      .lean();
    return { customer, invoices };
  }

  create(dto: CreateCustomerDto) {
    return this.customerModel.create({
      name: dto.name.trim(),
      phone: dto.phone.trim(),
      email: dto.email?.trim() || '',
      address: dto.address?.trim() || '',
      dateOfBirth: dto.dateOfBirth?.trim() || '',
      marketingConsent: dto.marketingConsent !== false,
      optedOut: Boolean(dto.optedOut),
      optedOutAt: dto.optedOut ? new Date() : null,
      whatsappOptIn: dto.whatsappOptIn !== false,
      smsOptIn: dto.smsOptIn !== false,
      totalDueBalance: 0,
    });
  }

  async update(id: string, dto: UpdateCustomerDto) {
    const updateData: Record<string, any> = { ...dto };
    if (dto.optedOut === true) {
      updateData.optedOutAt = new Date();
      updateData.marketingConsent = false;
    } else if (dto.optedOut === false) {
      updateData.optedOutAt = null;
      if (dto.marketingConsent === undefined) {
        updateData.marketingConsent = true;
      }
    }
    const updated = await this.customerModel.findByIdAndUpdate(id, { $set: updateData }, { new: true });
    if (!updated) throw new NotFoundException('Customer not found');
    return updated;
  }

  async collectDue(id: string, dto: CollectDueDto, actor: AuthUser) {
    const customer = await this.customerModel.findById(id);
    if (!customer) throw new NotFoundException('Customer not found');
    if (dto.amount > customer.totalDueBalance) {
      throw new BadRequestException(`Amount exceeds current due balance (₹${customer.totalDueBalance})`);
    }

    const oldBalance = customer.totalDueBalance;
    customer.totalDueBalance = Number((customer.totalDueBalance - dto.amount).toFixed(2));
    await customer.save();

    let remaining = dto.amount;
    const openInvoices = await this.invoiceModel
      .find({
        customerId: new Types.ObjectId(id),
        isCancelled: false,
        balanceAmount: { $gt: 0 },
      })
      .sort({ createdAt: 1 });

    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      const applyAmt = Math.min(remaining, inv.balanceAmount);
      inv.amountPaid = Number((inv.amountPaid + applyAmt).toFixed(2));
      inv.balanceAmount = Number((inv.balanceAmount - applyAmt).toFixed(2));
      inv.paymentStatus = inv.balanceAmount <= 0 ? PaymentStatus.PAID : PaymentStatus.PARTIAL;
      await inv.save();
      remaining = Number((remaining - applyAmt).toFixed(2));
    }

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'COLLECT_CUSTOMER_DUE',
      entity: 'Customer',
      entityId: id,
      oldValue: { totalDueBalance: oldBalance },
      newValue: { totalDueBalance: customer.totalDueBalance, collected: dto.amount, note: dto.note },
    });

    return customer;
  }

  getOfferConfigStatus() {
    const token = this.configService.get<string>('WHATSAPP_CLOUD_TOKEN')?.trim();
    const phoneNumberId = this.configService.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    return {
      cloudApiConfigured: Boolean(token && phoneNumberId),
    };
  }

  listOfferCampaigns() {
    return this.campaignModel.find().sort({ createdAt: -1 }).limit(30).lean();
  }

  async broadcastOffer(dto: BroadcastOfferDto, actor: AuthUser) {
    const filter: Record<string, any> = {};
    if (dto.customerIds && dto.customerIds.length > 0) {
      filter._id = { $in: dto.customerIds.map((id) => new Types.ObjectId(id)) };
    }

    const [customers, setting] = await Promise.all([
      this.customerModel.find(filter).lean(),
      this.settingModel.findOne().lean(),
    ]);

    const shopName = setting?.shopName || 'Glorry Bibbles';
    const eligible = customers.filter((c) => normalizeDigits(c.phone).length >= 8);
    if (eligible.length === 0) {
      throw new BadRequestException('No customers with valid mobile numbers selected');
    }

    const buildMessage = (customerName: string) =>
      [
        `Hello ${customerName}! 🌟`,
        `*${shopName} — ${dto.title.trim()}*`,
        `🎁 Offer: *${dto.discount.trim()}*`,
        dto.validTill ? `📅 Valid Till: ${dto.validTill}` : '',
        dto.customNote?.trim() ? dto.customNote.trim() : '',
      ]
        .filter(Boolean)
        .join('\n');

    const token = this.configService.get<string>('WHATSAPP_CLOUD_TOKEN')?.trim();
    const phoneNumberId = this.configService.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    const cloudApiConfigured = Boolean(token && phoneNumberId);

    if (cloudApiConfigured) {
      const results = await Promise.all(
        eligible.map(async (c) => {
          const digits = normalizeDigits(c.phone);
          const waPhone = digits.length === 10 ? `91${digits}` : digits;
          try {
            const resp = await fetch(
              `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  to: waPhone,
                  type: 'text',
                  text: { body: buildMessage(c.name) },
                }),
              },
            );
            if (!resp.ok) {
              const errBody = await resp.text();
              return {
                customerId: c._id.toString(),
                name: c.name,
                phone: c.phone,
                status: 'FAILED',
                error: errBody.slice(0, 120),
              };
            }
            return {
              customerId: c._id.toString(),
              name: c.name,
              phone: c.phone,
              status: 'SENT',
            };
          } catch (err: any) {
            return {
              customerId: c._id.toString(),
              name: c.name,
              phone: c.phone,
              status: 'FAILED',
              error: err.message,
            };
          }
        }),
      );

      const sentCount = results.filter((r) => r.status === 'SENT').length;
      const failedCount = results.length - sentCount;

      const campaign = await this.campaignModel.create({
        title: dto.title.trim(),
        discount: dto.discount.trim(),
        validTill: dto.validTill || '',
        customNote: dto.customNote?.trim() || '',
        mode: 'CLOUD_API',
        totalTargets: results.length,
        sentCount,
        failedCount,
        results,
        createdBy: new Types.ObjectId(actor.userId),
      });

      await this.auditService.log({
        userId: actor.userId,
        userName: actor.name,
        action: 'BULK_FESTIVAL_OFFER_CLOUD',
        entity: 'OfferCampaign',
        entityId: campaign._id.toString(),
        newValue: { title: dto.title, totalTargets: results.length, sentCount, failedCount },
      });

      return { mode: 'CLOUD_API', campaign, targets: [] };
    }

    // Regular WhatsApp Web (wa.me) 1-Click Batch Mode
    const targets = eligible.map((c) => {
      const digits = normalizeDigits(c.phone);
      const waPhone = digits.length === 10 ? `91${digits}` : digits;
      const msg = buildMessage(c.name);
      return {
        customerId: c._id.toString(),
        name: c.name,
        phone: c.phone,
        waUrl: `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`,
      };
    });

    const campaign = await this.campaignModel.create({
      title: dto.title.trim(),
      discount: dto.discount.trim(),
      validTill: dto.validTill || '',
      customNote: dto.customNote?.trim() || '',
      mode: 'WHATSAPP_WEB',
      totalTargets: targets.length,
      sentCount: targets.length,
      failedCount: 0,
      results: targets.map((t) => ({
        customerId: t.customerId,
        name: t.name,
        phone: t.phone,
        status: 'QUEUED_WA_WEB',
      })),
      createdBy: new Types.ObjectId(actor.userId),
    });

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'BULK_FESTIVAL_OFFER_WA_WEB',
      entity: 'OfferCampaign',
      entityId: campaign._id.toString(),
      newValue: { title: dto.title, totalTargets: targets.length },
    });

    return { mode: 'WHATSAPP_WEB', campaign, targets };
  }
}
