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
      unit: { building: { maintainerId: 'maint-1' } },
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
  });

  describe('assertCanAccessBuilding', () => {
    const building = { maintainerId: 'maint-1' };

    it('allows SUPER_ADMIN', () => {
      expect(() => assertCanAccessBuilding(user('anyone', Role.SUPER_ADMIN), building)).not.toThrow();
    });

    it('allows assigned maintainer', () => {
      expect(() => assertCanAccessBuilding(user('maint-1', Role.MAINTAINER), building)).not.toThrow();
    });

    it('rejects unassigned maintainer', () => {
      expect(() => assertCanAccessBuilding(user('maint-2', Role.MAINTAINER), building)).toThrow(NotFoundException);
    });

    it('rejects a tenant', () => {
      expect(() => assertCanAccessBuilding(user('tenant-1', Role.TENANT), building)).toThrow(NotFoundException);
    });
  });

  describe('assertCanAccessExpense', () => {
    const expense = {
      recordedById: 'maint-1',
      building: { maintainerId: 'maint-1' },
    };

    it('allows the recording maintainer', () => {
      expect(() => assertCanAccessExpense(user('maint-1', Role.MAINTAINER), expense)).not.toThrow();
    });

    it('rejects a different maintainer on a different building', () => {
      expect(() =>
        assertCanAccessExpense(user('maint-2', Role.MAINTAINER), {
          ...expense,
          building: { maintainerId: 'maint-other' },
        }),
      ).toThrow(NotFoundException);
    });

    it('allows SUPER_ADMIN', () => {
      expect(() => assertCanAccessExpense(user('anyone', Role.SUPER_ADMIN), expense)).not.toThrow();
    });

    it('rejects a tenant', () => {
      expect(() => assertCanAccessExpense(user('tenant-1', Role.TENANT), expense)).toThrow(NotFoundException);
    });
  });
});
