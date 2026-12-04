export const BANKS = [
  { code: "KTB", name: "กรุงไทย" },
  { code: "KBANK", name: "กสิกรไทย" },
  { code: "SCB", name: "ไทยพาณิชย์" },
  { code: "BBL", name: "กรุงเทพ" },
  { code: "BAY", name: "กรุงศรีอยุธยา" },
  { code: "TTB", name: "ทหารไทยธนชาต" },
  { code: "GSB", name: "ออมสิน" },
  { code: "BAAC", name: "ธ.ก.ส." },
  { code: "CIMBT", name: "ซีไอเอ็มบี ไทย" },
  { code: "UOB", name: "ยูโอบี" },
  { code: "LHBANK", name: "แลนด์ แอนด์ เฮ้าส์" },
  { code: "KKP", name: "เกียรตินาคินภัทร" },
  { code: "TISCO", name: "ทิสโก้" },
  { code: "ICBC", name: "ไอซีบีซี (ไทย)" },
  { code: "OTHER", name: "อื่นๆ" },
] as const;

export function bankName(code: string): string {
  return BANKS.find((b) => b.code === code)?.name ?? code;
}

export function isBankCode(code: string): boolean {
  return BANKS.some((b) => b.code === code);
}
