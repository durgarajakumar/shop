import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import PDFDocument from 'pdfkit';
import {
  Invoice,
  InvoiceDocument,
  OfferType,
  PaymentMethod,
  PaymentStatus,
} from '../schemas/invoice.schema';
import { Product, ProductDocument } from '../schemas/product.schema';
import { Customer, CustomerDocument } from '../schemas/customer.schema';
import { StockMovement, StockMovementDocument, StockMovementType } from '../schemas/stock-movement.schema';
import { Setting, SettingDocument } from '../schemas/setting.schema';
import { CreateInvoiceDto } from './invoices.dto';
import { AuditService } from '../audit/audit.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class InvoicesService {
  constructor(
    @InjectConnection() private connection: Connection,
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(Customer.name) private customerModel: Model<CustomerDocument>,
    @InjectModel(StockMovement.name) private movementModel: Model<StockMovementDocument>,
    @InjectModel(Setting.name) private settingModel: Model<SettingDocument>,
    private auditService: AuditService,
    private cloudinaryService: CloudinaryService,
  ) {}

  async findAll(params: { search?: string; status?: string; from?: string; to?: string; limit?: number }) {
    const filter: Record<string, any> = {};
    if (params.status && params.status !== 'ALL') {
      filter.paymentStatus = params.status;
    }
    if (params.search?.trim()) {
      const regex = new RegExp(params.search.trim(), 'i');
      filter.$or = [{ invoiceNumber: regex }, { customerName: regex }, { customerPhone: regex }];
    }
    if (params.from || params.to) {
      filter.createdAt = {};
      if (params.from) filter.createdAt.$gte = new Date(params.from);
      if (params.to) {
        const end = new Date(params.to);
        end.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
    }

    return this.invoiceModel
      .find(filter)
      .populate('customerId', 'name phone totalDueBalance')
      .populate('createdBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(params.limit || 200)
      .lean();
  }

  async findOne(id: string) {
    const inv = await this.invoiceModel
      .findById(id)
      .populate('customerId', 'name phone email address totalDueBalance')
      .populate('createdBy', 'name')
      .lean();
    if (!inv) throw new NotFoundException('Invoice not found');
    return inv;
  }

  async create(dto: CreateInvoiceDto, actor: AuthUser) {
    const setting = await this.settingModel.findOne().lean();
    const invoicePrefix = setting?.invoicePrefix || 'GB-INV';
    const defaultGstRate = setting?.defaultGstRate ?? 18;

    const session = await this.connection.startSession();
    let createdInvoice: any = null;

    try {
      await session.withTransaction(async () => {
        const invoiceItems: {
          productId: Types.ObjectId;
          name: string;
          sku: string;
          qty: number;
          unitPrice: number;
          purchasePrice: number;
          lineTotal: number;
          imageUrl: string;
        }[] = [];

        let subtotal = 0;

        for (const reqItem of dto.items) {
          const product = await this.productModel.findById(reqItem.productId).session(session);
          if (!product || product.isArchived) {
            throw new NotFoundException(`Product ${reqItem.productId} not found or archived`);
          }
          if (product.stockQty < reqItem.qty) {
            throw new BadRequestException(
              `Insufficient stock for "${product.name}". Available: ${product.stockQty}, Requested: ${reqItem.qty}`,
            );
          }

          // Atomic stock deduction
          product.stockQty -= reqItem.qty;
          await product.save({ session });

          const lineTotal = round2(product.sellingPrice * reqItem.qty);
          subtotal = round2(subtotal + lineTotal);

          invoiceItems.push({
            productId: product._id,
            name: product.name,
            sku: product.sku,
            qty: reqItem.qty,
            unitPrice: product.sellingPrice,
            purchasePrice: product.purchasePrice,
            lineTotal,
            imageUrl: product.imageUrl || '',
          });
        }

        // Offer / Discount calculation
        const offerType = dto.offerType || OfferType.NONE;
        const offerValue = dto.offerValue || 0;
        let discountAmount = 0;
        if (offerType === OfferType.FLAT) {
          discountAmount = Math.min(subtotal, round2(offerValue));
        } else if (offerType === OfferType.PERCENTAGE) {
          const pct = Math.min(100, Math.max(0, offerValue));
          discountAmount = round2((subtotal * pct) / 100);
        }

        const grandTotal = Math.max(0, round2(subtotal - discountAmount));

        // Exact Inclusive GST Formula (Section 5)
        // Net Amount = (Total Amount × 100) ÷ (100 + gstRate)  [for 18%: ÷ 118]
        // Total GST = Total Amount − Net Amount
        // CGST = Total GST ÷ 2 | SGST = Total GST ÷ 2
        const gstApplied = dto.gstApplied !== false;
        const gstRate = gstApplied ? (dto.gstRate ?? defaultGstRate) : 0;

        let netAmount = grandTotal;
        let totalGst = 0;
        let cgst = 0;
        let sgst = 0;

        if (gstApplied && gstRate > 0) {
          netAmount = round2((grandTotal * 100) / (100 + gstRate));
          totalGst = round2(grandTotal - netAmount);
          cgst = round2(totalGst / 2);
          sgst = round2(totalGst - cgst);
        }

        const amountPaid = Math.min(grandTotal, round2(dto.amountPaid));
        const balanceAmount = round2(grandTotal - amountPaid);

        let paymentStatus = PaymentStatus.PAID;
        if (amountPaid <= 0 && grandTotal > 0) {
          paymentStatus = PaymentStatus.UNPAID;
        } else if (balanceAmount > 0) {
          paymentStatus = PaymentStatus.PARTIAL;
        }

        // Resolve or auto-save customer & update due balance if balance > 0
        let customerName = dto.customerName?.trim() || 'Walk-in Customer';
        let customerPhone = dto.customerPhone?.trim() || '';
        let customerObjId: Types.ObjectId | undefined = undefined;

        if (dto.customerId) {
          const customer = await this.customerModel.findById(dto.customerId).session(session);
          if (!customer) throw new NotFoundException('Customer not found');
          customerObjId = customer._id;
          customerName = customer.name;
          customerPhone = customer.phone;

          if (dto.customerDob && !customer.dateOfBirth) {
            customer.dateOfBirth = dto.customerDob.trim();
          }
          if (balanceAmount > 0) {
            customer.totalDueBalance = round2(customer.totalDueBalance + balanceAmount);
          }
          await customer.save({ session });
        } else if (customerPhone.replace(/\D/g, '').length >= 5) {
          const digits = customerPhone.replace(/\D/g, '');
          const last10 = digits.length > 10 ? digits.slice(-10) : digits;
          const allCustomers = await this.customerModel.find().session(session);
          let customer = allCustomers.find((c) => {
            const cDigits = (c.phone || '').replace(/\D/g, '');
            const cLast10 = cDigits.length > 10 ? cDigits.slice(-10) : cDigits;
            return cDigits === digits || (last10.length >= 8 && cLast10 === last10);
          });

          if (!customer) {
            const [newCust] = await this.customerModel.create(
              [
                {
                  name: customerName === 'Walk-in Customer' ? `Customer ${last10}` : customerName,
                  phone: customerPhone,
                  dateOfBirth: dto.customerDob?.trim() || '',
                  totalDueBalance: balanceAmount > 0 ? balanceAmount : 0,
                },
              ],
              { session },
            );
            customer = newCust;
          } else {
            if (dto.customerDob && !customer.dateOfBirth) {
              customer.dateOfBirth = dto.customerDob.trim();
            }
            if (balanceAmount > 0) {
              customer.totalDueBalance = round2(customer.totalDueBalance + balanceAmount);
            }
            await customer.save({ session });
          }

          customerObjId = customer._id;
          customerName = customer.name;
          customerPhone = customer.phone;
        }

        if (balanceAmount > 0 && !customerObjId) {
          throw new BadRequestException('Enter customer phone/name to record a partial/unpaid balance (Khata)');
        }

        const paymentDetails = {
          cash: dto.paymentMethod === PaymentMethod.CASH ? amountPaid : dto.paymentDetails?.cash || 0,
          upi: dto.paymentMethod === PaymentMethod.UPI ? amountPaid : dto.paymentDetails?.upi || 0,
          card: dto.paymentMethod === PaymentMethod.CARD ? amountPaid : dto.paymentDetails?.card || 0,
        };

        const count = await this.invoiceModel.countDocuments().session(session);
        const seq = String(count + 1001).padStart(4, '0');
        const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
        const invoiceNumber = `${invoicePrefix}-${datePart}-${seq}`;

        const [saved] = await this.invoiceModel.create(
          [
            {
              invoiceNumber,
              customerId: customerObjId,
              customerName,
              customerPhone,
              items: invoiceItems,
              subtotal,
              offerType,
              offerValue,
              discountAmount,
              gstApplied,
              gstRate,
              netAmount,
              cgst,
              sgst,
              totalGst,
              grandTotal,
              amountPaid,
              balanceAmount,
              paymentMethod: dto.paymentMethod,
              paymentDetails,
              paymentStatus,
              pdfUrl: '',
              isCancelled: false,
              createdBy: new Types.ObjectId(actor.userId),
            },
          ],
          { session },
        );

        // Write immutable stock_movements
        const movementDocs = invoiceItems.map((item) => ({
          productId: item.productId,
          type: StockMovementType.OUT,
          quantity: item.qty,
          referenceId: invoiceNumber,
          note: `Sold via POS Invoice ${invoiceNumber}`,
          performedBy: new Types.ObjectId(actor.userId),
          timestamp: new Date(),
        }));
        await this.movementModel.insertMany(movementDocs, { session });

        createdInvoice = saved;
      });

      if (!createdInvoice) {
        throw new BadRequestException('Failed to create invoice');
      }

      // Generate PDF & upload to Cloudinary/local archive outside transaction
      try {
        const pdfBuffer = await this.generateInvoicePdfBuffer(createdInvoice._id.toString());
        const uploaded = await this.cloudinaryService.uploadBuffer(
          pdfBuffer,
          'invoices',
          `${createdInvoice.invoiceNumber}.pdf`,
          'raw',
        );
        createdInvoice.pdfUrl = uploaded.url;
        await createdInvoice.save();
      } catch {
        // Non-blocking: invoice still succeeds even if PDF cloud archive fails
      }

      return createdInvoice;
    } finally {
      await session.endSession();
    }
  }

  async cancelInvoice(id: string, actor: AuthUser) {
    const session = await this.connection.startSession();
    try {
      let updatedInv: InvoiceDocument | null = null;
      await session.withTransaction(async () => {
        const invoice = await this.invoiceModel.findById(id).session(session);
        if (!invoice) throw new NotFoundException('Invoice not found');
        if (invoice.isCancelled) throw new BadRequestException('Invoice is already cancelled');

        for (const item of invoice.items) {
          await this.productModel.findByIdAndUpdate(
            item.productId,
            { $inc: { stockQty: item.qty } },
            { session },
          );
          await this.movementModel.create(
            [
              {
                productId: item.productId,
                type: StockMovementType.RETURN,
                quantity: item.qty,
                referenceId: invoice.invoiceNumber,
                note: `Stock restored from cancelled invoice ${invoice.invoiceNumber}`,
                performedBy: new Types.ObjectId(actor.userId),
                timestamp: new Date(),
              },
            ],
            { session },
          );
        }

        if (invoice.customerId && invoice.balanceAmount > 0) {
          const customer = await this.customerModel.findById(invoice.customerId).session(session);
          if (customer) {
            customer.totalDueBalance = Math.max(
              0,
              round2(customer.totalDueBalance - invoice.balanceAmount),
            );
            await customer.save({ session });
          }
        }

        invoice.isCancelled = true;
        updatedInv = await invoice.save({ session });

        await this.auditService.log({
          userId: actor.userId,
          userName: actor.name,
          action: 'CANCEL_INVOICE',
          entity: 'Invoice',
          entityId: invoice._id.toString(),
          oldValue: { invoiceNumber: invoice.invoiceNumber, grandTotal: invoice.grandTotal },
          newValue: { isCancelled: true },
        });
      });
      return updatedInv;
    } finally {
      await session.endSession();
    }
  }

  async generateInvoicePdfBuffer(invoiceId: string): Promise<Buffer> {
    const invoice = await this.findOne(invoiceId);
    const setting = await this.settingModel.findOne().lean();

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.rect(0, 0, doc.page.width, 95).fill('#0F172A');
      doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text(setting?.shopName || 'Glorry Bibbles', 40, 26);
      doc.fontSize(9).font('Helvetica').fillColor('#CBD5E1')
        .text(setting?.address || '', 40, 52)
        .text(`Phone: ${setting?.phone || ''} | GSTIN: ${setting?.gstin || 'N/A'}`, 40, 66);

      doc.fillColor('#0D9488').fontSize(14).font('Helvetica-Bold').text('TAX INVOICE', 420, 30, { align: 'right' });
      doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica')
        .text(`# ${invoice.invoiceNumber}`, 420, 50, { align: 'right' })
        .text(`Date: ${new Date(invoice.createdAt || Date.now()).toLocaleDateString('en-IN')}`, 420, 64, { align: 'right' });

      // Customer info
      doc.fillColor('#0F172A').fontSize(10).font('Helvetica-Bold').text('Billed To:', 40, 115);
      doc.font('Helvetica').fontSize(10)
        .text(invoice.customerName || 'Walk-in Customer', 40, 130)
        .text(invoice.customerPhone ? `Phone: ${invoice.customerPhone}` : '', 40, 144);

      doc.font('Helvetica-Bold').text('Payment Status:', 380, 115, { align: 'right' });
      doc.font('Helvetica').text(`${invoice.paymentStatus} (${invoice.paymentMethod})`, 380, 130, { align: 'right' });

      // Table header
      let y = 175;
      doc.rect(40, y, 515, 24).fill('#F8FAFC');
      doc.fillColor('#0F172A').fontSize(9).font('Helvetica-Bold')
        .text('#', 48, y + 7)
        .text('Product / Item', 70, y + 7)
        .text('Qty', 310, y + 7, { width: 45, align: 'right' })
        .text('Price (Rs.)', 370, y + 7, { width: 80, align: 'right' })
        .text('Total (Rs.)', 460, y + 7, { width: 88, align: 'right' });
      y += 28;

      doc.font('Helvetica').fontSize(9);
      invoice.items.forEach((item, idx) => {
        doc.fillColor('#0F172A')
          .text(String(idx + 1), 48, y)
          .text(`${item.name} (${item.sku})`, 70, y, { width: 230 })
          .text(String(item.qty), 310, y, { width: 45, align: 'right' })
          .text(item.unitPrice.toFixed(2), 370, y, { width: 80, align: 'right' })
          .text(item.lineTotal.toFixed(2), 460, y, { width: 88, align: 'right' });
        y += 22;
        doc.moveTo(40, y - 4).lineTo(555, y - 4).strokeColor('#E2E8F0').stroke();
      });

      y += 14;
      const summaryX = 350;
      const addSummaryRow = (label: string, val: string, bold = false) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 10 : 9).fillColor('#0F172A')
          .text(label, summaryX, y)
          .text(val, 450, y, { width: 98, align: 'right' });
        y += 18;
      };

      addSummaryRow('Subtotal:', `Rs. ${invoice.subtotal.toFixed(2)}`);
      if (invoice.discountAmount > 0) {
        addSummaryRow('Offer Discount:', `- Rs. ${invoice.discountAmount.toFixed(2)}`);
      }
      if (invoice.gstApplied) {
        addSummaryRow(`Net Amount (Taxable):`, `Rs. ${invoice.netAmount.toFixed(2)}`);
        addSummaryRow(`CGST (${invoice.gstRate / 2}%):`, `Rs. ${invoice.cgst.toFixed(2)}`);
        addSummaryRow(`SGST (${invoice.gstRate / 2}%):`, `Rs. ${invoice.sgst.toFixed(2)}`);
        addSummaryRow(`Total GST (${invoice.gstRate}%):`, `Rs. ${invoice.totalGst.toFixed(2)}`);
      }
      doc.moveTo(summaryX, y - 4).lineTo(555, y - 4).strokeColor('#0D9488').stroke();
      addSummaryRow('Grand Total:', `Rs. ${invoice.grandTotal.toFixed(2)}`, true);
      addSummaryRow('Amount Paid:', `Rs. ${invoice.amountPaid.toFixed(2)}`);
      addSummaryRow('Balance Due:', `Rs. ${invoice.balanceAmount.toFixed(2)}`, invoice.balanceAmount > 0);

      doc.fontSize(8).fillColor('#64748B').text(
        'Thank you for shopping with Glorry Bibbles! Computer-generated GST invoice.',
        40,
        doc.page.height - 55,
        { align: 'center' },
      );

      doc.end();
    });
  }
}
