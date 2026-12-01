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
  arts: { bg: "#7c3aed", fg: "#ffffff" }, // purple
  sauder: { bg: "#15803d", fg: "#ffffff" }, // green
  engineering: { bg: "#dc2626", fg: "#ffffff" }, // red
  science: { bg: "#2563eb", fg: "#ffffff" }, // blue
  library: { bg: "#ffffff", fg: "#0f172a", border: "#cbd5e1" }, // white
  residence: { bg: "#f59e0b", fg: "#1f2937" }, // amber (dorms)
  students: { bg: "#111827", fg: "#ffffff" }, // black (Nest, Life, Brock)
  law: { bg: "#7f1d1d", fg: "#ffffff" }, // maroon
  forestry: { bg: "#14532d", fg: "#ffffff" }, // dark green
  education: { bg: "#db2777", fg: "#ffffff" }, // pink
  pharmacy: { bg: "#0d9488", fg: "#ffffff" }, // teal (health)
  medicine: { bg: "#0d9488", fg: "#ffffff" }, // teal (health)
  culture: { bg: "#92400e", fg: "#ffffff" }, // brown
  outdoor: { bg: "#65a30d", fg: "#ffffff" }, // leaf green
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
