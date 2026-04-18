import { Injectable } from '@nestjs/common';
import { BuildingsService } from '../buildings/buildings.service';
import { ExpensesService } from '../expenses/expenses.service';
import { User } from '../users/entities/user.entity';

@Injectable()
export class OwnerService {
  constructor(
    private readonly buildingsService: BuildingsService,
    private readonly expensesService: ExpensesService,
  ) {}

  async getDashboard(user: User) {
    const buildings = await this.buildingsService.findAllByOwnerForDashboard(user.id);

    const buildingIds = buildings.map((b) => b.id);
    const expenseSummaries = await this.expensesService.getSummariesByBuildings(buildingIds);

    const buildingSummaries = buildings.map((building) => {
      const totalUnits = building.units.length;
      const occupiedUnits = building.occupiedUnitCount;
      const totalMonthlyRent = building.units.reduce(
        (sum, u) => sum + (u.monthlyRent ? Number(u.monthlyRent) : 0),
        0,
      );

      return {
        id: building.id,
        name: building.name,
        address: building.address,
        maintainer: building.maintainer
          ? { id: building.maintainer.id, name: building.maintainer.name }
          : null,
        totalUnits,
        occupiedUnits,
        vacantUnits: totalUnits - occupiedUnits,
        occupancyRate: totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0,
        totalMonthlyRent,
        expenses: expenseSummaries[building.id],
      };
    });

    const totals = buildingSummaries.reduce(
      (acc, b) => ({
        totalUnits: acc.totalUnits + b.totalUnits,
        occupiedUnits: acc.occupiedUnits + b.occupiedUnits,
        totalMonthlyRent: acc.totalMonthlyRent + b.totalMonthlyRent,
        totalExpenses: acc.totalExpenses + b.expenses.totalAmount,
      }),
      { totalUnits: 0, occupiedUnits: 0, totalMonthlyRent: 0, totalExpenses: 0 },
    );

    return {
      buildings: buildingSummaries,
      totals: {
        ...totals,
        vacantUnits: totals.totalUnits - totals.occupiedUnits,
        netIncome: totals.totalMonthlyRent - totals.totalExpenses,
      },
    };
  }
}
