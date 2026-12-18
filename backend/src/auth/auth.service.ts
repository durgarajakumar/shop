import { Injectable, UnauthorizedException, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { User, UserDocument } from '../schemas/user.schema';
import { CreateUserDto, LoginDto, SendStaffBirthdayWishDto, UpdateUserDto } from './auth.dto';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private jwtService: JwtService,
    private configService: ConfigService,
    private auditService: AuditService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.userModel.findOne({ email: dto.email.toLowerCase().trim() });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or inactive account');
    }
    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload = { sub: user._id.toString(), email: user.email, role: user.role };
    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async getProfile(userId: string): Promise<any> {
    const user = await this.userModel.findById(userId).select('-passwordHash').lean();
    if (!user) throw new NotFoundException('User not found');
    return { ...user, id: user._id.toString() };
  }

  async listUsers() {
    return this.userModel.find().select('-passwordHash').sort({ createdAt: -1 }).lean();
  }

  async listStaffDirectory() {
    return this.userModel
      .find()
      .select('name email role phone dateOfBirth isActive birthdayWishedYear birthdayWishedDate birthdayWishedAt createdAt')
      .sort({ role: 1, name: 1 })
      .lean();
  }

  async createUser(dto: CreateUserDto, actor: AuthUser) {
    const existing = await this.userModel.findOne({ email: dto.email.toLowerCase().trim() });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.userModel.create({
      name: dto.name.trim(),
      email: dto.email.toLowerCase().trim(),
      passwordHash,
      role: dto.role,
      phone: dto.phone?.trim() || '',
      dateOfBirth: dto.dateOfBirth?.trim() || '',
      isActive: true,
    });

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'CREATE_USER',
      entity: 'User',
      entityId: created._id.toString(),
      newValue: { name: created.name, email: created.email, role: created.role },
    });

    return {
      _id: created._id,
      name: created.name,
      email: created.email,
      role: created.role,
      phone: created.phone,
      dateOfBirth: created.dateOfBirth,
      isActive: created.isActive,
      createdAt: created.createdAt,
    };
  }

  async updateUser(id: string, dto: UpdateUserDto, actor: AuthUser) {
    const user = await this.userModel.findById(id);
    if (!user) throw new NotFoundException('User not found');

    const oldVal = {
      name: user.name,
      role: user.role,
      phone: user.phone,
      dateOfBirth: user.dateOfBirth,
      isActive: user.isActive,
    };
    if (dto.name !== undefined) user.name = dto.name.trim();
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.phone !== undefined) user.phone = dto.phone.trim();
    if (dto.dateOfBirth !== undefined) user.dateOfBirth = dto.dateOfBirth.trim();
    if (dto.isActive !== undefined) user.isActive = dto.isActive;
    if (dto.password) {
      user.passwordHash = await bcrypt.hash(dto.password, 10);
    }
    await user.save();

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'UPDATE_USER',
      entity: 'User',
      entityId: id,
      oldValue: oldVal,
      newValue: {
        name: user.name,
        role: user.role,
        phone: user.phone,
        dateOfBirth: user.dateOfBirth,
        isActive: user.isActive,
      },
    });

    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      dateOfBirth: user.dateOfBirth,
      birthdayWishedDate: user.birthdayWishedDate,
      birthdayWishedYear: user.birthdayWishedYear,
      birthdayWishedAt: user.birthdayWishedAt,
      isActive: user.isActive,
    };
  }

  async sendStaffBirthdayWish(id: string, dto: SendStaffBirthdayWishDto, actor: AuthUser) {
    const user = await this.userModel.findById(id);
    if (!user) throw new NotFoundException('Staff member not found');

    const todayStr = new Date().toISOString().slice(0, 10);
    const currentYear = new Date().getFullYear();
    const digits = (user.phone || '').replace(/\D/g, '');
    const waPhone = digits.length === 10 ? `91${digits}` : digits;

    const token = this.configService.get<string>('WHATSAPP_CLOUD_TOKEN')?.trim();
    const phoneNumberId = this.configService.get<string>('WHATSAPP_PHONE_NUMBER_ID')?.trim();
    const useCloudApi = dto.channel === 'CLOUD_API' && Boolean(token && phoneNumberId);

    if (dto.channel === 'CLOUD_API' && (!token || !phoneNumberId)) {
      throw new BadRequestException('WhatsApp Cloud API credentials are not configured on the server');
    }

    if (useCloudApi) {
      if (waPhone.length < 10) {
        throw new BadRequestException('Staff member does not have a valid mobile number for WhatsApp Cloud API');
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

    user.birthdayWishedYear = currentYear;
    user.birthdayWishedDate = todayStr;
    user.birthdayWishedAt = new Date();
    await user.save();

    await this.auditService.log({
      userId: actor.userId,
      userName: actor.name,
      action: 'STAFF_BIRTHDAY_WISH_SENT',
      entity: 'User',
      entityId: id,
      newValue: {
        name: user.name,
        phone: user.phone,
        channel: useCloudApi ? 'CLOUD_API' : 'WHATSAPP_WEB',
        wishedDate: todayStr,
      },
    });

    return {
      sent: true,
      mode: useCloudApi ? 'CLOUD_API' : 'WHATSAPP_WEB',
      wishedDate: todayStr,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        dateOfBirth: user.dateOfBirth,
        birthdayWishedYear: user.birthdayWishedYear,
        birthdayWishedDate: user.birthdayWishedDate,
        birthdayWishedAt: user.birthdayWishedAt,
      },
    };
  }
}
