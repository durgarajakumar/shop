import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product, ProductDocument } from '../schemas/product.schema';
import { Category, CategoryDocument } from '../schemas/category.schema';
import { StockMovement, StockMovementDocument, StockMovementType } from '../schemas/stock-movement.schema';
import { CreateProductDto, UpdateProductDto } from './products.dto';
import { AuditService } from '../audit/audit.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { matchProductImagePresets, PRODUCT_IMAGE_PRESETS } from './product-image-matcher';

@Injectable()
export class ProductsService {
  constructor(
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    @InjectModel(StockMovement.name) private movementModel: Model<StockMovementDocument>,
    private auditService: AuditService,
    private cloudinaryService: CloudinaryService,
  ) {}

  async findAll(params: { search?: string; categoryId?: string; lowStock?: boolean; includeArchived?: boolean }) {
    const filter: Record<string, any> = {};
    if (!params.includeArchived) {
      filter.isArchived = false;
    }
    if (params.categoryId) {
      filter.categoryId = new Types.ObjectId(params.categoryId);
    }
    if (params.search?.trim()) {
      const regex = new RegExp(params.search.trim(), 'i');
      filter.$or = [{ name: regex }, { sku: regex }];
    }
    if (params.lowStock) {
      filter.$expr = { $lte: ['$stockQty', '$reorderLevel'] };
    }

    return this.productModel
      .find(filter)
      .populate('categoryId', 'name')
      .populate('supplierId', 'name phone')
      .sort({ createdAt: -1 })
      .lean();
  }

  async findBySkuOrId(identifier: string) {
    const query = Types.ObjectId.isValid(identifier)
      ? { $or: [{ _id: identifier }, { sku: identifier }] }
      : { sku: identifier };
    const product = await this.productModel
      .findOne(query)
      .populate('categoryId', 'name')
      .populate('supplierId', 'name')
      .lean();
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  getSuggestions(name: string, category = '', description = '') {
    const ranked = matchProductImagePresets(name || '', category, description);
    return ranked.slice(0, 6).map((p, index) => ({
      key: p.key,
      label: p.label,
      categoryTag: p.categoryTag,
      isBestMatch: index === 0,
      previewDataUri: `data:image/svg+xml;utf8,${encodeURIComponent(p.svg)}`,
    }));
  }

  async applySuggestedImage(presetKey: string) {
    const preset = PRODUCT_IMAGE_PRESETS.find((p) => p.key === presetKey);
    if (!preset) throw new BadRequestException(`Unknown image preset: ${presetKey}`);
    return this.cloudinaryService.uploadSvgAsPng(preset.svg, 'presets', preset.key);
  }

  async populateMissingImages() {
    const products = await this.productModel.find().populate('categoryId', 'name');
    let updatedCount = 0;

    for (const prod of products) {
      if (prod.imageUrl && prod.imagePublicId) continue;
      const catName = (prod.categoryId as any)?.name || '';
      const best = matchProductImagePresets(prod.name, catName, prod.description || '')[0];
      if (!best) continue;
      const uploaded = await this.cloudinaryService.uploadSvgAsPng(best.svg, 'presets', best.key);
      prod.imageUrl = uploaded.url;
      prod.imagePublicId = uploaded.publicId;
      await prod.save();
      updatedCount++;
    }

    return { updatedCount, totalProducts: products.length };
  }

  async create(dto: CreateProductDto, actor: AuthUser) {
    const existingSku = await this.productModel.findOne({ sku: dto.sku.trim() });
    if (existingSku) {
      throw new ConflictException(`SKU "${dto.sku}" already exists`);
    }

    let imageUrl = dto.imageUrl || '';
    let imagePublicId = dto.imagePublicId || '';

    // Auto-match a relevant Cloudinary image if none was manually uploaded
    if (!imageUrl) {
      const cat = await this.categoryModel.findById(dto.categoryId).lean();
      const best = matchProductImagePresets(dto.name, cat?.name || '', dto.description || '')[0];
      if (best) {
        const uploaded = await this.cloudinaryService.uploadSvgAsPng(best.svg, 'presets', best.key);
        imageUrl = uploaded.url;
        imagePublicId = uploaded.publicId;
      }
    }

    const product = await this.productModel.create({
      name: dto.name.trim(),
      sku: dto.sku.trim(),
      categoryId: new Types.ObjectId(dto.categoryId),
      supplierId: dto.supplierId ? new Types.ObjectId(dto.supplierId) : undefined,
      purchasePrice: dto.purchasePrice,
      sellingPrice: dto.sellingPrice,
      stockQty: dto.stockQty,
      reorderLevel: dto.reorderLevel ?? 5,
      description: dto.description?.trim() || '',
      imageUrl: this.cloudinaryService.optimizeUrl(imageUrl),
      imagePublicId,
      isArchived: false,
    });

    if (dto.stockQty > 0) {
      await this.movementModel.create({
        productId: product._id,
        type: StockMovementType.IN,
        quantity: dto.stockQty,
        referenceId: 'OPENING_STOCK',
        note: 'Opening stock on product creation',
        performedBy: new Types.ObjectId(actor.userId),
        timestamp: new Date(),
      });
    }

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'CREATE_PRODUCT',
      entity: 'Product',
      entityId: product._id.toString(),
      newValue: { name: product.name, sku: product.sku, sellingPrice: product.sellingPrice, stockQty: product.stockQty },
    });

    return product;
  }

  async update(id: string, dto: UpdateProductDto, actor: AuthUser) {
    const product = await this.productModel.findById(id);
    if (!product) throw new NotFoundException('Product not found');

    const oldVal = {
      name: product.name,
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice,
      reorderLevel: product.reorderLevel,
      isArchived: product.isArchived,
    };

    const oldPublicId = product.imagePublicId;

    if (dto.name !== undefined) product.name = dto.name.trim();
    if (dto.sku !== undefined) product.sku = dto.sku.trim();
    if (dto.categoryId !== undefined) product.categoryId = new Types.ObjectId(dto.categoryId);
    if (dto.supplierId !== undefined) product.supplierId = dto.supplierId ? new Types.ObjectId(dto.supplierId) : undefined;
    if (dto.purchasePrice !== undefined) product.purchasePrice = dto.purchasePrice;
    if (dto.sellingPrice !== undefined) product.sellingPrice = dto.sellingPrice;
    if (dto.reorderLevel !== undefined) product.reorderLevel = dto.reorderLevel;
    if (dto.description !== undefined) product.description = dto.description.trim();
    if (dto.imageUrl !== undefined) product.imageUrl = this.cloudinaryService.optimizeUrl(dto.imageUrl);
    if (dto.imagePublicId !== undefined) product.imagePublicId = dto.imagePublicId;
    if (dto.isArchived !== undefined) product.isArchived = dto.isArchived;

    await product.save();

    if (
      dto.imagePublicId !== undefined &&
      oldPublicId &&
      oldPublicId !== dto.imagePublicId
    ) {
      await this.cloudinaryService.deleteAsset(oldPublicId);
    }

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: oldVal.sellingPrice !== product.sellingPrice || oldVal.purchasePrice !== product.purchasePrice ? 'PRICE_EDIT' : 'UPDATE_PRODUCT',
      entity: 'Product',
      entityId: id,
      oldValue: oldVal,
      newValue: {
        name: product.name,
        purchasePrice: product.purchasePrice,
        sellingPrice: product.sellingPrice,
        reorderLevel: product.reorderLevel,
        isArchived: product.isArchived,
      },
    });

    return product;
  }

  async archive(id: string, actor: AuthUser) {
    const product = await this.productModel.findByIdAndUpdate(id, { isArchived: true }, { new: true });
    if (!product) throw new NotFoundException('Product not found');
    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'ARCHIVE_PRODUCT',
      entity: 'Product',
      entityId: id,
    });
    return { archived: true, id };
  }
}
