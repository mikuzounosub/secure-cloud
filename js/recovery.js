import { recoverVault, getRecoveryKeyForSession } from "./key-manager.js";
export async function restoreWithRecoveryKey(value, config) {
  await recoverVault(value, config);
}
export function currentRecoveryKey() { return getRecoveryKeyForSession(); }
