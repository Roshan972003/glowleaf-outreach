import * as XLSX from "xlsx";

const C = ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"];
const I = ["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"];
const wb = (creators: unknown[][], invites: unknown[][]) => {
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([C, ...creators]), "Creators");
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([I, ...invites]), "Invitations");
  return XLSX.write(w, { type: "buffer", bookType: "xlsx" }) as Buffer;
};
const M = "manager@example.com";

/** 8 creators across 2 campaigns (example.com addresses, so a demo never mails real people). */
export const demoWorkbook = () => wb(
  [["C001", "Riya Kapoor", "riya.kapoor@example.com", "Skincare", 10000, 14000], ["C002", "Arjun Mehta", "arjun.mehta@example.com", "Grooming", 8000, 11000],
   ["C003", "Sana Sheikh", "sana.sheikh@example.com", "Beauty", 12000, 16000], ["C004", "Kabir Rao", "kabir.rao@example.com", "Lifestyle", 6000, 9000],
   ["C005", "Meera Iyer", "meera.iyer@example.com", "Wellness", 9000, 12500], ["C006", "Dev Malhotra", "dev.malhotra@example.com", "Skincare", 7500, 10000],
   ["C007", "Ananya Nair", "ananya.nair@example.com", "Beauty", 11000, 15000], ["C008", "Rohan Desai", "rohan.desai@example.com", "Fitness", 5000, 8000]],
  [["INV-001", "C001", "Glow Serum Launch", "1 Reel and 2 Stories", "2026-12-15", M], ["INV-002", "C002", "Glow Serum Launch", "1 Reel", "2026-12-15", M],
   ["INV-003", "C003", "Glow Serum Launch", "1 Reel and 2 Stories", "2026-12-18", M], ["INV-004", "C004", "Glow Serum Launch", "2 Stories", "2026-12-18", M],
   ["INV-005", "C005", "Hydra Mist Drop", "1 Reel", "2026-12-22", M], ["INV-006", "C006", "Hydra Mist Drop", "1 Reel and 1 Story", "2026-12-22", M],
   ["INV-007", "C007", "Hydra Mist Drop", "1 Reel and 2 Stories", "2026-12-24", M], ["INV-008", "C008", "Hydra Mist Drop", "1 Reel", "2026-12-24", M]],
);

/** Trips several gatekeeper checks at once: bad email, standard > max, unknown creator, blank manager email. */
export const brokenWorkbook = () => wb(
  [["C001", "Riya Kapoor", "riya.kapoor@example.com", "Skincare", 10000, 14000], ["C002", "Arjun Mehta", "not-an-email", "Grooming", 8000, 11000], ["C003", "Sana Sheikh", "sana.sheikh@example.com", "Beauty", 18000, 16000]],
  [["INV-001", "C001", "Glow Serum Launch", "1 Reel", "2026-12-15", M], ["INV-002", "C002", "Glow Serum Launch", "1 Reel", "2026-12-15", M],
   ["INV-003", "C009", "Glow Serum Launch", "1 Reel", "2026-12-15", M], ["INV-004", "C001", "Glow Serum Launch", "1 Reel", "2026-12-15", ""]],
);
