import { randomBytes, toBase64, importAesKey, aesEncrypt, aesDecrypt } from "./crypto.js";
import { wrapFileKey, unwrapFileKey } from "./key-manager.js";
import { getIndex, saveIndex } from "./storage.js";
import { uploadObject, downloadObject, deleteObject } from "./onedrive.js";

export async function encryptAndUpload(file, onProgress = () => {}) {
  onProgress(5, "暗号化準備");
  const fileId = crypto.randomUUID();
  const rawKey = randomBytes(32);
  const fileKey = await importAesKey(rawKey);
  const plain = await file.arrayBuffer();
  onProgress(25, "AES-256-GCM暗号化中");
  const envelope = await aesEncrypt(fileKey, new Uint8Array(plain), new TextEncoder().encode(`secure-cloud-file-v1:${fileId}`));
  const objectName = `${toBase64(randomBytes(18)).replace(/[+/=]/g,"").slice(0,24)}.scf`;
  const wrappedKey = await wrapFileKey(rawKey, fileId);
  const payload = { version: 1, fileId, iv: envelope.iv, ciphertext: envelope.ciphertext, wrappedKey };
  const blob = new Blob([JSON.stringify(payload)], { type: "application/octet-stream" });
  onProgress(60, "暗号化データをOneDriveへ送信中");
  const driveItem = await uploadObject(objectName, blob);
  const index = getIndex();
  index.items.push({
    id: fileId, objectId: driveItem.id, objectName, name: file.name, type: file.type || "application/octet-stream",
    size: file.size, modified: new Date().toISOString(), favorite: false, trashed: false
  });
  await saveIndex();
  onProgress(100, "完了");
  return fileId;
}
export async function downloadAndDecrypt(item) {
  const bytes = await downloadObject(item.objectId);
  const payload = JSON.parse(new TextDecoder().decode(bytes));
  if (payload.fileId !== item.id) throw new Error("ファイルIDが一致しません。改ざんの可能性があります。");
  const rawKey = await unwrapFileKey(payload.wrappedKey, item.id);
  const fileKey = await importAesKey(rawKey);
  const plain = await aesDecrypt(fileKey, payload, new TextEncoder().encode(`secure-cloud-file-v1:${item.id}`));
  return new Blob([plain], { type: item.type || "application/octet-stream" });
}
export async function removeItem(item) {
  await deleteObject(item.objectId);
  const index = getIndex();
  index.items = index.items.filter(x => x.id !== item.id);
  await saveIndex();
}
export async function renameItem(item, name) {
  item.name = name;
  item.modified = new Date().toISOString();
  await saveIndex();
}
export async function toggleFavorite(item) {
  item.favorite = !item.favorite;
  await saveIndex();
}
export async function moveToTrash(item) {
  item.trashed = true;
  item.modified = new Date().toISOString();
  await saveIndex();
}
