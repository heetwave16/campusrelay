// byok.js - persistent browser-side BYOK profile storage.
//
// Profiles stay in origin-local storage. Each tab pins a complete setup.
import {endpoint,modelId} from './catalog.js'
import { normalizeModelName } from "./model.js";

const STORE_KEY = "nsweb-byok-profiles-v1";
const TAB_KEY_ITEM = "nsweb-byok-tab-key";
// Older pages and the service's shared-key script keep a key here with no router.
const LOOSE_KEY_ITEM = "nsweb-byok-key";
const TAB_ROUTER_ITEM = "nsweb-byok-router";
const TAB_MODEL_ITEM = "nsweb-byok-model";
const VERSION = 1;
const MAX_PROFILES = 12;

const emptyStore = () => ({ version: VERSION, selectedId: "", updatedAt: "", profiles: [] });

export function loadByokStore() {
  const store = readLocalStore();
  if (store) {
    try {
      if (localStorage.getItem(STORE_KEY) !== JSON.stringify(store)) saveByokStore(store);
    } catch {}
  }
  return store || emptyStore();
}

export function getSelectedByokProfile(store = loadByokStore()) {
  if (!store.selectedId) return null;
  return store.profiles.find((p) => p.id === store.selectedId) || null;
}

export function upsertByokProfile(profile, { select = true } = {}) {
  const store = loadByokStore();
  const now = new Date().toISOString();
  const id = profile.id || newProfileId();
  const existing = store.profiles.find((p) => p.id === id) || {};
  const next = normalizeProfile({ ...existing, ...profile, id, updatedAt: now });
  if (!next) return { store, profile: null };

  const profiles = [next, ...store.profiles.filter((p) => p.id !== id)]
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))
    .slice(0, MAX_PROFILES);
  const nextStore = {
    version: VERSION,
    selectedId: select ? id : store.selectedId,
    updatedAt: now,
    profiles,
  };
  saveByokStore(nextStore);
  return { store: nextStore, profile: next };
}

export function deleteByokProfile(id) {
  const store = loadByokStore();
  const profiles = store.profiles.filter((p) => p.id !== id);
  const nextStore = {
    version: VERSION,
    selectedId: store.selectedId === id ? (profiles[0]?.id || "") : store.selectedId,
    updatedAt: new Date().toISOString(),
    profiles,
  };
  saveByokStore(nextStore);
  return nextStore;
}

export function selectByokProfile(id) {
  const store = loadByokStore();
  const selectedId = store.profiles.some((p) => p.id === id) ? id : "";
  const nextStore = { ...store, selectedId, updatedAt: new Date().toISOString() };
  saveByokStore(nextStore);
  return nextStore;
}

export function guessByokProfileName({ router, model } = {}) {
  const hay = `${router || ""} ${model || ""}`.toLowerCase();
  if (/localhost|127\.0\.0\.1|\[::1\]|:11434|:12434|ollama|docker/.test(hay)) return "Local LLM";
  if (/anthropic|claude/.test(hay)) return "Anthropic";
  if (/openrouter/.test(hay)) return "OpenRouter";
  if (/openai|gpt-/.test(hay)) return "OpenAI";
  return model || "LLM setup";
}

export function providerRouter(key, router) {
  if (endpoint(key)) return endpoint(key);
  return resolveByokRouter(router);
}

export function resolveByokRouter(router) {
  const value = String(router || "").trim();
  if (!value) return "";
  try {
    const host = new URL(value).hostname;
    if (["api.otari.ai", "eu.api.otari.ai"].includes(host)) return "https://" + host + "/api/v1";
  } catch {}
  if (value.startsWith("/") && typeof location !== "undefined") {
    try { return new URL(value, location.origin).toString().replace(/\/$/, ""); } catch {}
  }
  return value;
}

export function portableByokRouter(router) {
  const value = String(router || "").trim();
  if (!value || typeof location === "undefined") return value;
  try {
    const url = new URL(value, location.origin);
    const path = url.pathname.replace(/\/$/, "");
    if (url.origin === location.origin && path === "/byok/v1") {
      return "/byok/v1";
    }
  } catch {}
  return value;
}

// CampusRelay local privacy change: never copy model credentials between origins.
export function canUseByokCookie() { return false; }

// Keep the key, router and model of the setup applied in this tab. Router and
// model are stored even when empty, so the tab never takes them from another
// setup. A null setup clears the tab's copy, and the saved profile applies again.
export function saveTabByokSetup(setup) {
  clearTabByokSetup();
  if (!setup) return;
  try {
    if (setup.key) {
      sessionStorage.setItem(TAB_KEY_ITEM, setup.key);
    }
    sessionStorage.setItem(TAB_MODEL_ITEM, setup.model || "");
    // Written last, because it marks the setup as complete.
    sessionStorage.setItem(TAB_ROUTER_ITEM, providerRouter(setup.key || "", setup.router));
  } catch {
    // Never leave part of a setup behind.
    clearTabByokSetup();
  }
}

// Remove this tab's applied setup and any loose key.
function clearTabByokSetup() {
  // Each item separately, so one failure does not keep the others.
  for (const name of [TAB_ROUTER_ITEM, TAB_MODEL_ITEM, TAB_KEY_ITEM, LOOSE_KEY_ITEM]) {
    try { sessionStorage.removeItem(name); } catch {}
  }
}

// Never pair a key from one setup with another provider.
export function loadTabByokSetup(savedProfile = getSelectedByokProfile()) {
  let key = "";
  let router = null;
  let model = "";
  try {
    key = sessionStorage.getItem(TAB_KEY_ITEM) || "";
    router = sessionStorage.getItem(TAB_ROUTER_ITEM);
    model = sessionStorage.getItem(TAB_MODEL_ITEM) || "";
  } catch {}
  // The router item marks a setup applied in this tab, even when it is empty.
  if (router !== null) {
    const base = providerRouter(key, router);
    const setup = {key, router:base, model:modelId(model,base)};
    if (model !== setup.model || base !== router) saveTabByokSetup(setup);
    return setup;
  }
  return {
    key: savedProfile?.key || "",
    router: resolveByokRouter(savedProfile?.router || ""),
    model: savedProfile?.model || "",
  };
}

function saveByokStore(store) {
  const normalized = normalizeStore(store);
  try { localStorage.setItem(STORE_KEY, JSON.stringify(normalized)); } catch {}
}

function readLocalStore() {
  try { return normalizeStore(JSON.parse(localStorage.getItem(STORE_KEY) || "null")); } catch { return null; }
}

function normalizeStore(raw) {
  if (!raw || typeof raw !== "object") return null;
  const profiles = (Array.isArray(raw.profiles) ? raw.profiles : [])
    .map(normalizeProfile)
    .filter(Boolean)
    .slice(0, MAX_PROFILES);
  const selectedId = profiles.some((p) => p.id === raw.selectedId) ? String(raw.selectedId) : "";
  return {
    version: VERSION,
    selectedId,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
    profiles,
  };
}

function normalizeProfile(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim() || newProfileId();
  const key = String(raw.key || "");
  const router = providerRouter(key, raw.router);
  const model = modelId(normalizeModelName(raw.model), router);
  const runner = !!raw.runner;
  const name = String(raw.name || guessByokProfileName({ router, model })).trim().slice(0, 80);
  if (!key && !model && !router) return null;
  return {
    id,
    name: name || "LLM setup",
    key,
    model,
    router,
    runner,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
  };
}

function newProfileId() {
  try { if (crypto?.randomUUID) return crypto.randomUUID(); } catch {}
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
