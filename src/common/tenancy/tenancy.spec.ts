import { NotFoundException } from '@nestjs/common';
import { Role } from '../enums';
import {
  assertCanAccessBuilding,
  assertCanAccessExpense,
  assertCanAccessRequest,
} from './tenancy';

const user = (id: string, role: Role) => ({ id, role });

describe('tenancy', () => {
  describe('assertCanAccessRequest', () => {
    const request = {
      tenantId: 'tenant-1',
      unit: { building: { maintainerId: 'maint-1', ownerId: 'owner-1' } },
    };

    it('allows SUPER_ADMIN', () => {
      expect(() => assertCanAccessRequest(user('anyone', Role.SUPER_ADMIN), request)).not.toThrow();
    });

    it('allows the owning tenant', () => {
      expect(() => assertCanAccessRequest(user('tenant-1', Role.TENANT), request)).not.toThrow();
    });

    it('rejects a different tenant with 404', () => {
      expect(() => assertCanAccessRequest(user('tenant-2', Role.TENANT), request)).toThrow(NotFoundException);
    });

    it('allows the assigned maintainer', () => {
      expect(() => assertCanAccessRequest(user('maint-1', Role.MAINTAINER), request)).not.toThrow();
    });

    it('rejects a different maintainer', () => {
      expect(() => assertCanAccessRequest(user('maint-2', Role.MAINTAINER), request)).toThrow(NotFoundException);
    });

    it('allows the owning landlord', () => {
      expect(() => assertCanAccessRequest(user('owner-1', Role.LANDLORD), request)).not.toThrow();
    });

    it('rejects a different landlord', () => {
      expect(() => assertCanAccessRequest(user('owner-2', Role.LANDLORD), request)).toThrow(NotFoundException);
    });
  });

  describe('assertCanAccessBuilding', () => {
    const building = { ownerId: 'owner-1', maintainerId: 'maint-1' };

    it('allows SUPER_ADMIN', () => {
      expect(() => assertCanAccessBuilding(user('anyone', Role.SUPER_ADMIN), building)).not.toThrow();
    });

    it('allows assigned maintainer', () => {
      expect(() => assertCanAccessBuilding(user('maint-1', Role.MAINTAINER), building)).not.toThrow();
    });

    it('rejects unassigned maintainer', () => {
      expect(() => assertCanAccessBuilding(user('maint-2', Role.MAINTAINER), building)).toThrow(NotFoundException);
    });

    it('allows owner', () => {
      expect(() => assertCanAccessBuilding(user('owner-1', Role.LANDLORD), building)).not.toThrow();
    });

    it('rejects a tenant', () => {
      expect(() => assertCanAccessBuilding(user('tenant-1', Role.TENANT), building)).toThrow(NotFoundException);
    });
  });

  describe('assertCanAccessExpense', () => {
    const expense = {
      recordedById: 'maint-1',
      building: { ownerId: 'owner-1', maintainerId: 'maint-1' },
    };

    it('allows the recording maintainer', () => {
      expect(() => assertCanAccessExpense(user('maint-1', Role.MAINTAINER), expense)).not.toThrow();
    });

    it('rejects a different maintainer on a different building', () => {
      expect(() =>
        assertCanAccessExpense(user('maint-2', Role.MAINTAINER), {
          ...expense,
          building: { ownerId: 'owner-1', maintainerId: 'maint-other' },
        }),
      ).toThrow(NotFoundException);
    });

    it('allows the building owner', () => {
      expect(() => assertCanAccessExpense(user('owner-1', Role.LANDLORD), expense)).not.toThrow();
    });

    it('rejects a different owner', () => {
      expect(() => assertCanAccessExpense(user('owner-2', Role.LANDLORD), expense)).toThrow(NotFoundException);
    });

    it('rejects a tenant', () => {
      expect(() => assertCanAccessExpense(user('tenant-1', Role.TENANT), expense)).toThrow(NotFoundException);
    });
  });
});
