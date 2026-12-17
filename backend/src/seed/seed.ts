import 'dotenv/config';
import mongoose from 'mongoose';
import * as bcrypt from 'bcryptjs';
import {
  UserSchema,
  UserRole,
  CategorySchema,
  SupplierSchema,
  ProductSchema,
  StockMovementSchema,
  StockMovementType,
  CustomerSchema,
  InvoiceSchema,
  OfferType,
  PaymentMethod,
  PaymentStatus,
  ExpenseSchema,
  ExpensePaymentMethod,
  AuditLogSchema,
  SettingSchema,
} from '../schemas';

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is missing in backend/.env');
  }

  console.log('Connecting to MongoDB Atlas...');
  await mongoose.connect(uri);
  console.log('Connected to MongoDB Atlas!');

  const User = mongoose.model('User', UserSchema);
  const Category = mongoose.model('Category', CategorySchema);
  const Supplier = mongoose.model('Supplier', SupplierSchema);
  const Product = mongoose.model('Product', ProductSchema);
  const StockMovement = mongoose.model('StockMovement', StockMovementSchema);
  const Customer = mongoose.model('Customer', CustomerSchema);
  const Invoice = mongoose.model('Invoice', InvoiceSchema);
  const Expense = mongoose.model('Expense', ExpenseSchema);
  const AuditLog = mongoose.model('AuditLog', AuditLogSchema);
  const Setting = mongoose.model('Setting', SettingSchema);

  // Clear existing data cleanly before seeding
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Supplier.deleteMany({}),
    Product.deleteMany({}),
    StockMovement.deleteMany({}),
    Customer.deleteMany({}),
    Invoice.deleteMany({}),
    Expense.deleteMany({}),
    AuditLog.deleteMany({}),
    Setting.deleteMany({}),
  ]);

  // 1. Settings
  await Setting.create({
    shopName: 'Glorry Bibbles',
    address: '42 Cathedral Road, Anna Salai, Chennai, Tamil Nadu 600002',
    phone: '+91 98400 12345',
    gstin: '33AABCG1234F1Z5',
    upiId: 'glorrybibbles@okicici',
    logoUrl: '',
    invoicePrefix: 'GB-INV',
    defaultGstRate: 18,
    expenseCategories: ['Purchase', 'Salary', 'Rent', 'Electricity', 'Transport', 'Maintenance', 'Other'],
    auditorEmail: 'auditor@glorrybibbles.com',
    auditorWhatsapp: '+919840012345',
    reportSchedule: 'WEEKLY',
  });

  // 2. Users (Admin, Staff, Auditor)
  const [adminUser, staffUser, auditorUser] = await User.create([
    {
      name: 'Durga Prasad (Owner)',
      email: 'admin@glorrybibbles.com',
      passwordHash: await bcrypt.hash('Admin@123', 10),
      role: UserRole.ADMIN,
      isActive: true,
    },
    {
      name: 'Arun Kumar (POS Clerk)',
      email: 'staff@glorrybibbles.com',
      passwordHash: await bcrypt.hash('Staff@123', 10),
      role: UserRole.STAFF,
      isActive: true,
    },
    {
      name: 'Meenakshi CA (Auditor)',
      email: 'auditor@glorrybibbles.com',
      passwordHash: await bcrypt.hash('Auditor@123', 10),
      role: UserRole.AUDITOR,
      isActive: true,
    },
  ]);

  // 3. Dynamic Categories
  const categories = await Category.create([
    { name: 'Bibles & Study Editions', description: 'Tamil, English & Bilingual Holy Bibles' },
    { name: 'Stationery & Books', description: 'Devotionals, notebooks, journals & pens' },
    { name: 'Gifts & Novelties', description: 'Wall plaques, frames, keychains & gift sets' },
    { name: 'Apparel & Accessories', description: 'Christian T-shirts, tote bags & caps' },
    { name: 'Packaged Products', description: 'Communion wafers, anointing oils & boxed sets' },
  ]);

  // 4. Suppliers
  const suppliers = await Supplier.create([
    {
      name: 'Grace Publications India',
      phone: '+91 98410 22334',
      email: 'orders@gracepub.in',
      address: '18 Purasawalkam High Rd, Chennai',
      gstin: '33AAACG4512K1Z9',
    },
    {
      name: 'Bethel Stationery & Gifts',
      phone: '+91 94430 88991',
      email: 'sales@bethelgifts.com',
      address: '77 Cross Cut Rd, Coimbatore',
      gstin: '33AAACB7721M1Z2',
    },
    {
      name: 'Zion Craft & Apparel Co.',
      phone: '+91 97900 55112',
      email: 'supply@zioncraft.in',
      address: '12 Avinashi Rd, Tiruppur',
      gstin: '33AAACZ1190P1Z8',
    },
  ]);

  // 5. Products (10 items, with 3 low-stock items for Dashboard Alerts)
  const products = await Product.create([
    {
      name: 'Tamil Holy Bible (Large Print Leather)',
      sku: 'GB-BIB-001',
      categoryId: categories[0]._id,
      supplierId: suppliers[0]._id,
      purchasePrice: 420,
      sellingPrice: 650,
      stockQty: 34,
      reorderLevel: 10,
    },
    {
      name: 'NIV Study Bible Hardcover',
      sku: 'GB-BIB-002',
      categoryId: categories[0]._id,
      supplierId: suppliers[0]._id,
      purchasePrice: 950,
      sellingPrice: 1450,
      stockQty: 4, // Low stock!
      reorderLevel: 8,
    },
    {
      name: 'Bilingual Tamil-English Pocket Bible',
      sku: 'GB-BIB-003',
      categoryId: categories[0]._id,
      supplierId: suppliers[0]._id,
      purchasePrice: 280,
      sellingPrice: 450,
      stockQty: 42,
      reorderLevel: 10,
    },
    {
      name: 'Daily Grace Prayer Journal (A5)',
      sku: 'GB-STN-004',
      categoryId: categories[1]._id,
      supplierId: suppliers[1]._id,
      purchasePrice: 120,
      sellingPrice: 240,
      stockQty: 55,
      reorderLevel: 12,
    },
    {
      name: 'Scripture Gold Bookmark Set (12 pcs)',
      sku: 'GB-STN-005',
      categoryId: categories[1]._id,
      supplierId: suppliers[1]._id,
      purchasePrice: 65,
      sellingPrice: 150,
      stockQty: 3, // Low stock!
      reorderLevel: 10,
    },
    {
      name: 'Olive Wood Cross Wall Plaque',
      sku: 'GB-GFT-006',
      categoryId: categories[2]._id,
      supplierId: suppliers[1]._id,
      purchasePrice: 310,
      sellingPrice: 590,
      stockQty: 18,
      reorderLevel: 6,
    },
    {
      name: 'Psalm 23 Framed Canvas Art',
      sku: 'GB-GFT-007',
      categoryId: categories[2]._id,
      supplierId: suppliers[1]._id,
      purchasePrice: 480,
      sellingPrice: 890,
      stockQty: 12,
      reorderLevel: 5,
    },
    {
      name: 'Faith Over Fear Cotton Tee (L)',
      sku: 'GB-APP-008',
      categoryId: categories[3]._id,
      supplierId: suppliers[2]._id,
      purchasePrice: 260,
      sellingPrice: 499,
      stockQty: 2, // Low stock!
      reorderLevel: 8,
    },
    {
      name: 'Blessed Canvas Tote Bag',
      sku: 'GB-APP-009',
      categoryId: categories[3]._id,
      supplierId: suppliers[2]._id,
      purchasePrice: 140,
      sellingPrice: 299,
      stockQty: 27,
      reorderLevel: 8,
    },
    {
      name: 'Communion Wafer Box (500 Count)',
      sku: 'GB-PKG-010',
      categoryId: categories[4]._id,
      supplierId: suppliers[0]._id,
      purchasePrice: 220,
      sellingPrice: 380,
      stockQty: 25,
      reorderLevel: 8,
    },
  ]);

  // Opening Stock Movements
  await StockMovement.insertMany(
    products.map((p) => ({
      productId: p._id,
      type: StockMovementType.IN,
      quantity: p.stockQty + 4,
      referenceId: 'OPENING_SEED',
      note: 'Initial seed stock-in',
      performedBy: adminUser._id,
      timestamp: new Date(Date.now() - 6 * 86400000),
    })),
  );

  // 6. Customers (Khata/CRM)
  const customers = await Customer.create([
    {
      name: 'Pastor Samuel Raj',
      phone: '+91 98401 11223',
      email: 'samuel.raj@churchmail.in',
      address: '14 Royapettah, Chennai',
      dateOfBirth: '1988-12-18',
      totalDueBalance: 0,
    },
    {
      name: 'Grace Fellowship Youth',
      phone: '+91 98402 33445',
      email: 'youth@gracefellowship.in',
      address: '88 Velachery Main Rd, Chennai',
      dateOfBirth: '1997-12-19',
      totalDueBalance: 850,
    },
    {
      name: 'Mercy Esther',
      phone: '+91 94440 77889',
      email: 'mercy.e@gmail.com',
      address: '5 Adyar 2nd Ave, Chennai',
      dateOfBirth: '1995-12-20',
      totalDueBalance: 450,
    },
    {
      name: 'St. Thomas Sunday School',
      phone: '+91 98840 99001',
      email: 'sundayschool@stthomas.in',
      address: '21 Santhome High Rd, Chennai',
      dateOfBirth: '1990-05-14',
      totalDueBalance: 0,
    },
  ]);

  // 7. Invoices over last 6 days (including today)
  const buildInvoice = (
    idx: number,
    daysAgo: number,
    customer: any,
    itemsInput: { prod: any; qty: number }[],
    offerType: OfferType,
    offerValue: number,
    paidRatio: number,
    method: PaymentMethod,
  ) => {
    const createdAt = new Date(Date.now() - daysAgo * 86400000);
    const items = itemsInput.map((x) => ({
      productId: x.prod._id,
      name: x.prod.name,
      sku: x.prod.sku,
      qty: x.qty,
      unitPrice: x.prod.sellingPrice,
      purchasePrice: x.prod.purchasePrice,
      lineTotal: round2(x.prod.sellingPrice * x.qty),
    }));
    const subtotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));
    let discountAmount = 0;
    if (offerType === OfferType.FLAT) discountAmount = Math.min(subtotal, offerValue);
    if (offerType === OfferType.PERCENTAGE) discountAmount = round2((subtotal * offerValue) / 100);
    const grandTotal = round2(subtotal - discountAmount);
    const netAmount = round2((grandTotal * 100) / 118);
    const totalGst = round2(grandTotal - netAmount);
    const cgst = round2(totalGst / 2);
    const sgst = round2(totalGst - cgst);
    const amountPaid = round2(grandTotal * paidRatio);
    const balanceAmount = round2(grandTotal - amountPaid);
    const paymentStatus =
      balanceAmount <= 0 ? PaymentStatus.PAID : amountPaid === 0 ? PaymentStatus.UNPAID : PaymentStatus.PARTIAL;

    return {
      invoiceNumber: `GB-INV-2612-${String(1001 + idx)}`,
      customerId: customer?._id,
      customerName: customer?.name || 'Walk-in Customer',
      customerPhone: customer?.phone || '',
      items,
      subtotal,
      offerType,
      offerValue,
      discountAmount,
      gstApplied: true,
      gstRate: 18,
      netAmount,
      cgst,
      sgst,
      totalGst,
      grandTotal,
      amountPaid,
      balanceAmount,
      paymentMethod: method,
      paymentDetails: {
        cash: method === PaymentMethod.CASH ? amountPaid : 0,
        upi: method === PaymentMethod.UPI ? amountPaid : 0,
        card: method === PaymentMethod.CARD ? amountPaid : 0,
      },
      paymentStatus,
      createdBy: staffUser._id,
      createdAt,
    };
  };

  const seededInvoices = await Invoice.create([
    buildInvoice(0, 5, customers[0], [{ prod: products[0], qty: 4 }, { prod: products[3], qty: 5 }], OfferType.PERCENTAGE, 5, 1, PaymentMethod.UPI),
    buildInvoice(1, 4, customers[3], [{ prod: products[2], qty: 6 }, { prod: products[9], qty: 3 }], OfferType.FLAT, 200, 1, PaymentMethod.CARD),
    buildInvoice(2, 3, customers[1], [{ prod: products[1], qty: 2 }, { prod: products[5], qty: 2 }], OfferType.NONE, 0, 0.79, PaymentMethod.CASH),
    buildInvoice(3, 2, null, [{ prod: products[6], qty: 2 }, { prod: products[8], qty: 3 }], OfferType.FLAT, 100, 1, PaymentMethod.UPI),
    buildInvoice(4, 1, customers[2], [{ prod: products[0], qty: 2 }, { prod: products[4], qty: 4 }], OfferType.NONE, 0, 0.76, PaymentMethod.CASH),
    buildInvoice(5, 0, customers[0], [{ prod: products[1], qty: 1 }, { prod: products[5], qty: 3 }], OfferType.PERCENTAGE, 10, 1, PaymentMethod.UPI),
    buildInvoice(6, 0, null, [{ prod: products[7], qty: 3 }, { prod: products[3], qty: 4 }], OfferType.NONE, 0, 1, PaymentMethod.CASH),
  ]);

  // Adjust due balances to match partial invoices accurately
  const partial1 = seededInvoices[2];
  const partial2 = seededInvoices[4];
  await Customer.findByIdAndUpdate(customers[1]._id, { totalDueBalance: partial1.balanceAmount });
  await Customer.findByIdAndUpdate(customers[2]._id, { totalDueBalance: partial2.balanceAmount });

  // 8. Expenses over last 6 days
  await Expense.create([
    {
      date: new Date(Date.now() - 5 * 86400000),
      category: 'Rent',
      amount: 12000,
      paymentMethod: ExpensePaymentMethod.BANK,
      description: 'December Shop Monthly Rent',
      createdBy: adminUser._id,
    },
    {
      date: new Date(Date.now() - 4 * 86400000),
      category: 'Purchase',
      amount: 4500,
      paymentMethod: ExpensePaymentMethod.UPI,
      description: 'Grace Publications restock delivery charges & packing',
      createdBy: adminUser._id,
    },
    {
      date: new Date(Date.now() - 3 * 86400000),
      category: 'Electricity',
      amount: 1850,
      paymentMethod: ExpensePaymentMethod.UPI,
      description: 'TNEB Shop EB Bill',
      createdBy: adminUser._id,
    },
    {
      date: new Date(Date.now() - 1 * 86400000),
      category: 'Transport',
      amount: 650,
      paymentMethod: ExpensePaymentMethod.CASH,
      description: 'Auto & parcel courier delivery',
      createdBy: staffUser._id,
    },
    {
      date: new Date(),
      category: 'Maintenance',
      amount: 420,
      paymentMethod: ExpensePaymentMethod.CASH,
      description: 'Shop cleaning & thermal billing paper rolls',
      createdBy: staffUser._id,
    },
  ]);

  // 9. Audit Logs
  await AuditLog.create([
    {
      userId: adminUser._id,
      userName: adminUser.name,
      action: 'SEED_DATABASE',
      entity: 'System',
      newValue: { status: 'Initialized with Glorry Bibbles sample shop data' },
      timestamp: new Date(),
    },
  ]);

  console.log('Seed completed successfully!');
  console.log('Login accounts:');
  console.log('  Admin:   admin@glorrybibbles.com / Admin@123');
  console.log('  Staff:   staff@glorrybibbles.com / Staff@123');
  console.log('  Auditor: auditor@glorrybibbles.com / Auditor@123');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
