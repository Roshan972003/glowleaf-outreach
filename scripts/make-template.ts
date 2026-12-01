import * as XLSX from "xlsx";
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
  { creator_id: "C001", name: "Riya Kapoor", email: "riya.kapoor@example.com", niche: "Skincare", standard_fee: 10000, max_fee: 14000 },
]), "Creators");
XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
  { invite_id: "INV-001", creator_id: "C001", campaign: "Glow Serum Launch", deliverables: "1 Reel and 2 Stories", post_deadline: "2026-12-15", manager_email: "manager@example.com" },
]), "Invitations");
XLSX.writeFile(wb, "public/Glowleaf_Input_Template.xlsx");
