import { Controller, Get, Post, Patch, Body, Param, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { CustomersService } from './customers.service';
import { BroadcastOfferDto, CollectDueDto, CreateCustomerDto, SendBirthdayWishDto, UpdateCustomerDto } from './customers.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('customers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  findAll(@Query('search') search?: string) {
    return this.customersService.findAll(search);
  }

  @Get('export/excel')
  async exportExcel(@Res() res: Response) {
    const buffer = await this.customersService.exportCustomersExcel();
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="glorry-bibbles-customers-${dateStamp}.xlsx"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Get('lookup')
  lookupByPhone(@Query('phone') phone: string) {
    return this.customersService.lookupByPhone(phone);
  }

  @Get('birthdays/upcoming')
  getUpcomingBirthdays(@Query('days') days?: string) {
    return this.customersService.getUpcomingBirthdays(days ? Number(days) : 3);
  }

  @Get('offers/status')
  getOfferConfigStatus() {
    return this.customersService.getOfferConfigStatus();
  }

  @Get('offers/campaigns')
  listOfferCampaigns() {
    return this.customersService.listOfferCampaigns();
  }

  @Post('offers/broadcast')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  broadcastOffer(@Body() dto: BroadcastOfferDto, @CurrentUser() actor: AuthUser) {
    return this.customersService.broadcastOffer(dto, actor);
  }

  @Post(':id/birthday-done')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  markBirthdayDone(
    @Param('id') id: string,
    @Body('targetYear') targetYear: number | undefined,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.customersService.markBirthdayDone(id, targetYear, actor);
  }

  @Post(':id/birthday-wish')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  sendBirthdayWish(
    @Param('id') id: string,
    @Body() dto: SendBirthdayWishDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.customersService.sendBirthdayWish(id, dto, actor);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.customersService.findOneWithHistory(id);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  create(@Body() dto: CreateCustomerDto) {
    return this.customersService.create(dto);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.customersService.update(id, dto);
  }

  @Post(':id/collect-due')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  collectDue(@Param('id') id: string, @Body() dto: CollectDueDto, @CurrentUser() actor: AuthUser) {
    return this.customersService.collectDue(id, dto, actor);
  }
}
