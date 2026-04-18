import { NotFoundException } from '@nestjs/common';
import { Role } from '../enums';

interface AuthUser {
  id: string;
  role: Role;
}

interface ScopedRequest {
  tenantId: string;
  unit?: {
    building?: {
      maintainerId?: string | null;
      ownerId?: string | null;
    } | null;
  } | null;
}

interface ScopedBuilding {
  ownerId?: string | null;
  maintainerId?: string | null;
}

interface ScopedExpense {
  recordedById: string;
  building?: {
    ownerId?: string | null;
    maintainerId?: string | null;
  } | null;
}

const requestNotFound = () => new NotFoundException('Request not found');
const buildingNotFound = () => new NotFoundException('Building not found');
const expenseNotFound = () => new NotFoundException('Expense not found');

export function assertCanAccessRequest(user: AuthUser, request: ScopedRequest): void {
  if (user.role === Role.SUPER_ADMIN) return;
  if (user.role === Role.TENANT && request.tenantId === user.id) return;

  const building = request.unit?.building;
  if (user.role === Role.MAINTAINER && building?.maintainerId === user.id) return;
  if (user.role === Role.LANDLORD && building?.ownerId === user.id) return;

  throw requestNotFound();
}

export function assertCanAccessBuilding(user: AuthUser, building: ScopedBuilding): void {
  if (user.role === Role.SUPER_ADMIN) return;
  if (user.role === Role.MAINTAINER && building.maintainerId === user.id) return;
  if (user.role === Role.LANDLORD && building.ownerId === user.id) return;

  throw buildingNotFound();
}

export function assertCanAccessExpense(user: AuthUser, expense: ScopedExpense): void {
  if (user.role === Role.SUPER_ADMIN) return;
  if (user.role === Role.MAINTAINER && expense.recordedById === user.id) return;

  const building = expense.building;
  if (user.role === Role.LANDLORD && building?.ownerId === user.id) return;
  if (user.role === Role.MAINTAINER && building?.maintainerId === user.id) return;

  throw expenseNotFound();
}
