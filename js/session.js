import { clearVaultKeys } from "./key-manager.js";
import { resetIndex } from "./storage.js";
export function lockSession() {
  clearVaultKeys();
  resetIndex();
  // JS cannot guarantee physical zeroization of immutable strings or browser-managed crypto objects.
}
