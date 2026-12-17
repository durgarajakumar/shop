import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ExpensesService } from './expenses.service';
import { CashReconciliationDto, CreateExpenseDto } from './expenses.dto';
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
  ) {
    return this.expensesService.findAll({ from, to, category });
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  create(@Body() dto: CreateExpenseDto, @CurrentUser() actor: AuthUser) {
    return this.expensesService.create(dto, actor);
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
