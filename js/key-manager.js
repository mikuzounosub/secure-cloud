import { CONFIG } from "./config.js";
import { randomBytes, toBase64, fromBase64, importAesKey, aesEncrypt, aesDecrypt, deriveArgon2id } from "./crypto.js";

let vaultKeys = null;
let recoveryKeyForSession = null;

async function deriveKey(password, salt) {
  const raw = await deriveArgon2id(password, salt, CONFIG.argon2);
  return importAesKey(raw);
}
export async function createVault(password) {
  if (password.length < 12) throw new Error("マスターパスワードは12文字以上にしてください。");
  const vmk = randomBytes(32);
  const passwordSalt = randomBytes(16);
  const recoveryBytes = randomBytes(32);
  const recoveryKey = toBase64(recoveryBytes);
  const passwordKek = await deriveKey(password, passwordSalt);
  const recoveryKek = await importAesKey(recoveryBytes);
  const passwordWrap = await aesEncrypt(passwordKek, vmk, new TextEncoder().encode("secure-cloud-vmk-password-v1"));
  const recoveryWrap = await aesEncrypt(recoveryKek, vmk, new TextEncoder().encode("secure-cloud-vmk-recovery-v1"));
  const config = {
    version: 1, kdf: "Argon2id", kdfParams: CONFIG.argon2, passwordSalt: toBase64(passwordSalt),
    passwordWrap, recoveryWrap, createdAt: new Date().toISOString()
  };
  await setVaultKeys(vmk);
  recoveryKeyForSession = recoveryKey;
  return { config, recoveryKey };
}
export async function unlockVault(password, config) {
  const kek = await deriveKey(password, fromBase64(config.passwordSalt));
  const vmk = await aesDecrypt(kek, config.passwordWrap, new TextEncoder().encode("secure-cloud-vmk-password-v1"));
  await setVaultKeys(vmk);
}
export async function recoverVault(recoveryKey, config) {
  const recoveryKek = await importAesKey(fromBase64(recoveryKey.trim()));
  const vmk = await aesDecrypt(recoveryKek, config.recoveryWrap, new TextEncoder().encode("secure-cloud-vmk-recovery-v1"));
  await setVaultKeys(vmk);
}
async function setVaultKeys(vmk) {
  const hkdf = await crypto.subtle.importKey("raw", vmk, "HKDF", false, ["deriveKey"]);
  const derive = (info) => crypto.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: new TextEncoder().encode(info)
  }, hkdf, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  vaultKeys = {
    metadata: await derive("secure-cloud-metadata-key-v1"),
    wrapping: await derive("secure-cloud-file-key-wrapping-v1")
  };
}
export function getVaultKeys() {
  if (!vaultKeys) throw new Error("Vault is locked.");
  return vaultKeys;
}
export function getRecoveryKeyForSession() { return recoveryKeyForSession; }
export function clearVaultKeys() { vaultKeys = null; recoveryKeyForSession = null; }
export async function wrapFileKey(rawKey, fileId) {
  const { wrapping } = getVaultKeys();
  return aesEncrypt(wrapping, rawKey, new TextEncoder().encode(`file-key:${fileId}`));
}
export async function unwrapFileKey(envelope, fileId) {
  const { wrapping } = getVaultKeys();
  return aesDecrypt(wrapping, envelope, new TextEncoder().encode(`file-key:${fileId}`));
}
