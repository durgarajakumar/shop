import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class CloudinaryService {
  private readonly isConfigured: boolean;

  constructor(private configService: ConfigService) {
    const cloudName = this.configService.get<string>('CLOUDINARY_CLOUD_NAME')?.trim();
    const apiKey = this.configService.get<string>('CLOUDINARY_API_KEY')?.trim();
    const apiSecret = this.configService.get<string>('CLOUDINARY_API_SECRET')?.trim();

    this.isConfigured = Boolean(cloudName && apiKey && apiSecret);
    if (this.isConfigured) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
      });
    }
  }

  getStatus() {
    return {
      configured: this.isConfigured,
      cloudName: this.configService.get<string>('CLOUDINARY_CLOUD_NAME') || null,
      apiKeyConfigured: Boolean(this.configService.get<string>('CLOUDINARY_API_KEY')),
    };
  }

  optimizeUrl(secureUrl: string): string {
    if (!secureUrl || !secureUrl.includes('res.cloudinary.com') || !secureUrl.includes('/image/upload/')) {
      return secureUrl;
    }
    if (secureUrl.includes('/image/upload/f_auto')) return secureUrl;
    return secureUrl.replace('/image/upload/', '/image/upload/f_auto,q_auto,w_800,c_limit/');
  }

  async uploadBuffer(
    buffer: Buffer,
    folder: string,
    originalName = 'file',
    resourceType: 'image' | 'raw' | 'auto' = 'auto',
    options: { publicId?: string; format?: string; overwrite?: boolean } = {},
  ): Promise<{ url: string; publicId: string; storage: 'cloudinary' | 'local' }> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('Empty file buffer');
    }

    if (this.isConfigured) {
      return new Promise((resolve, reject) => {
        const uploadOptions: Record<string, any> = {
          folder: `glorry-bibbles/${folder}`,
          resource_type: resourceType,
          use_filename: true,
          unique_filename: !options.publicId,
        };
        if (options.publicId) {
          uploadOptions.public_id = options.publicId;
          uploadOptions.overwrite = options.overwrite !== false;
        }
        if (options.format) {
          uploadOptions.format = options.format;
        }

        const uploadStream = cloudinary.uploader.upload_stream(
          uploadOptions,
          (error, result) => {
            if (error || !result) {
              return reject(new BadRequestException(`Cloudinary upload failed: ${error?.message || 'Unknown error'}`));
            }
            const url =
              result.resource_type === 'image'
                ? this.optimizeUrl(result.secure_url)
                : result.secure_url;
            resolve({
              url,
              publicId: result.public_id,
              storage: 'cloudinary',
            });
          },
        );
        uploadStream.end(buffer);
      });
    }

    const safeName = `${options.publicId || Date.now()}-${originalName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const baseUploadsDir = process.env.VERCEL
      ? path.join('/tmp', 'uploads')
      : path.join(process.cwd(), 'uploads');
    const uploadDir = path.join(baseUploadsDir, folder);
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, safeName), buffer);
    const port = this.configService.get<string>('PORT') || '4000';
    return {
      url: `http://localhost:${port}/uploads/${folder}/${safeName}`,
      publicId: `local/${folder}/${safeName}`,
      storage: 'local',
    };
  }

  async uploadSvgAsPng(
    svgContent: string,
    folder: string,
    presetKey: string,
  ): Promise<{ url: string; publicId: string; storage: 'cloudinary' | 'local' }> {
    const buffer = Buffer.from(svgContent, 'utf-8');
    if (this.isConfigured) {
      return this.uploadBuffer(buffer, folder, `${presetKey}.svg`, 'image', {
        publicId: presetKey,
        format: 'png',
        overwrite: true,
      });
    }
    return this.uploadBuffer(buffer, folder, `${presetKey}.svg`, 'image', {
      publicId: presetKey,
    });
  }

  async deleteAsset(publicId: string): Promise<{ deleted: boolean }> {
    if (!publicId || publicId.startsWith('glorry-bibbles/presets/')) {
      return { deleted: false };
    }
    if (publicId.startsWith('local/')) {
      const rel = publicId.replace(/^local\//, '');
      const baseUploadsDir = process.env.VERCEL
        ? path.join('/tmp', 'uploads')
        : path.join(process.cwd(), 'uploads');
      const fullPath = path.join(baseUploadsDir, rel);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
        return { deleted: true };
      }
      return { deleted: false };
    }
    if (this.isConfigured) {
      try {
        await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
        return { deleted: true };
      } catch {
        return { deleted: false };
      }
    }
    return { deleted: false };
  }
}
