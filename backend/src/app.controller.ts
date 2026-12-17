import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  getStatus() {
    return {
      status: 'OK',
      service: 'Glorry Bibbles Shop Management API',
      websiteUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
      message: 'Backend API is running. Open http://localhost:3000 to use the website.',
    };
  }

  @Get('health')
  health() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
