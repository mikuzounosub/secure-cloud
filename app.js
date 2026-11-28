import { initializeAuth, login, getAccount, logout } from "./auth.js";
import { createVault, unlockVault, getVaultKeys } from "./key-manager.js";
import { loadVaultConfig, saveVaultConfig, loadIndex, getIndex } from "./storage.js";
import { processFiles } from "./upload-manager.js";
import { downloadAndDecrypt, removeItem, renameItem, toggleFavorite, moveToTrash } from "./file-manager.js";
import { restoreWithRecoveryKey, currentRecoveryKey } from "./recovery.js";
import { lockSession } from "./session.js";
import { getAppRoot } from "./onedrive.js";

const $ = id => document.getElementById(id);
let vaultConfig = null;
let currentPage = "Dashboard";
let gridMode = false;
let toastTimer;

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 3400);
}
function show(view) {
  ["login-view","unlock-view","recovery-view","dashboard-view"].forEach(id => $(id).classList.add("hidden"));
  $(view).classList.remove("hidden");
}
function bytes(value) {
  if (value < 1024) return `${value} B`;
  const units = ["KB","MB","GB","TB"]; let n=value/1024, i=0;
  while(n>=1024 && i<units.length-1){n/=1024;i++}
  return `${n.toFixed(1)} ${units[i]}`;
}
function safeText(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

async function start() {
  try {
    const account = await initializeAuth();
    if (!account) { show("login-view"); return; }
    vaultConfig = await loadVaultConfig();
    $("unlock-description").textContent = vaultConfig ? "マスターパスワードを入力してください。" : "初回利用です。12文字以上のマスターパスワードを設定してください。";
    $("unlock-button").textContent = vaultConfig ? "Vaultを開く" : "Vaultを作成";
    show("unlock-view");
  } catch (error) { show("login-view"); toast(error.message); }
}
async function unlock(event) {
  event.preventDefault();
  const password = $("master-password").value;
  const button = $("unlock-button"); button.disabled = true;
  try {
    if (vaultConfig) await unlockVault(password, vaultConfig);
    else {
      const created = await createVault(password);
      vaultConfig = created.config;
      await saveVaultConfig(vaultConfig);
      $("recovery-display").textContent = created.recoveryKey;
      $("recovery-dialog").showModal();
      toast("Vaultを作成しました。リカバリーキーを必ず保管してください。");
    }
    await loadIndex();
    await getAppRoot();
    $("drive-status").textContent = "接続済み — Secure Cloud App Folder";
    show("dashboard-view");
    await render();
  } catch (error) { toast(`認証または初期化に失敗しました: ${error.message}`); }
  finally { button.disabled = false; }
}
function iconFor(item) {
  if (item.type.startsWith("image/")) return "▧";
  if (item.type.startsWith("video/")) return "▶";
  if (item.type.includes("pdf")) return "▤";
  return "◇";
}
async function render() {
  const index = getIndex();
  let items = currentPage === "Trash" ? index.items.filter(x => x.trashed) : index.items.filter(x => !x.trashed);
  if (currentPage === "Favorites") items = items.filter(x => x.favorite);
  if (currentPage === "Recent") items = [...items].sort((a,b)=>new Date(b.modified)-new Date(a.modified)).slice(0,12);
  const query = $("search-input").value.trim().toLowerCase();
  if (query) items = items.filter(x => x.name.toLowerCase().includes(query));
  const sort = $("sort-select").value;
  items.sort((a,b)=>sort==="date" ? new Date(b.modified)-new Date(a.modified) : sort==="size" ? b.size-a.size : a.name.localeCompare(b.name,"ja"));
  $("page-title").textContent = currentPage;
  $("list-heading").textContent = currentPage === "Dashboard" ? "Recent files" : currentPage;
  $("settings-panel").classList.toggle("hidden", currentPage !== "Settings");
  $("drop-zone").classList.toggle("hidden", currentPage === "Settings" || currentPage === "Trash");
  $("files-section").classList.toggle("hidden", currentPage === "Settings");
  $("file-list").classList.toggle("grid-mode", gridMode);
  $("list-view-button").classList.toggle("active", !gridMode);
  $("grid-view-button").classList.toggle("active", gridMode);
  $("item-count").textContent = index.items.filter(x=>!x.trashed).length;
  $("storage-used").textContent = bytes(index.items.filter(x=>!x.trashed).reduce((s,x)=>s+x.size,0));
  $("file-count-label").textContent = `${items.length} items`;
  $("empty-state").classList.toggle("hidden", items.length !== 0);
  $("file-list").innerHTML = items.map(item => `
    <div class="file-row" data-id="${safeText(item.id)}">
      <div class="file-main"><div class="file-icon">${iconFor(item)}</div><div style="min-width:0"><div class="file-name">${safeText(item.name)} ${item.favorite?"<span style='color:#e6c477'>★</span>":""}</div><div class="file-sub">${safeText(item.type)}</div></div></div>
      <div class="file-meta">${bytes(item.size)}</div><div class="file-meta">${new Date(item.modified).toLocaleDateString("ja-JP")}</div>
      <button class="more-button" data-action="menu" aria-label="操作">⋯</button>
    </div>`).join("");
  $("file-list").querySelectorAll(".more-button").forEach(button => button.addEventListener("click", () => itemMenu(button.closest(".file-row").dataset.id)));
}
async function itemMenu(id) {
  const item = getIndex().items.find(x=>x.id===id); if(!item)return;
  const action = prompt(`「${item.name}」の操作を入力してください:\n1 = ダウンロード\n2 = 名前変更\n3 = お気に入り切替\n4 = ゴミ箱へ移動\n5 = 完全削除`);
  try {
    if(action==="1") {
      const blob=await downloadAndDecrypt(item), url=URL.createObjectURL(blob), a=document.createElement("a");
      a.href=url; a.download=item.name; a.click(); URL.revokeObjectURL(url);
    } else if(action==="2") {
      const name=prompt("新しいファイル名",item.name); if(name?.trim()) await renameItem(item,name.trim());
    } else if(action==="3") await toggleFavorite(item);
    else if(action==="4") await moveToTrash(item);
    else if(action==="5" && confirm("OneDriveから暗号化データを完全削除します。よろしいですか？")) await removeItem(item);
    await render();
  } catch(error){toast(error.message)}
}
async function upload(files) {
  if(!files?.length)return;
  $("upload-panel").classList.remove("hidden");
  const transfer = new Map();
  const result = await processFiles(files, (name, percent, status) => {
    transfer.set(name,{percent,status});
    $("transfer-list").innerHTML = [...transfer.entries()].map(([n,v])=>`<div class="transfer-row"><div class="transfer-top"><span>${safeText(n)}</span><span>${safeText(v.status)} · ${v.percent}%</span></div><div class="progress"><span style="width:${v.percent}%"></span></div></div>`).join("");
  });
  await render();
  toast(`${result.filter(x=>x.success).length}/${result.length} 件のアップロードが完了しました。`);
}
$("login-button").addEventListener("click",()=>login().catch(e=>toast(e.message)));
$("unlock-form").addEventListener("submit",unlock);
$("toggle-password").addEventListener("click",()=>{$("master-password").type=$("master-password").type==="password"?"text":"password"});
$("recovery-link").addEventListener("click",()=>show("recovery-view"));
$("back-to-unlock").addEventListener("click",()=>show("unlock-view"));
$("recovery-form").addEventListener("submit",async e=>{
  e.preventDefault(); try {
    if(!vaultConfig) throw new Error("Vault設定がありません。");
    await restoreWithRecoveryKey($("recovery-input").value,vaultConfig);
    await loadIndex(); show("dashboard-view"); await render(); toast("復旧しました。");
  }catch(error){toast(`復旧できません: ${error.message}`)}
});
$("upload-button").addEventListener("click",()=>$("file-input").click());
$("file-input").addEventListener("change",e=>{upload(e.target.files);e.target.value=""});
$("drop-zone").addEventListener("dragover",e=>{e.preventDefault();$("drop-zone").classList.add("drag-over")});
$("drop-zone").addEventListener("dragleave",()=>$("drop-zone").classList.remove("drag-over"));
$("drop-zone").addEventListener("drop",e=>{e.preventDefault();$("drop-zone").classList.remove("drag-over");upload(e.dataTransfer.files)});
$("new-folder-button").addEventListener("click",()=>toast("フォルダ管理は次の実装段階で有効化します。"));
$("search-input").addEventListener("input",()=>render().catch(e=>toast(e.message)));
$("sort-select").addEventListener("change",()=>render().catch(e=>toast(e.message)));
$("list-view-button").addEventListener("click",()=>{gridMode=false;render()});
$("grid-view-button").addEventListener("click",()=>{gridMode=true;render()});
document.querySelectorAll(".nav-item[data-page]").forEach(button=>button.addEventListener("click",()=>{
  currentPage=button.dataset.page;
  document.querySelectorAll(".nav-item[data-page]").forEach(x=>x.classList.toggle("active",x===button));
  $("sidebar").classList.remove("open"); render().catch(e=>toast(e.message));
}));
$("mobile-menu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
$("lock-button").addEventListener("click",()=>{lockSession();show("unlock-view");$("master-password").value=""});
$("logout-button").addEventListener("click",async()=>{lockSession();await logout()});
$("account-button").addEventListener("click",()=>toast(getAccount()?.username||"Microsoft account"));
$("clear-transfers").addEventListener("click",()=>$("transfer-list").replaceChildren());
$("close-recovery").addEventListener("click",()=>$("recovery-dialog").close());
$("copy-recovery").addEventListener("click",async()=>{await navigator.clipboard.writeText($("recovery-display").textContent);toast("リカバリーキーをコピーしました。")});
$("download-recovery").addEventListener("click",()=>{const key=currentRecoveryKey();if(key){$("recovery-display").textContent=key;$("recovery-dialog").showModal()}else toast("このセッションではキーを再表示できません。初回作成時に保管したキーを使用してください。")});
start();
