import { CONFIG } from "./config.js";
import { getVaultKeys } from "./key-manager.js";
import { encryptJson, decryptJson } from "./crypto.js";
import { listAppFiles, downloadObject, uploadObject } from "./onedrive.js";

let indexCache = null;
let indexDriveItemId = null;

export async function loadVaultConfig() {
  const listing = await listAppFiles();
  const item = listing.value.find(x => x.name === CONFIG.configFileName);
  if (!item) return null;
  const bytes = await downloadObject(item.id);
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function saveVaultConfig(config) {
  const listing = await listAppFiles();
  const existing = listing.value.find(x => x.name === CONFIG.configFileName);
  const blob = new Blob([JSON.stringify(config)], { type: "application/octet-stream" });
  await uploadObject(CONFIG.configFileName, blob, existing?.id);
}
export async function loadIndex() {
  const listing = await listAppFiles();
  const item = listing.value.find(x => x.name === CONFIG.indexFileName);
  if (!item) { indexCache = { version: 1, items: [] }; indexDriveItemId = null; return indexCache; }
  const bytes = await downloadObject(item.id);
  const envelope = JSON.parse(new TextDecoder().decode(bytes));
  indexCache = await decryptJson(getVaultKeys().metadata, envelope, "secure-cloud-index-v1");
  indexDriveItemId = item.id;
  return indexCache;
}
export async function saveIndex() {
  if (!indexCache) indexCache = { version: 1, items: [] };
  const envelope = await encryptJson(getVaultKeys().metadata, indexCache, "secure-cloud-index-v1");
  const blob = new Blob([JSON.stringify(envelope)], { type: "application/octet-stream" });
  const result = await uploadObject(CONFIG.indexFileName, blob, indexDriveItemId);
  indexDriveItemId = result.id;
}
export function getIndex() {
  if (!indexCache) throw new Error("Index not loaded.");
  return indexCache;
}
export function resetIndex() { indexCache = null; indexDriveItemId = null; }
