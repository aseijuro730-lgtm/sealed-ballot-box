import { createRequire } from "node:module";
// SDK 0.0.2 ESM entry hits "Dynamic require of fs" under Node; its CJS entry works.
const { encryptData, decrypt } = createRequire(import.meta.url)("@shutter-network/shutter-sdk");
import { randomHex32, toHex, fromHex } from "./ballot.mjs";

export const NETWORKS = {
  gnosis: {
    apiBase: "https://shutter-api.shutter.network/api",
    // Address the Shutter API registers identities from (per shutter-api README).
    apiAddress: "0x228DefCF37Da29475F0EE2B9E4dfAeDc3b0746bc",
    registry: "0x694e5de9345d39C148DA90e6939A3fd2142267D9",
  },
  chiado: {
    apiBase: "https://shutter-api.chiado.staging.shutter.network/api",
    apiAddress: "0xd150bbf86C686de1a25820A94c2C2397e0bC54ab",
    registry: "0x2693a4Fb363AdD4356e6b80Ac5A27fF05FeA6D9F",
  },
};

async function api(network, path, init) {
  const base = NETWORKS[network]?.apiBase;
  if (!base) throw new Error(`unknown network: ${network} (use gnosis|chiado)`);
  const headers = { "Content-Type": "application/json", ...(init?.headers ?? {}) };
  // Optional free-tier raise: SHUTTER_API_KEY is read from env, never printed.
  if (process.env.SHUTTER_API_KEY) headers.Authorization = `Bearer ${process.env.SHUTTER_API_KEY}`;
  const res = await fetch(`${base}${path}`, { ...init, headers, redirect: "follow" });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!res.ok) throw new Error(`Shutter API ${path} -> HTTP ${res.status}: ${text.slice(0, 300)}`);
  return body?.message ?? body; // live API wraps payloads in { message: { ... } }
}

/** Register a time-trigger identity. Free: the API account submits the registry tx. */
export async function registerIdentity(network, decryptionTimestamp, identityPrefix = randomHex32()) {
  return api(network, "/time/register_identity", {
    method: "POST",
    body: JSON.stringify({ decryptionTimestamp, identityPrefix }),
  });
}

export async function getEncryptionData(network, identityPrefix) {
  const q = new URLSearchParams({ address: NETWORKS[network].apiAddress, identityPrefix });
  return api(network, `/time/get_data_for_encryption?${q}`);
}

export async function getDecryptionKey(network, identity) {
  const q = new URLSearchParams({ identity });
  return api(network, `/time/get_decryption_key?${q}`);
}

/** Encrypt a UTF-8 string locally with the Shutter SDK. Plaintext never leaves this machine. */
export async function encryptText(text, encryptionData) {
  // Verified live 2026-12-18: the SDK preimage must be the 32-byte `identity`.
  // The API's `epoch_id` is already the hashed P1 point; feeding it to the SDK
  // double-hashes it and the released decryption key cannot open the ciphertext.
  const identityPreimage = encryptionData.identity;
  const sigma = randomHex32();
  return encryptData(toHex(text), identityPreimage, encryptionData.eon_key, sigma);
}

export async function decryptText(ciphertext, decryptionKey) {
  return fromHex(await decrypt(ciphertext, decryptionKey));
}
