// แปลงข้อความ Flex ของ LINE OA ธนาคาร (เช่น KBank Live) ให้เป็นข้อความรูปแบบเดียวกับที่ parseBankMessage อ่านได้
//   บัญชีหลัก(xxx-x-x1123-x) ฝาก/รับเงิน 12.56 บาท (รับโอนเงิน)
//
// เหตุผล: ALT_TEXT ของ Flex ธนาคารมีแค่ "แจ้งเตือนรายการเงินเข้า" ไม่มียอดเงิน ยอดอยู่ใน FLEX_JSON เท่านั้น

/** เก็บข้อความ (type: "text") ทั้งหมดในโครงสร้าง Flex ตามลำดับที่ปรากฏ */
function collectTexts(node, out) {
  if (Array.isArray(node)) {
    for (const n of node) collectTexts(n, out);
  } else if (node && typeof node === "object") {
    if (node.type === "text" && typeof node.text === "string") out.push(node.text.trim());
    for (const v of Object.values(node)) if (typeof v === "object") collectTexts(v, out);
  }
  return out;
}

const valueAfter = (texts, label) => {
  const i = texts.indexOf(label);
  return i >= 0 ? texts[i + 1] : undefined;
};

/** คืนข้อความที่ parseBankMessage อ่านได้ หรือ null ถ้าไม่ใช่แจ้งเตือนเงินเข้า/ออก */
export function flexToBankText(flexJson) {
  let texts;
  try {
    texts = collectTexts(JSON.parse(flexJson), []);
  } catch {
    return null;
  }

  const title = texts[0] ?? "";
  const isIn = title.includes("เงินเข้า");
  const isOut = title.includes("โอน/ถอน");
  if (!isIn && !isOut) return null;

  const mask = valueAfter(texts, isIn ? "เข้าบัญชี" : "จากบัญชี");
  const amount = /([\d,]+\.\d{2})/.exec(valueAfter(texts, "จำนวนเงิน") ?? "")?.[1];
  if (!mask || !amount) return null;

  return isIn
    ? `บัญชีหลัก(${mask}) ฝาก/รับเงิน ${amount} บาท (รับโอนเงิน)`
    : `บัญชีหลัก(${mask}) ถอน/โอนเงิน ${amount} บาท (โอนเงิน)`;
}

/** ข้อความสำหรับส่งเข้าระบบ: ลองอ่านจาก Flex ก่อน ไม่ได้ก็ใช้ ALT_TEXT (กรณี LINE BK Alerts ที่เป็นข้อความตรงๆ) */
export function messageToBankText(msg) {
  const meta = msg.contentMetadata ?? {};
  return (meta.FLEX_JSON && flexToBankText(meta.FLEX_JSON)) || meta.ALT_TEXT || null;
}
