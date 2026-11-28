import { CONFIG } from "./config.js";

let msalInstance;
let account;

export async function initializeAuth() {
  if (!window.msal?.PublicClientApplication) throw new Error("MSAL.jsを読み込めません。ネットワークまたはCDN設定を確認してください。");
  msalInstance = new msal.PublicClientApplication({
    auth: { clientId: CONFIG.clientId, authority: CONFIG.authority, redirectUri: CONFIG.redirectUri, navigateToLoginRequestUrl: false },
    cache: { cacheLocation: "sessionStorage", storeAuthStateInCookie: false }
  });
  await msalInstance.initialize();
  const result = await msalInstance.handleRedirectPromise();
  account = result?.account || msalInstance.getAllAccounts()[0] || null;
  if (account) msalInstance.setActiveAccount(account);
  return account;
}

export async function login() {
  if (CONFIG.clientId.startsWith("YOUR_")) throw new Error("js/config.jsにMicrosoft EntraのClient IDを設定してください。");
  await msalInstance.loginRedirect({ scopes: CONFIG.scopes });
}

export function getAccount() { return account || msalInstance?.getActiveAccount() || null; }

export async function getAccessToken() {
  const active = getAccount();
  if (!active) throw new Error("Microsoftアカウントでログインしてください。");
  try {
    const result = await msalInstance.acquireTokenSilent({ account: active, scopes: CONFIG.scopes });
    return result.accessToken;
  } catch {
    await msalInstance.acquireTokenRedirect({ account: active, scopes: CONFIG.scopes });
    throw new Error("認証画面へ移動しています。");
  }
}

export async function logout() {
  const active = getAccount();
  account = null;
  if (msalInstance) await msalInstance.logoutRedirect({ account: active });
}
