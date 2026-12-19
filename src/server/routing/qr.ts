import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const SIG_LENGTH = 16;

/** 32 random bytes as hex: stored on the vehicle; rotating it kills printed stickers. */
export const newQrSecret = () => randomBytes(32).toString("hex");

/** `base64url(HMAC-SHA256(secret, vehicleId + qrSecret))`, first 16 characters. */
export function signVehicleQr(vehicleId: string, qrSecret: string, secret: string): string {
  return createHmac("sha256", secret).update(vehicleId + qrSecret).digest("base64url").slice(0, SIG_LENGTH);
}

/** Constant-time check of a scanned signature. */
export function verifyVehicleQr(vehicleId: string, qrSecret: string, sig: string, secret: string): boolean {
  const expected = Buffer.from(signVehicleQr(vehicleId, qrSecret, secret));
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The path a sticker encodes: `/scan/v/<vehicleId>?s=<sig>`. */
export const vehicleQrPath = (vehicleId: string, sig: string) => `/scan/v/${vehicleId}?s=${sig}`;
