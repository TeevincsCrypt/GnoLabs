"use client";
import { createStore, get, set, del, keys, entries, setMany, type UseStore } from "idb-keyval";
import type { BuildRecord, DeploymentRecord, DevReport, Project, ProjectSnapshot } from "../types";

/**
 * Browser persistence (IndexedDB). Projects never leave the browser except
 * when the developer runs the toolchain, asks the AI, or deploys.
 */
const base = typeof window !== "undefined" ? createStore("gnolabs", "kv") : undefined;

/**
 * The product was called GnoStudio before, and its data lived in the
 * "gnostudio" database. On first use, copy that data into "gnolabs" and then
 * delete the old database. If copying fails, the old database is kept.
 */
const LEGACY_DB = "gnostudio";
async function migrateLegacy(target: UseStore) {
  try {
    if ((await keys(target)).length > 0) return;
    if (indexedDB.databases && !(await indexedDB.databases()).some((d) => d.name === LEGACY_DB)) return;
    const legacy = createStore(LEGACY_DB, "kv");
    const old = await entries(legacy);
    if (old.length > 0) await setMany(old, target);
    // idb-keyval keeps its connection open, which would block the delete.
    await legacy("readonly", (s) => s.transaction.db.close());
    indexedDB.deleteDatabase(LEGACY_DB);
  } catch {
    // Starting empty is safe; the old database stays where it was.
  }
}
const migrated = base ? migrateLegacy(base) : Promise.resolve();
const store: UseStore | undefined = base && ((mode, cb) => migrated.then(() => base(mode, cb)));

type Listener = () => void;
const listeners = new Map<string, Set<Listener>>();
export function subscribe(topic: string, fn: Listener): () => void {
  if (!listeners.has(topic)) listeners.set(topic, new Set());
  listeners.get(topic)!.add(fn);
  return () => listeners.get(topic)!.delete(fn);
}
function emit(topic: string) {
  listeners.get(topic)?.forEach((f) => f());
  // keep other tabs in sync
  try {
    bc?.postMessage(topic);
  } catch {}
}
const bc = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel("gnolabs") : undefined;
bc?.addEventListener("message", (e) => listeners.get(String(e.data))?.forEach((f) => f()));

export function uid(prefix = ""): string {
  return prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

// ---------- projects ----------

export async function listProjects(): Promise<Project[]> {
  if (!store) return [];
  const ks = (await keys(store)).filter((k) => String(k).startsWith("project:"));
  const all = await Promise.all(ks.map((k) => get<Project>(k, store)));
  return all.filter((p): p is Project => Boolean(p)).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<Project | undefined> {
  if (!store) return undefined;
  return get<Project>(`project:${id}`, store);
}

export async function saveProject(p: Project): Promise<void> {
  await set(`project:${p.id}`, p, store);
  emit("projects");
}

export async function deleteProject(id: string): Promise<void> {
  await del(`project:${id}`, store);
  await del(`snapshots:${id}`, store);
  emit("projects");
}

// ---------- snapshots (history) ----------

const MAX_SNAPSHOTS = 40;

export async function listSnapshots(projectId: string): Promise<ProjectSnapshot[]> {
  return (await get<ProjectSnapshot[]>(`snapshots:${projectId}`, store)) ?? [];
}

export async function addSnapshot(projectId: string, label: string, files: Project["files"]): Promise<void> {
  const list = await listSnapshots(projectId);
  list.unshift({ id: uid("s_"), projectId, label, createdAt: Date.now(), files: structuredClone(files) });
  await set(`snapshots:${projectId}`, list.slice(0, MAX_SNAPSHOTS), store);
  emit(`snapshots:${projectId}`);
}

// ---------- append-only logs ----------

async function pushLog<T extends { id: string }>(key: string, item: T, max: number): Promise<void> {
  const list = (await get<T[]>(key, store)) ?? [];
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = item;
  else list.unshift(item);
  await set(key, list.slice(0, max), store);
  emit(key);
}

export const listBuilds = async () => (await get<BuildRecord[]>("builds", store)) ?? [];
export const addBuild = (b: BuildRecord) => pushLog("builds", b, 300);

export const listReports = async () => (await get<DevReport[]>("reports", store)) ?? [];
export const saveReport = (r: DevReport) => pushLog("reports", r, 60);

export const listDeployments = async () => (await get<DeploymentRecord[]>("deployments", store)) ?? [];
export const saveDeployment = (d: DeploymentRecord) => pushLog("deployments", d, 200);
export async function deleteDeployment(id: string) {
  const list = await listDeployments();
  await set("deployments", list.filter((d) => d.id !== id), store);
  emit("deployments");
}

export async function lensHistory(): Promise<string[]> {
  return (await get<string[]>("lens:history", store)) ?? [];
}
export async function addLensHistory(path: string) {
  const list = (await lensHistory()).filter((p) => p !== path);
  list.unshift(path);
  await set("lens:history", list.slice(0, 20), store);
  emit("lens:history");
}
export async function clearLensHistory() {
  await set("lens:history", [], store);
  emit("lens:history");
}

/** Removes everything GnoLabs stored in this browser. */
export async function clearAll() {
  const ks = await keys(store);
  await Promise.all(ks.map((k) => del(k, store)));
  for (const t of listeners.keys()) emit(t);
}
