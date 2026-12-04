// คลาสที่ใช้ร่วมกันทุกฟอร์ม/ปุ่ม เพื่อให้หน้าตาเหมือนกันทั้งฝั่งลูกค้าและหลังบ้าน

export const labelCls = "mb-1.5 block text-xs font-medium text-black/60";

export const inputCls =
  "h-11 w-full rounded-xl border border-black/10 bg-white px-3.5 text-sm text-ink outline-none transition placeholder:text-black/30 hover:border-black/20 focus:border-black/50 focus:ring-4 focus:ring-black/5";

export const btnPrimary =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink px-5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(11,11,15,0.2)] transition hover:bg-black/80 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50";

export const btnGhost =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:border-black/20 hover:text-ink disabled:opacity-50";

export const errorCls = "rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-inset ring-rose-100";
export const noticeCls = "rounded-xl bg-sky-50 px-3.5 py-2.5 text-sm text-sky-800 ring-1 ring-inset ring-sky-100";
export const warnCls = "rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 ring-1 ring-inset ring-amber-100";
