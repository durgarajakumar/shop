import { Controller, Get, Post, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('dashboard')
  getDashboard(@Query('period') period: 'weekly' | 'monthly' = 'weekly') {
    return this.reportsService.getDashboard(period);
  }

  @Get('summary')
  @Roles(UserRole.ADMIN, UserRole.AUDITOR)
  getSummary(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getAuditorSummary(from, to);
  }

  @Get('export/pdf')
  @Roles(UserRole.ADMIN, UserRole.AUDITOR)
  async exportPdf(
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const buffer = await this.reportsService.generateReportPdf(from, to);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="glorry-bibbles-auditor-report.pdf"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Get('export/excel')
  @Roles(UserRole.ADMIN, UserRole.AUDITOR)
  async exportExcel(
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const buffer = await this.reportsService.generateReportExcel(from, to);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="glorry-bibbles-auditor-report.xlsx"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Post('dispatch')
  @Roles(UserRole.ADMIN, UserRole.AUDITOR)
  dispatch(
    @CurrentUser() actor: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.dispatchAuditorReport(actor, from, to);
  }
}
