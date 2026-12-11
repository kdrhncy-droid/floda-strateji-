import type { NationalFocusBranch } from "../../../data/nationalFocusCatalog";

export type FocusEmblemKind =
  | "crown"
  | "factory"
  | "anvil"
  | "city"
  | "shipyard"
  | "helm"
  | "supply"
  | "academy"
  | "sword"
  | "scale"
  | "trade"
  | "globe"
  | "landmark"
  | "cannon"
  | "fortress";

export function getFocusEmblemKind(
  focusId: string,
  branch: NationalFocusBranch
): FocusEmblemKind {
  if (focusId.includes("workshops") || focusId.includes("mod1")) return "factory";
  if (focusId.includes("arsenals") || focusId.includes("tur_2") || focusId.includes("mod2") || focusId.includes("ger_2")) {
    return "cannon";
  }
  if (focusId.includes("civil_boom") || focusId.includes("civil_export")) return "city";
  if (
    focusId.includes("total_industry") ||
    focusId.includes("nav_") ||
    focusId.includes("_uk_1") ||
    focusId.includes("_3a") ||
    focusId.includes("east_2")
  ) {
    return "shipyard";
  }
  if (focusId.includes("fortified") || focusId.includes("fra_2") || focusId.includes("_3b")) {
    return "fortress";
  }
  if (focusId.includes("conscription") || focusId.includes("rus_1")) return "helm";
  if (focusId.includes("logistics") || focusId.includes("arsenal_supply") || focusId.includes("rus_2")) {
    return "supply";
  }
  if (focusId.includes("officer_corps") || focusId.includes("ger_1") || focusId.includes("academy")) {
    return "academy";
  }
  if (focusId.includes("grand_offensive") || focusId.includes("elite_guard") || focusId.includes("rus_3")) {
    return "sword";
  }
  if (focusId.includes("reform") || focusId.includes("tur_1") || focusId.includes("embassy_web")) {
    return "scale";
  }
  if (focusId.includes("trade") || focusId.includes("central_mint") || focusId.includes("uk_2")) {
    return "trade";
  }
  if (focusId.includes("geopolitics")) return "globe";
  if (focusId.includes("war_economy")) return "anvil";
  if (focusId.includes("maritime_empire")) return "globe";
  if (focusId.includes("combined_arms")) return "sword";
  if (focusId.includes("grand_hegemony_apex") || focusId.includes("hegemony") || focusId.includes("tur_3") || focusId.includes("uk_4")) {
    return "crown";
  }
  if (focusId.includes("ger_3") || focusId.includes("usa_")) return "landmark";

  switch (branch) {
    case "INDUSTRIAL":
      return "anvil";
    case "DOCTRINE":
      return "sword";
    case "NAVAL_AIR":
      return "shipyard";
    case "STATECRAFT":
      return "scale";
    default:
      return "crown";
  }
}
