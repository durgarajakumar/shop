import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ProductsService } from './products.service';
import { CreateProductDto, UpdateProductDto } from './products.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../schemas/user.schema';

@Controller('products')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  findAll(
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('lowStock') lowStock?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.productsService.findAll({
      search,
      categoryId,
      lowStock: lowStock === 'true',
      includeArchived: includeArchived === 'true',
    });
  }

  @Get('image-suggestions')
  getSuggestions(
    @Query('name') name = '',
    @Query('category') category = '',
    @Query('description') description = '',
  ) {
    return this.productsService.getSuggestions(name, category, description);
  }

  @Post('apply-suggested-image')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  applySuggestedImage(@Body('presetKey') presetKey: string) {
    return this.productsService.applySuggestedImage(presetKey);
  }

  @Post('populate-missing-images')
  @Roles(UserRole.ADMIN)
  populateMissingImages() {
    return this.productsService.populateMissingImages();
  }

  @Get(':identifier')
  findOne(@Param('identifier') identifier: string) {
    return this.productsService.findBySkuOrId(identifier);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  create(@Body() dto: CreateProductDto, @CurrentUser() actor: AuthUser) {
    return this.productsService.create(dto, actor);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN, UserRole.STAFF)
  update(@Param('id') id: string, @Body() dto: UpdateProductDto, @CurrentUser() actor: AuthUser) {
    return this.productsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  archive(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    return this.productsService.archive(id, actor);
  }
}
