const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateMemberInput(input: { name: string; email: string }): string | null {
  if (!input.name.trim() || input.name.trim().length > 60) return "กรุณากรอกชื่อ (ไม่เกิน 60 ตัวอักษร)";
  if (!EMAIL_PATTERN.test(input.email.trim()) || input.email.length > 120) return "อีเมลไม่ถูกต้อง";
  return null;
}

export function validateRoleName(name: string): string | null {
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 30) return "ชื่อบทบาทต้องยาว 2–30 ตัวอักษร";
  return null;
}
