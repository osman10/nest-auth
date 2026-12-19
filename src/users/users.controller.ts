import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { Role } from '../generated/prisma/client.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator/roles.decorator.js';
import { UpdateRoleDto } from './dto/update-role.dto/update-role.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  // Any authenticated user
  @Get('me')
  me(@CurrentUser() user: { id: string }) {
    return this.users.findPublicById(user.id);
  }

  // ADMIN or MODERATOR
  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get()
  findAll() {
    return this.users.findAll();
  }

  // ADMIN only
  @Roles(Role.ADMIN)
  @Patch(':id/role')
  setRole(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.users.update(id, { role: dto.role });
  }
}