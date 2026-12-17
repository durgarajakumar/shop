import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Category, CategoryDocument } from '../schemas/category.schema';
import { Product, ProductDocument } from '../schemas/product.schema';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category.name) private categoryModel: Model<CategoryDocument>,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
  ) {}

  async findAll(includeArchived = false): Promise<any> {
    const filter = includeArchived ? {} : { isActive: true };
    const [categories, counts] = await Promise.all([
      this.categoryModel.find(filter).sort({ name: 1 }).lean(),
      this.productModel.aggregate([
        { $match: { isArchived: false } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map<string, number>();
    for (const c of counts) {
      if (c._id) countMap.set(c._id.toString(), c.count);
    }

    return categories.map((cat) => ({
      ...cat,
      productCount: countMap.get(cat._id.toString()) || 0,
    }));
  }

  async create(dto: CreateCategoryDto) {
    const exists = await this.categoryModel.findOne({
      name: { $regex: new RegExp(`^${dto.name.trim()}$`, 'i') },
    });
    if (exists) {
      throw new ConflictException(`Category "${dto.name}" already exists`);
    }
    return this.categoryModel.create({
      name: dto.name.trim(),
      description: dto.description?.trim() || '',
      isActive: true,
    });
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const category = await this.categoryModel.findById(id);
    if (!category) throw new NotFoundException('Category not found');

    if (dto.name !== undefined) category.name = dto.name.trim();
    if (dto.description !== undefined) category.description = dto.description.trim();
    if (dto.isActive !== undefined) category.isActive = dto.isActive;
    return category.save();
  }
}
