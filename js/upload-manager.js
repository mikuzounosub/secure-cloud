import { encryptAndUpload } from "./file-manager.js";

export async function processFiles(files, onUpdate) {
  const results = [];
  for (const file of files) {
    try {
      await encryptAndUpload(file, (percent, status) => onUpdate(file.name, percent, status));
      results.push({ name: file.name, success: true });
    } catch (error) {
      onUpdate(file.name, 0, `失敗: ${error.message}`);
      results.push({ name: file.name, success: false, error });
    }
  }
  return results;
}
