import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { Product, ProductDocument } from '../schemas/product.schema';
import { StockMovement, StockMovementDocument, StockMovementType } from '../schemas/stock-movement.schema';
import { StockAdjustmentDto } from './inventory.dto';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class InventoryService {
  constructor(
    @InjectConnection() private connection: Connection,
    @InjectModel(Product.name) private productModel: Model<ProductDocument>,
    @InjectModel(StockMovement.name) private movementModel: Model<StockMovementDocument>,
    private auditService: AuditService,
  ) {}

  async getMovements(productId?: string, limit = 150) {
    const filter = productId ? { productId: new Types.ObjectId(productId) } : {};
    return this.movementModel
      .find(filter)
      .populate('productId', 'name sku stockQty imageUrl categoryId')
      .populate('performedBy', 'name role')
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();
  }

  async adjustStock(dto: StockAdjustmentDto, actor: AuthUser) {
    const session = await this.connection.startSession();
    try {
      let updatedProduct: ProductDocument | null = null;
      await session.withTransaction(async () => {
        const product = await this.productModel.findById(dto.productId).session(session);
        if (!product) throw new NotFoundException('Product not found');

        const oldQty = product.stockQty;
        let delta = dto.quantity;

        if (dto.type === StockMovementType.OUT) {
          if (product.stockQty < dto.quantity) {
            throw new BadRequestException(`Insufficient stock for ${product.name}. Available: ${product.stockQty}`);
          }
          delta = -dto.quantity;
        } else if (dto.type === StockMovementType.ADJUSTMENT) {
          // For ADJUSTMENT, quantity sets new stock or adds? Let's treat quantity as target if note says SET, or allow positive restock; better: allow positive add/set cleanly via dedicated sign or note. Here StockAdjustmentDto has Min(1), so let's handle IN / RETURN as +qty, OUT as -qty, and ADJUSTMENT as setting exact stockQty OR adding. Actually, in UI, "Manual Adjustment" lets you set exact stock count! Let's check: if dto.note starts with 'SET:', set exact; otherwise add. Even cleaner: let's support exact set if referenceId === 'SET_STOCK' or delta. Let's make IN/RETURN add, OUT subtract, ADJUSTMENT add unless referenceId === 'EXACT'.
          if (dto.referenceId === 'EXACT') {
            delta = dto.quantity - oldQty;
          }
        }

        product.stockQty = oldQty + delta;
        if (product.stockQty < 0) {
          throw new BadRequestException('Stock quantity cannot become negative');
        }
        updatedProduct = await product.save({ session });

        await this.movementModel.create(
          [
            {
              productId: product._id,
              type: dto.type,
              quantity: Math.abs(delta),
              referenceId: dto.referenceId || dto.type,
              note: dto.note || `${dto.type} (${oldQty} -> ${product.stockQty})`,
              performedBy: new Types.ObjectId(actor.userId),
              timestamp: new Date(),
            },
          ],
          { session },
        );

        await this.auditService.log({
          userId: actor.userId,
          userName: actor.name,
          action: `STOCK_${dto.type}`,
          entity: 'Product',
          entityId: product._id.toString(),
          oldValue: { stockQty: oldQty },
          newValue: { stockQty: product.stockQty, note: dto.note },
        });
      });

      return updatedProduct;
    } finally {
      await session.endSession();
    }
  }
}
