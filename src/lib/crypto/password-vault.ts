import crypto from "node:crypto";

const PREFIX = "v1:";

function getVaultKey(): Buffer {
  const secret =
    process.env.PASSWORD_VAULT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "attendx-local-dev-vault-key-do-not-use-in-prod";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptVaultPassword(plainText: string | null | undefined): string | null {
  if (!plainText) return null;
  const iv = crypto.randomBytes(12);
  const key = getVaultKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptVaultPassword(cipherPayload: string | null | undefined): string | null {
  if (!cipherPayload || !cipherPayload.startsWith(PREFIX)) return null;
  try {
    const rest = cipherPayload.slice(PREFIX.length);
    const parts = rest.split(":");
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, encHex] = parts;
    const key = getVaultKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}
