import { CONFIG } from "./config.js";
import { getAccessToken } from "./auth.js";

async function graph(path, options = {}) {
  const token = await getAccessToken();
  const response = await fetch(`${CONFIG.graphBase}${path}`, {
    ...options, headers: { Authorization: `Bearer ${token}`, ...(options.body instanceof Blob ? { "Content-Type": "application/octet-stream" } : {}), ...options.headers }
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Microsoft Graph API error (${response.status}): ${detail.slice(0, 300)}`);
  }
  if (response.status === 204) return null;
  const type = response.headers.get("content-type") || "";
  return type.includes("json") ? response.json() : response.arrayBuffer();
}
export async function getAppRoot() { return graph("/me/drive/special/approot"); }
export async function listAppFiles() { return graph("/me/drive/special/approot/children?$top=200"); }
export async function downloadObject(itemId) { return graph(`/me/drive/items/${encodeURIComponent(itemId)}/content`); }
export async function uploadObject(name, blob, existingId = null) {
  const root = await getAppRoot();
  const safeName = encodeURIComponent(name);
  const path = existingId
    ? `/me/drive/items/${encodeURIComponent(existingId)}/content`
    : `/me/drive/items/${encodeURIComponent(root.id)}:/${safeName}:/content`;
  const token = await getAccessToken();
  const response = await fetch(`${CONFIG.graphBase}${path}`, {
    method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" }, body: blob
  });
  if (!response.ok) throw new Error(`Upload failed (${response.status}): ${(await response.text()).slice(0,250)}`);
  return response.json();
}
export async function deleteObject(itemId) {
  return graph(`/me/drive/items/${encodeURIComponent(itemId)}`, { method: "DELETE" });
}
export async function createFolder(name) {
  const root = await getAppRoot();
  return graph(`/me/drive/items/${encodeURIComponent(root.id)}/children`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "rename" })
  });
}
export async function getDriveQuota() {
  const data = await graph("/me/drive?$select=quota");
  return data.quota;
}
