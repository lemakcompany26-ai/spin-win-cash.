
import crypto from "node:crypto";

function getKey() {
  const value = process.env.PAYOUT_ENCRYPTION_KEY || "";

  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error("PAYOUT_ENCRYPTION_KEY must contain 64 hexadecimal characters.");
  }

  return Buffer.from(value, "hex");
}

export function encryptPayoutDetails(details) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);

  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(details), "utf8"),
    cipher.final()
  ]);

  const tag = cipher.getAuthTag();

  return [
    iv.toString("hex"),
    tag.toString("hex"),
    encrypted.toString("hex")
  ].join(":");
}

export function decryptPayoutDetails(value) {
  const parts = String(value || "").split(":");

  if (parts.length !== 3) {
    throw new Error("Invalid encrypted payout details.");
  }

  const [ivHex, tagHex, encryptedHex] = parts;

  if (
    !/^[a-f0-9]{24}$/i.test(ivHex) ||
    !/^[a-f0-9]{32}$/i.test(tagHex) ||
    !/^(?:[a-f0-9]{2})+$/i.test(encryptedHex)
  ) {
    throw new Error("Invalid encrypted payout format.");
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(ivHex, "hex")
  );

  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, "hex")),
    decipher.final()
  ]);

  return JSON.parse(decrypted.toString("utf8"));
}
