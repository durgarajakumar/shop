import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product, ProductDocument } from '../schemas/product.schema';
import { Category, CategoryDocument } from '../schemas/category.schema';
import { Customer, CustomerDocument } from '../schemas/customer.schema';
import { Invoice, InvoiceDocument } from '../schemas/invoice.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { Expense, ExpenseDocument } from '../schemas/expense.schema';

function escapeRegex(val: string): string {
  return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

@Injectable()
export class SearchService {
  constructor(
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    @InjectModel(Customer.name) private customerModel: Model<CustomerDocument>,
    @InjectModel(Invoice.name) private invoiceModel: Model<InvoiceDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(Expense.name) private expenseModel: Model<ExpenseDocument>,
  ) {}

  async searchAll(rawQuery?: string) {
    const q = (rawQuery || '').trim();
    if (!q) {
      return {
        query: '',
        products: [],
        customers: [],
        invoices: [],
        staff: [],
        expenses: [],
      };
    }

    const regex = new RegExp(escapeRegex(q), 'i');
    const numericVal = Number(q);
    const isNumeric = q !== '' && !Number.isNaN(numericVal) && Number.isFinite(numericVal);

    // Find matching categories first so category searches return their products
    const matchedCategories = await this.categoryModel
      .find({ name: regex })
      .select('_id')
      .lean();
    const matchedCatIds = matchedCategories.map((c) => c._id);

    const productOr: any[] = [{ name: regex }, { sku: regex }, { description: regex }];
    if (matchedCatIds.length > 0) productOr.push({ categoryId: { $in: matchedCatIds } });
    if (isNumeric) productOr.push({ sellingPrice: numericVal });

    const invoiceOr: any[] = [
      { invoiceNumber: regex },
      { customerName: regex },
      { customerPhone: regex },
    ];
    if (Types.ObjectId.isValid(q)) invoiceOr.push({ _id: new Types.ObjectId(q) });
    if (isNumeric) invoiceOr.push({ grandTotal: numericVal });

    const expenseOr: any[] = [
      { category: regex },
      { subcategory: regex },
      { vendor: regex },
      { description: regex },
      { paymentMethod: regex },
    ];
    if (isNumeric) expenseOr.push({ amount: numericVal });

    const [productsRaw, customers, invoices, staff, expenses] = await Promise.all([
      this.productModel
        .find({ isArchived: false, $or: productOr })
        .populate('categoryId', 'name')
        .select('name sku categoryId sellingPrice stockQty reorderLevel imageUrl')
        .sort({ stockQty: 1, name: 1 })
        .limit(5)
        .lean(),
      this.customerModel
        .find({
          $or: [{ name: regex }, { phone: regex }, { email: regex }, { address: regex }],
        })
        .select('name phone email address totalDueBalance')
        .sort({ name: 1 })
        .limit(5)
        .lean(),
      this.invoiceModel
        .find({ isCancelled: false, $or: invoiceOr })
        .select('invoiceNumber customerName grandTotal paymentStatus createdAt')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      this.userModel
        .find({
          $or: [{ name: regex }, { email: regex }, { phone: regex }, { role: regex }],
        })
        .select('name email phone role')
        .sort({ name: 1 })
        .limit(5)
        .lean(),
      this.expenseModel
        .find({ $or: expenseOr })
        .select('category subcategory vendor description amount date paymentMethod')
        .sort({ date: -1 })
        .limit(5)
        .lean(),
    ]);

    const products = productsRaw.map((p: any) => ({
      _id: p._id,
      name: p.name,
      sku: p.sku,
      categoryName: p.categoryId?.name || 'Product',
      sellingPrice: p.sellingPrice,
      stockQty: p.stockQty,
      reorderLevel: p.reorderLevel,
      imageUrl: p.imageUrl || '',
    }));

    return {
      query: q,
      products,
      customers,
      invoices,
      staff,
      expenses,
    };
  }
}
