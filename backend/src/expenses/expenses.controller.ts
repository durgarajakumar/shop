import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { ExpensesService } from './expenses.service';
import { CashReconciliationDto, CreateExpenseDto, UpdateExpenseDto } from './expenses.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('expenses')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get()
  findAll(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('category') category?: string,
    @Query('paymentMethod') paymentMethod?: string,
    @Query('vendor') vendor?: string,
  ) {
    return this.expensesService.findAll({ from, to, category, paymentMethod, vendor });
  }

  @Get('analytics')
  getPowerBiDataset() {
    return this.expensesService.getPowerBiDataset();
  }

  @Get('export/powerbi')
  async exportPowerBi(
    @Res() res: Response,
    @Query('format') format: 'xlsx' | 'csv' = 'xlsx',
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('category') category?: string,
    @Query('paymentMethod') paymentMethod?: string,
    @Query('vendor') vendor?: string,
    @Query('ids') ids?: string,
  ) {
    const chosen = format === 'csv' ? 'csv' : 'xlsx';
    const buffer = await this.expensesService.exportPowerBi(chosen, {
      from,
      to,
      category,
      paymentMethod,
      vendor,
      ids,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    if (chosen === 'csv') {
      res.set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="glorry-bibbles-expenses-powerbi-${stamp}.csv"`,
        'Content-Length': buffer.length,
      });
    } else {
      res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="glorry-bibbles-expenses-powerbi-${stamp}.xlsx"`,
        'Content-Length': buffer.length,
      });
    }
    res.end(buffer);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  create(@Body() dto: CreateExpenseDto, @CurrentUser() actor: AuthUser) {
    return this.expensesService.create(dto, actor);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  update(@Param('id') id: string, @Body() dto: UpdateExpenseDto) {
    return this.expensesService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  remove(@Param('id') id: string) {
    return this.expensesService.remove(id);
  }

  @Get('cash-reconciliation')
  getCashSummary(@Query('date') date?: string) {
    const targetDate = date || new Date().toISOString().slice(0, 10);
    return this.expensesService.getDailyCashSummary(targetDate);
  }

  @Post('cash-reconciliation')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  saveCashRecon(@Body() dto: CashReconciliationDto, @CurrentUser() actor: AuthUser) {
    return this.expensesService.saveCashReconciliation(dto, actor);
  }
}
