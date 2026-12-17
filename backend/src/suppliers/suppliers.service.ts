import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Supplier, SupplierDocument } from '../schemas/supplier.schema';
import { CreateSupplierDto, UpdateSupplierDto } from './suppliers.dto';

@Injectable()
export class SuppliersService {
  constructor(@InjectModel(Supplier.name) private supplierModel: Model<SupplierDocument>) {}

  findAll() {
    return this.supplierModel.find().sort({ name: 1 }).lean();
  }

  create(dto: CreateSupplierDto) {
    return this.supplierModel.create({
      name: dto.name.trim(),
      phone: dto.phone.trim(),
      email: dto.email?.trim() || '',
      address: dto.address?.trim() || '',
      gstin: dto.gstin?.trim().toUpperCase() || '',
    });
  }

  async update(id: string, dto: UpdateSupplierDto) {
    const supplier = await this.supplierModel.findByIdAndUpdate(
      id,
      { $set: dto },
      { new: true },
    );
    if (!supplier) throw new NotFoundException('Supplier not found');
    return supplier;
  }

  async remove(id: string) {
    const deleted = await this.supplierModel.findByIdAndDelete(id);
    if (!deleted) throw new NotFoundException('Supplier not found');
    return { deleted: true, id };
  }
}
