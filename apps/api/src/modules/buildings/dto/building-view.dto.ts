import { Building } from '../entities/building.entity';
import { Unit } from '../entities/unit.entity';
import { UnitTenant } from '../entities/unit-tenant.entity';
import { UserPublicView, toUserPublicView } from '../../users/dto/user-public.dto';

export type UnitStatus = 'occupied' | 'vacant';

export interface UnitView {
  id: string;
  label: string;
  floor: number | null;
  rentAmount: number | null;
  status: UnitStatus;
  tenant: UserPublicView | null;
}

export interface BuildingView {
  id: string;
  name: string;
  address: string;
  unitCount: number;
  occupiedCount: number;
}

export interface BuildingDetailView extends BuildingView {
  maintainer: UserPublicView | null;
  units: UnitView[];
  stats: {
    monthlyRent: number;
    monthlyExpenses: number;
  };
}

export function toUnitView(unit: Unit, unitTenants?: UnitTenant[]): UnitView {
  const primary = unitTenants?.find((ut) => ut.isPrimary);
  const status: UnitStatus = primary ? 'occupied' : 'vacant';
  const tenant = primary?.tenant
    ? toUserPublicView(primary.tenant)
    : null;
  return {
    id: unit.id,
    label: unit.unitNumber,
    floor: unit.floor ?? null,
    rentAmount: unit.monthlyRent ? Number(unit.monthlyRent) : null,
    status,
    tenant,
  };
}

export function toBuildingView(
  building: Building,
  opts: { units?: Unit[] | undefined; unitTenantsByUnit?: Map<string, UnitTenant[]> } = {},
): BuildingView {
  const units = opts.units ?? building.units ?? [];
  const unitCount = units.length;
  const occupiedCount = opts.unitTenantsByUnit
    ? units.filter((u) => (opts.unitTenantsByUnit!.get(u.id)?.length ?? 0) > 0).length
    : units.filter((u) => (u.unitTenants?.length ?? 0) > 0).length;
  return {
    id: building.id,
    name: building.name,
    address: building.address,
    unitCount,
    occupiedCount,
  };
}

export function toBuildingDetailView(
  building: Building,
  monthlyExpenses: number,
): BuildingDetailView {
  const units = building.units ?? [];
  const unitViews = units.map((u) => toUnitView(u, u.unitTenants));
  const occupiedCount = unitViews.filter((v) => v.status === 'occupied').length;
  const monthlyRent = units.reduce(
    (sum, u) =>
      sum +
      (u.unitTenants?.some((ut) => ut.isPrimary) && u.monthlyRent
        ? Number(u.monthlyRent)
        : 0),
    0,
  );
  return {
    id: building.id,
    name: building.name,
    address: building.address,
    unitCount: units.length,
    occupiedCount,
    maintainer: building.maintainer
      ? toUserPublicView(building.maintainer)
      : null,
    units: unitViews,
    stats: { monthlyRent, monthlyExpenses },
  };
}
