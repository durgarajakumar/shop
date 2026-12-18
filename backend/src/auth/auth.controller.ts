import { Controller, Post, Get, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CreateUserDto, LoginDto, SendStaffBirthdayWishDto, UpdateUserContactDto, UpdateUserDto } from './auth.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getProfile(user.userId);
  }

  @Get('staff')
  @UseGuards(JwtAuthGuard)
  listStaffDirectory() {
    return this.authService.listStaffDirectory();
  }

  @Get('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  listUsers() {
    return this.authService.listUsers();
  }

  @Post('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  createUser(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthUser) {
    return this.authService.createUser(dto, actor);
  }

  @Patch('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  updateUser(@Param('id') id: string, @Body() dto: UpdateUserDto, @CurrentUser() actor: AuthUser) {
    return this.authService.updateUser(id, dto, actor);
  }

  @Patch('users/:id/contact')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  updateStaffContact(
    @Param('id') id: string,
    @Body() body: UpdateUserContactDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.authService.updateUser(
      id,
      { phone: body.phone, dateOfBirth: body.dateOfBirth },
      actor,
    );
  }

  @Post('users/:id/birthday-wish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  sendStaffBirthdayWish(
    @Param('id') id: string,
    @Body() dto: SendStaffBirthdayWishDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.authService.sendStaffBirthdayWish(id, dto, actor);
  }
}
