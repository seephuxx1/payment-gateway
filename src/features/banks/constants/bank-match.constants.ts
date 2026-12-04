import { SENDER_MATCH_BANKS, TESTED_RECEIVER_BANKS } from "@/config/constants";

export interface BankMatchInfo {
  mode: "sender" | "amount";
  summary: string;
  chat?: string;
  fields: string[];
  warning?: string;
}

const SENDER_DETAILS: Record<string, Pick<BankMatchInfo, "chat" | "fields">> = {
  KTB: {
    chat: "Krungthai Connext",
    fields: [
      "ชื่อ-นามสกุลผู้โอน (ช่อง ผู้โอน) เทียบกับชื่อที่ลูกค้าสมัครไว้ คำนำหน้าไม่นับ",
      "ธนาคารต้นทาง (ช่อง จากบัญชี) เช่น KBANK",
      "เลขท้ายบัญชีผู้โอน 4 หลัก (ช่อง จากบัญชี) เช่น XX1233",
    ],
  },
  SCB: {
    chat: "SCB Connect",
    fields: [
      "ชื่อผู้โอนในช่อง จากบัญชี ซึ่ง SCB ตัดให้สั้น แสดงชื่อต้นกับตัวอักษรแรกของนามสกุล เช่น นาย ภูริเดช แ ระบบเทียบชื่อต้นให้ตรง และนามสกุลตรงตัวอักษรแรก",
      "ธนาคารต้นทางเป็นชื่อไทย (ช่อง จากบัญชี บรรทัดล่าง) เช่น กสิกรไทย",
      "เลขท้ายบัญชีผู้โอน 4 หลัก เช่น X-1233",
    ],
  },
};

const CHAT_NAMES: Record<string, string> = { KBANK: "KBank Live" };

export function bankChatName(code: string): string {
  return SENDER_DETAILS[code]?.chat ?? CHAT_NAMES[code] ?? "แชตแจ้งเงินเข้าของธนาคาร";
}

export function bankMatchInfo(code: string): BankMatchInfo {
  const details = SENDER_MATCH_BANKS.includes(code) ? SENDER_DETAILS[code] : undefined;
  if (details) {
    return {
      mode: "sender",
      summary:
        "ลูกค้าโอนจำนวนเท่าไรก็ได้ ไม่ต้องกรอกยอด ไม่ต้องมีเศษสตางค์ ระบบหาว่าเป็นลูกค้าคนไหนจากข้อมูลผู้โอนในข้อความเงินเข้า แล้วเติมเครดิตให้อัตโนมัติ",
      ...details,
    };
  }
  return {
    mode: "amount",
    warning: TESTED_RECEIVER_BANKS.includes(code)
      ? undefined
      : "ธนาคารนี้ยังไม่ได้ทดสอบกับตัวอ่านข้อความเงินเข้า ถ้าข้อความรูปแบบต่างจากกสิกร ระบบอาจอ่านเงินเข้าไม่ได้ ควรลองโอนทดสอบก่อนเปิดใช้งานจริง",
    summary:
      "ข้อความเงินเข้าของธนาคารนี้ไม่บอกว่าใครโอน ลูกค้าต้องกรอกยอดก่อน แล้วโอนตรงทุกสตางค์ตามที่ระบบแจ้ง (มีเศษสตางค์) ระบบหาลูกค้าจากยอดเงินแทน",
    fields: ["ยอดเงินที่ไม่ซ้ำกัน ระบบบวกเศษสตางค์ 1 ถึง 99 สตางค์ ลูกค้าต้องโอนตรงทุกสตางค์"],
  };
}
