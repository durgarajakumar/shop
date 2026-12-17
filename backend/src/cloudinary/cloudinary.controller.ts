import {
  Controller,
  Post,
  Get,
  Delete,
  UseInterceptors,
  UploadedFile,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CloudinaryService } from './cloudinary.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('upload')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CloudinaryController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  @Get('status')
  getStatus() {
    return this.cloudinaryService.getStatus();
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    }),
  )
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Query('folder') folder = 'general',
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const allowedFolders = ['products', 'receipts', 'logos', 'invoices', 'general'];
    const targetFolder = allowedFolders.includes(folder) ? folder : 'general';
    return this.cloudinaryService.uploadBuffer(file.buffer, targetFolder, file.originalname, 'auto');
  }

  @Delete()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  deleteFile(@Query('publicId') publicId: string) {
    if (!publicId) throw new BadRequestException('publicId is required');
    return this.cloudinaryService.deleteAsset(publicId);
  }
}
