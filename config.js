export const CONFIG = Object.freeze({
  clientId: "YOUR_ENTRA_APPLICATION_CLIENT_ID",
  authority: "https://login.microsoftonline.com/common",
  redirectUri: window.location.origin + window.location.pathname,
  graphBase: "https://graph.microsoft.com/v1.0",
  scopes: ["User.Read", "Files.ReadWrite.AppFolder"],
  appFolderName: "Secure Cloud",
  indexFileName: "vault-index.enc",
  configFileName: "vault-config.json",
  // hash-wasm is pinned to a specific release. Self-host this dependency for production.
  argon2Module: "https://cdn.jsdelivr.net/npm/hash-wasm@4.12.0/dist/index.esm.js",
  argon2: { iterations: 3, memorySize: 65536, parallelism: 1, hashLength: 32 }
});
