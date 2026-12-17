import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditLog, AuditLogDocument } from '../schemas/audit-log.schema';

export interface LogAuditParams {
  userId?: string;
  userName?: string;
  action: string;
  entity: string;
  entityId?: string;
  oldValue?: Record<string, any> | null;
  newValue?: Record<string, any> | null;
}

@Injectable()
export class AuditService {
  constructor(@InjectModel(AuditLog.name) private auditModel: Model<AuditLogDocument>) {}

  async log(params: LogAuditParams): Promise<void> {
    await this.auditModel.create({
      userId: params.userId ? new Types.ObjectId(params.userId) : undefined,
      userName: params.userName || 'System',
      action: params.action,
      entity: params.entity,
      entityId: params.entityId || '',
      oldValue: params.oldValue ?? null,
      newValue: params.newValue ?? null,
      timestamp: new Date(),
    });
  }

  async findRecent(limit = 100) {
    return this.auditModel.find().sort({ timestamp: -1 }).limit(limit).lean();
  }
}
