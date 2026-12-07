"use client";
/**
 * One entry point for running learner code in any of the five languages.
 * DAX and M run in-process; SQL runs in SQLite/WASM; Python runs in Pyodide
 * in a worker; R runs in webR. Everything stays in the browser.
 */
import type { CheckSpec, GradeResult, Lang, ResultTable, RunOutput } from "./types";
import { gradeOutputs, runDaxPure, runMPure, toCell } from "./pure";
import { explainError } from "./feedback";
import { glossaryFor } from "@/content/errors";
import { createDatabase, friendlySqlError, runSqlOn, type SqlStatic } from "./sql/core";
import { DATA_VERSION, TABLES } from "@/lib/data/model";
import { parseCsv, rCell, rCheckCode, rFinishCode, rLoadCode, rPackagesFor, rSetupCode, tableCsv } from "./r-scripts";

export { rPackagesFor, tableCsv };

export async function runCode(lang: Lang, code: string, spec: CheckSpec = {}): Promise<RunOutput> {
  const t0 = performance.now();
  let out: RunOutput;
  try {
    switch (lang) {
      case "dax":
        out = runDaxPure(code, spec);
        break;
      case "m":
        out = runMPure(code);
        break;
      case "sql":
        out = await runSql(code);
        break;
      case "python":
        out = await runPython(code, spec);
        break;
      case "r":
        out = await runR(code, spec);
        break;
    }
  } catch (e) {
    out = { ok: false, error: (e as Error).message };
  }
  out.ms = Math.round(performance.now() - t0);
  if (!out.ok && out.error && !out.tips) out.tips = explainError(lang, out.error, code);
  if (!out.ok && out.error) {
    const g = glossaryFor(lang, out.error);
    if (g) out.glossaryHref = `/errors/${lang}#${g.id}`;
  }
  return out;
}

/** Run the learner's code and the reference solution, then compare. */
export async function gradeCode(lang: Lang, code: string, reference: string, spec: CheckSpec = {}): Promise<GradeResult> {
  const user = await runCode(lang, code, spec);
  if (!user.ok) return { pass: false, message: user.error ?? "Your code didn't run.", tips: user.tips, user };
  const expected = spec.runOnly ? { ok: true } : await runCode(lang, reference, spec);
  return gradeOutputs(lang, code, user, expected, spec, reference);
}

// --------------------------------------------------------------------------
// SQL
// --------------------------------------------------------------------------

let sqlPromise: Promise<SqlStatic> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.dataset.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Couldn't load ${src}. Check your connection.`));
    document.head.appendChild(s);
  });
}

async function getSql(): Promise<SqlStatic> {
  if (!sqlPromise) {
    sqlPromise = (async () => {
      await loadScript("/vendor/sql-wasm-browser.js");
      const init = (window as unknown as { initSqlJs: (o: object) => Promise<SqlStatic> }).initSqlJs;
      return init({ locateFile: (f: string) => `/vendor/${f.endsWith(".wasm") ? "sql-wasm-browser.wasm" : f}` });
    })();
    sqlPromise.catch(() => (sqlPromise = null));
  }
  return sqlPromise;
}

async function runSql(code: string): Promise<RunOutput> {
  const SQL = await getSql();
  const db = createDatabase(SQL);
  try {
    const r = runSqlOn(db, code);
    return { ok: true, table: { columns: r.columns, rows: r.rows.map((row) => row.map(toCell)) } };
  } catch (e) {
    return { ok: false, error: friendlySqlError((e as Error).message) };
  } finally {
    db.close();
  }
}

// --------------------------------------------------------------------------
// Shared data for Python and R
// --------------------------------------------------------------------------


function tablesPayload() {
  const out: Record<string, { csv: string; dates: string[]; bools: string[] }> = {};
  for (const t of TABLES) {
    out[t.name] = {
      csv: tableCsv(t.name),
      dates: t.columns.filter((c) => c.type === "date").map((c) => c.name),
      bools: t.columns.filter((c) => c.type === "bool").map((c) => c.name),
    };
  }
  return out;
}

// --------------------------------------------------------------------------
// Python (Pyodide in a worker)
// --------------------------------------------------------------------------

let pyWorker: Worker | null = null;
let pyMsg = 0;
let pyWarm = false;
let pyTablesSent = false;
let pySentVersion = -1;
const pyPending = new Map<number, (v: PyReply) => void>();

interface PyReply {
  id: number;
  ok: boolean;
  error?: string;
  stdout?: string;
  result?: { kind: "table"; columns: string[]; rows: unknown[][] } | { kind: "value"; value: unknown } | null;
  image?: string | null;
  check?: string | null;
}

function getPyWorker() {
  if (!pyWorker) {
    pyWorker = new Worker("/workers/python-worker.js");
    pyWorker.onmessage = (ev: MessageEvent<PyReply>) => {
      const cb = pyPending.get(ev.data.id);
      if (cb) {
        pyPending.delete(ev.data.id);
        cb(ev.data);
      }
    };
  }
  return pyWorker;
}

function pyCall(msg: object, timeoutMs: number): Promise<PyReply> {
  const w = getPyWorker();
  const id = ++pyMsg;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pyPending.delete(id);
      // A runaway loop can only be stopped by restarting the worker.
      pyWorker?.terminate();
      pyWorker = null;
      pyWarm = false;
      pyTablesSent = false;
      resolve({ id, ok: false, error: "Your code ran for too long and was stopped. Check for an endless loop." });
    }, timeoutMs);
    pyPending.set(id, (v) => {
      clearTimeout(timer);
      resolve(v);
    });
    w.postMessage({ id, ...msg });
  });
}


const rInstalled = new Set<string>();
const rInstalling = new Map<string, Promise<boolean>>();

async function ensureRPackages(webR: WebRInstance, pkgs: string[]): Promise<string | null> {
  for (const pkg of pkgs) {
    if (rInstalled.has(pkg)) continue;
    let p = rInstalling.get(pkg);
    if (!p) {
      p = (async () => {
        try {
          await webR.installPackages([pkg], { quiet: true });
        } catch {
          /* checked below */
        }
        return webR.evalRBoolean(`requireNamespace("${pkg}", quietly = TRUE)`);
      })();
      rInstalling.set(pkg, p);
    }
    const ok = await p.catch(() => false);
    rInstalling.delete(pkg);
    if (!ok) return `Couldn't install the R package ${pkg} in your browser. Check your connection and run again.`;
    rInstalled.add(pkg);
  }
  return null;
}

export async function warmUp(lang: Lang, code = "") {
  if (lang === "python" && !pyWarm) {
    const r = await pyCall({ type: "warmup" }, 120000);
    pyWarm = r.ok;
    return r.ok;
  }
  if (lang === "r") {
    const webR = await getWebR();
    const pkgs = rPackagesFor(code);
    return pkgs.length ? (await ensureRPackages(webR, pkgs)) === null : true;
  }
  if (lang === "sql") {
    await getSql();
    return true;
  }
  return true;
}

export function isWarm(lang: Lang, code = "") {
  if (lang === "python") return pyWarm;
  if (lang === "r") return rReady && rPackagesFor(code).every((p) => rInstalled.has(p));
  return true;
}

async function runPython(code: string, spec: CheckSpec): Promise<RunOutput> {
  const timeout = pyWarm ? 20000 : 120000;
  // The practice tables are sent once; the worker keeps them for later runs.
  // (and again whenever your own tables change).
  const tables = pyTablesSent && pySentVersion === DATA_VERSION ? undefined : tablesPayload();
  const sentVersion = DATA_VERSION;
  const r = await pyCall({ type: "run", code, tables, dataset: spec.dataset ?? "Sales", resultVar: spec.resultVar ?? "result", check: spec.chartCheck ?? null, pyExcel: !!spec.pyExcel }, timeout);
  if (r.ok) pyWarm = true;
  if (pyWorker) {
    pyTablesSent = true;
    pySentVersion = sentVersion;
  }
  if (!r.ok) return { ok: false, error: r.error, text: r.stdout };
  const out: RunOutput = { ok: true, text: r.stdout?.trimEnd() || undefined, image: r.image ?? undefined, checkError: r.check ?? undefined };
  if (r.result?.kind === "table") out.table = { columns: r.result.columns, rows: r.result.rows.map((row) => row.map(toCell)) };
  else if (r.result?.kind === "value") out.table = { columns: [spec.resultVar ?? "result"], rows: [[toCell(r.result.value as never)]] };
  return out;
}

// --------------------------------------------------------------------------
// R (webR)
// --------------------------------------------------------------------------

interface WebRShelter {
  captureR(code: string, opts: object): Promise<{ output: { type: string; data: unknown }[]; images: ImageBitmap[] }>;
  purge(): Promise<void>;
}
interface WebRInstance {
  init(): Promise<void>;
  FS: { writeFile(p: string, d: Uint8Array): Promise<void>; readFile(p: string): Promise<Uint8Array>; unlink(p: string): Promise<void> };
  Shelter: new () => Promise<WebRShelter>;
  evalRVoid(code: string): Promise<void>;
  evalRBoolean(code: string): Promise<boolean>;
  installPackages(pkgs: string[], opts?: object): Promise<void>;
}

const WEBR_URLS = ["https://webr.r-wasm.org/v0.5.4/webr.mjs", "https://webr.r-wasm.org/latest/webr.mjs"];
let webRPromise: Promise<WebRInstance> | null = null;
let rReady = false;
let rVersion = -1;

/** Your own tables changed since R loaded its copy: write them again and reload. */
async function syncRTables(webR: WebRInstance) {
  if (rVersion === DATA_VERSION) return;
  const enc = new TextEncoder();
  for (const t of TABLES) if (t.area === "user") await webR.FS.writeFile(`/tmp/${t.name}.csv`, enc.encode(tableCsv(t.name)));
  await webR.evalRVoid(rLoadCode());
  rVersion = DATA_VERSION;
}

const dynImport = new Function("u", "return import(u)") as (u: string) => Promise<{ WebR: new (o?: object) => WebRInstance }>;

async function getWebR(): Promise<WebRInstance> {
  if (!webRPromise) {
    webRPromise = (async () => {
      let lastErr: unknown;
      for (const url of WEBR_URLS) {
        try {
          const { WebR } = await dynImport(url);
          const webR = new WebR({ baseUrl: url.replace(/webr\.mjs$/, "") });
          await webR.init();
          const enc = new TextEncoder();
          for (const t of TABLES) await webR.FS.writeFile(`/tmp/${t.name}.csv`, enc.encode(tableCsv(t.name)));
          await webR.evalRVoid(rLoadCode());
          rVersion = DATA_VERSION;
          rReady = true;
          return webR;
        } catch (e) {
          lastErr = e;
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error("Couldn't load R. Check your connection.");
    })();
    webRPromise.catch(() => (webRPromise = null));
  }
  return webRPromise;
}


async function runR(code: string, spec: CheckSpec): Promise<RunOutput> {
  const webR = await getWebR();
  await syncRTables(webR);
  const pkgProblem = await ensureRPackages(webR, rPackagesFor(code));
  if (pkgProblem) return { ok: false, error: pkgProblem };
  const resultVar = spec.resultVar ?? "result";
  const ds = spec.dataset ?? "Sales";
  const setup = rSetupCode(ds, resultVar);
  const finish = rFinishCode(resultVar);
  const shelter = await new webR.Shelter();
  try {
    await webR.evalRVoid(setup);
    let cap;
    try {
      cap = await shelter.captureR(spec.chartCheck ? `${code}\n${rCheckCode(spec.chartCheck)}` : code, {
        withAutoprint: true,
        captureStreams: true,
        captureConditions: false,
        captureGraphics: { width: 560, height: 380 },
      });
    } catch (e) {
      return { ok: false, error: String((e as Error).message ?? e).replace(/^Error in .*?: /, "Error: ") };
    }
    const text = cap.output
      .filter((o) => o.type === "stdout" || o.type === "stderr")
      .map((o) => String(o.data))
      .join("\n");
    let image: string | undefined;
    if (cap.images.length) {
      const bmp = cap.images[cap.images.length - 1];
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      canvas.getContext("2d")!.drawImage(bmp, 0, 0);
      image = canvas.toDataURL("image/png");
    }
    await webR.evalRVoid(finish);
    let table: ResultTable | undefined;
    try {
      const csv = new TextDecoder().decode(await webR.FS.readFile("/tmp/__out.csv"));
      const rows = parseCsv(csv.trimEnd());
      if (rows.length) table = { columns: rows[0], rows: rows.slice(1).map((r) => r.map(rCell)) };
    } catch {
      try {
        const txt = new TextDecoder().decode(await webR.FS.readFile("/tmp/__out.txt")).trim();
        table = { columns: [resultVar], rows: [[rCell(txt)]] };
      } catch {
        /* no result variable */
      }
    }
    let checkError: string | undefined;
    if (spec.chartCheck) {
      try {
        checkError = new TextDecoder().decode(await webR.FS.readFile("/tmp/__chk.txt")).trim() || undefined;
      } catch {
        checkError = "The chart check didn't run. Make sure your code runs to the end.";
      }
    }
    return { ok: true, table, text: text || undefined, image, checkError };
  } finally {
    await shelter.purge();
  }
}
