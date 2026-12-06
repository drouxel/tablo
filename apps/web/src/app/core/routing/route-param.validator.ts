import { entityIdSchema, tournamentIdSchema } from '@tablo/contracts';

export const MINIMUM_TABLE_NUMBER = 1;
export const MAXIMUM_TABLE_NUMBER = 64;

export function isTournamentIdParam(routeParam: string | null): boolean {
  return tournamentIdSchema.safeParse(routeParam).success;
}

export function isTableNumberParam(routeParam: string | null): boolean {
  if (routeParam === null) {
    return false;
  }
  const tableNumber = Number(routeParam);
  return (
    Number.isInteger(tableNumber) &&
    String(tableNumber) === routeParam &&
    tableNumber >= MINIMUM_TABLE_NUMBER &&
    tableNumber <= MAXIMUM_TABLE_NUMBER
  );
}

export function isEntityIdParam(routeParam: string | null): boolean {
  return entityIdSchema.safeParse(routeParam).success;
}
