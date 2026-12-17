import { Controller, Get, Patch, Post, Body, UseGuards } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { UpdateSettingsDto } from './settings.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Patch()
  @Roles(UserRole.ADMIN)
  updateSettings(@Body() dto: UpdateSettingsDto, @CurrentUser() actor: AuthUser) {
    return this.settingsService.updateSettings(dto, actor);
  }

  @Get('audit-logs')
  @Roles(UserRole.ADMIN, UserRole.AUDITOR)
  getAuditLogs() {
    return this.settingsService.getAuditLogs();
  }

  @Post('clear-dummy-data')
  @Roles(UserRole.ADMIN)
  clearDummyData(@CurrentUser() actor: AuthUser) {
    return this.settingsService.clearDummyData(actor);
  }
}
