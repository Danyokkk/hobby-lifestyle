import { createDecipheriv, createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Fernet (as used by 1.0's secret.py): key = urlsafe_b64(sha256(APP_SECRET)). Returns "" when it cannot be read. */
export function fernetDecrypt(token: string, appSecret: string): string {
  try {
    const key = createHash("sha256").update(appSecret).digest();
    const data = Buffer.from(token.replace(/-/g, "+").replace(/_/g, "/"), "base64");
    if (data.length < 57 || data[0] !== 0x80) return "";
    const body = data.subarray(0, data.length - 32);
    const mac = data.subarray(data.length - 32);
    const expected = createHmac("sha256", key.subarray(0, 16)).update(body).digest();
    if (!timingSafeEqual(mac, expected)) return "";
    const iv = data.subarray(9, 25);
    const cipher = data.subarray(25, data.length - 32);
    const d = createDecipheriv("aes-128-cbc", key.subarray(16, 32), iv);
    return Buffer.concat([d.update(cipher), d.final()]).toString("utf8");
  } catch {
    return "";
  }
}
