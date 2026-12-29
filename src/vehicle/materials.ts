/** Nominal handbook densities (kg/m^3). Real stock varies by supplier; weigh parts and use a mass override. */
export const MATERIALS = {
  cardboard: { name: "Cardboard / kraft tube", density: 680 },
  plywood: { name: "Birch plywood", density: 630 },
  balsa: { name: "Balsa", density: 160 },
  polystyrene: { name: "Polystyrene", density: 1050 },
  abs: { name: "ABS", density: 1050 },
  pla: { name: "PLA (solid print)", density: 1240 },
  petg: { name: "PETG (solid print)", density: 1270 },
  pvc: { name: "PVC", density: 1390 },
  fiberglass: { name: "Fiberglass (G10)", density: 1850 },
  carbon: { name: "Carbon fiber composite", density: 1600 },
  aluminium: { name: "Aluminium 6061", density: 2700 },
  steel: { name: "Steel", density: 7850 },
} as const;

export const density = (id: string): number => (MATERIALS as Record<string, { density: number }>)[id]?.density ?? MATERIALS.cardboard.density;
