const enc = new TextEncoder();
const dec = new TextDecoder();

export function randomBytes(length = 32) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}
export function toBase64(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
export function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
export async function importAesKey(raw, usages = ["encrypt", "decrypt"]) {
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, usages);
}
export async function aesEncrypt(key, data, aad = new Uint8Array()) {
  const iv = randomBytes(12);
  const plain = data instanceof Uint8Array ? data : new Uint8Array(data);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad, tagLength: 128 }, key, plain);
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}
export async function aesDecrypt(key, envelope, aad = new Uint8Array()) {
  const plain = await crypto.subtle.decrypt({
    name: "AES-GCM", iv: fromBase64(envelope.iv), additionalData: aad, tagLength: 128
  }, key, fromBase64(envelope.ciphertext));
  return new Uint8Array(plain);
}
export async function encryptJson(key, value, aadText = "secure-cloud-metadata-v1") {
  return aesEncrypt(key, enc.encode(JSON.stringify(value)), enc.encode(aadText));
}
export async function decryptJson(key, envelope, aadText = "secure-cloud-metadata-v1") {
  return JSON.parse(dec.decode(await aesDecrypt(key, envelope, enc.encode(aadText))));
}
export async function deriveArgon2id(password, salt, params) {
  const { argon2id } = await import("../vendor/argon2-loader.js").catch(async () => {
    return import("https://cdn.jsdelivr.net/npm/hash-wasm@4.12.0/dist/index.esm.js");
  });
  const result = await argon2id({
    password, salt, parallelism: params.parallelism, iterations: params.iterations,
    memorySize: params.memorySize, hashLength: params.hashLength, outputType: "binary"
  });
  return new Uint8Array(result);
}
export function encodeUtf8(value) { return enc.encode(value); }
