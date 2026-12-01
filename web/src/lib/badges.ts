/**
 * Map badges for study-spot buildings: short acronym in faculty colours.
 * Original designs (plain text + colour), not official UBC/faculty logos.
 */
export interface Badge {
  text: string;
  bg: string;
  fg: string;
  border?: string;
}

const F = {
  library: { bg: "#0055B7", fg: "#ffffff" }, // UBC blue
  sauder: { bg: "#ffffff", fg: "#0a7d3b", border: "#0a7d3b" }, // white + green
  engineering: { bg: "#c8102e", fg: "#ffffff" }, // red
  science: { bg: "#1d4ed8", fg: "#ffffff", border: "#93c5fd" },
  arts: { bg: "#7c3aed", fg: "#ffffff" },
  law: { bg: "#1e293b", fg: "#f2c94c" },
  forestry: { bg: "#14532d", fg: "#ffffff" },
  education: { bg: "#ea580c", fg: "#ffffff" },
  pharmacy: { bg: "#0f766e", fg: "#ffffff" },
  medicine: { bg: "#0e7490", fg: "#ffffff" },
  students: { bg: "#111827", fg: "#ffffff" }, // AMS / student life
  residence: { bg: "#ffffff", fg: "#6d28d9", border: "#6d28d9" },
  culture: { bg: "#b45309", fg: "#ffffff" },
  outdoor: { bg: "#15803d", fg: "#ffffff" },
};

const BY_CODE: Record<string, [string, keyof typeof F]> = {
  IBLC: ["IKB", "library"], KLIB: ["KOER", "library"], WLIB: ["WOOD", "library"], ACEN: ["ASIAN", "library"],
  FNLH: ["XWI", "culture"], SCRF: ["EDUC", "education"], DLAM: ["SAUDER", "sauder"], ANGU: ["SAUDER", "sauder"],
  ALRD: ["LAW", "law"], NEST: ["NEST", "students"], LIFE: ["LIFE", "students"], BRCK: ["BROCK", "students"],
  UCEN: ["UCEN", "students"], ALSC: ["SCI", "science"], BUCH: ["ARTS", "arts"], IRSC: ["IRSHDC", "culture"],
  LSC: ["LSC", "medicine"], CBH: ["CBH", "medicine"], PHRM: ["PHARM", "pharmacy"],
  ICCS: ["CS", "science"], ESB: ["ESB", "science"], HEBB: ["HEBB", "science"], AERL: ["AERL", "science"],
  BETY: ["BEATY", "science"], CIRS: ["CIRS", "science"],
  EDC: ["ENG", "engineering"], KAIS: ["ENG", "engineering"], ESC: ["ENG", "engineering"], CHBE: ["CHBE", "engineering"],
  MCLD: ["ECE", "engineering"], FSC: ["FOR", "forestry"],
  ORCH: ["ORCH", "residence"], PCW: ["PNDR", "residence"], BRCN: ["BROCK", "residence"], WGR1: ["GAGE", "residence"],
  VNR03: ["VANIER", "residence"], TPR1: ["TOTEM", "residence"], MAR3: ["MARINE", "residence"], EXCH: ["EXCH", "residence"],
  NITO: ["NITOBE", "outdoor"],
};

export function buildingBadge(code: string | null | undefined): Badge | null {
  if (!code) return null;
  const hit = BY_CODE[code];
  if (!hit) return { text: code.slice(0, 5), ...F.library };
  return { text: hit[0], ...F[hit[1]] };
}
