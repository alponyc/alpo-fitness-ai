// Where a coach flag sends you, per the Figma wiring map:
// injury/vault flags open the MD Vault; food/protein/water flags open the
// Ledger that produced them; milestones and everything else open Check-In.
export function flagDestination(flagType: string): string {
  switch (flagType) {
    case "injury_risk":
      return "/medical";
    case "inflammatory_food":
    case "low_protein":
    case "water_spike":
      return "/ledger";
    default:
      return "/check-in";
  }
}
