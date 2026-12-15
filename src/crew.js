/**
 * The crew board: every ghost you have opened or been sent for a given mission
 * or Daily Flight, kept on this device, plus a one-link way to pass a board
 * around a group chat.
 *
 * A board belongs to one challenge: a mission id, or `daily-YYYY-MM-DD` (the
 * date seeds the Daily Flight, so the id is date and seed). Boards never mix.
 * Everything that arrives in a link goes back through the ghost decoder, so the
 * same bounds apply: known ids, ranges, sizes, names cleaned.
 */
import { ByteReader, ByteWriter, LIMITS, bytesFragment, cleanName, decodeBytes, fragmentBytes } from "./ghost.js";

const STORE = "horizon.crew.v1";
/** Runs kept per challenge. */
export const BOARD_CAP = 20;
/** Challenges kept; the least recently used goes first. */
const BOARD_KEYS = 60;
/** Runs bundled into a shared board. */
export const SHARE_TOP = 5;
const MAX_RUNS_IN_LINK = 8;
/** Characters in a board link's fragment. */
export const CREW_FRAGMENT = 60000;
const CREW_MARK = 2;

const finite = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;

/** One stored run: {n name, t seconds, s stars, f ghost fragment}, or null if it is not one. */
function saneRun(run) {
  if (!run || typeof run !== "object") return null;
  if (!finite(run.t, 0, LIMITS.seconds) || !Number.isInteger(run.s) || run.s < 0 || run.s > 3) return null;
  if (typeof run.f !== "string" || !run.f.length || run.f.length > LIMITS.fragment || !/^[A-Za-z0-9_-]+$/.test(run.f)) return null;
  return { n: cleanName(run.n), t: Math.round(run.t * 10) / 10, s: run.s, f: run.f };
}

const sameRun = (a, b) => a.n.toLowerCase() === b.n.toLowerCase() && a.t === b.t && a.s === b.s;
export const byTime = (a, b) => a.t - b.t || b.s - a.s;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    const boards = {};
    for (const [key, list] of Object.entries(saved?.boards ?? {})) {
      if (!Array.isArray(list) || key.length > 60) continue;
      boards[key] = list.map(saneRun).filter(Boolean).sort(byTime).slice(0, BOARD_CAP);
    }
    const order = Array.isArray(saved?.order) ? saved.order.filter((key) => key in boards) : Object.keys(boards);
    return { boards, order };
  } catch {
    return { boards: {}, order: [] };
  }
}

function save(state) {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the board lasts for this visit.
  }
}

/** The runs on a board, quickest first. */
export function boardRuns(key) {
  return load().boards[key] ?? [];
}

/**
 * Adds runs to one challenge's board: deduplicated, quickest kept, capped.
 * @returns {{added: number, total: number}}
 */
export function addRuns(key, runs) {
  const state = load();
  const board = state.boards[key] ?? [];
  const fresh = [];
  for (const run of runs.map(saneRun).filter(Boolean)) {
    if (board.some((have) => sameRun(have, run))) continue;
    board.push(run);
    fresh.push(run);
  }
  board.sort(byTime);
  board.length = Math.min(board.length, BOARD_CAP);
  // Only runs that survived the cap count as added; the rest were too slow.
  const added = fresh.filter((run) => board.includes(run)).length;
  const slow = fresh.length - added;
  state.boards[key] = board;
  state.order = [key, ...state.order.filter((k) => k !== key)];
  for (const old of state.order.splice(BOARD_KEYS)) delete state.boards[old];
  save(state);
  return { added, slow, total: board.length };
}

// ---------------------------------------------------------------------------
// Board links
// ---------------------------------------------------------------------------

/**
 * Bundles runs ({n name, f ghost fragment}) for one challenge into link text,
 * dropping the slowest until it fits.
 */
export function encodeCrew(key, runs) {
  const picked = runs.slice(0, MAX_RUNS_IN_LINK);
  while (picked.length) {
    const blobs = picked.map((run) => fragmentBytes(run.f));
    if (blobs.every(Boolean)) {
      const head = new TextEncoder().encode(JSON.stringify({ v: 1, k: key, n: picked.map((run) => cleanName(run.n)) }));
      const writer = new ByteWriter();
      writer.raw([CREW_MARK]);
      writer.varint(head.length);
      writer.raw(head);
      writer.varint(blobs.length);
      for (const blob of blobs) {
        writer.varint(blob.length);
        writer.raw(blob);
      }
      const fragment = bytesFragment(Uint8Array.from(writer.bytes));
      if (fragment.length <= CREW_FRAGMENT) return { fragment, runs: picked.length };
    }
    picked.pop();
  }
  return null;
}

/**
 * Reads a board link. Returns {key, runs: [{n, t, s, f}]} or {error}.
 * Every run is decoded and checked like a ghost link, and every run must be
 * for the challenge the link names.
 */
export async function decodeCrew(fragment, known) {
  try {
    if (typeof fragment !== "string" || !fragment.length || fragment.length > CREW_FRAGMENT) return { error: "size" };
    if (!/^[A-Za-z0-9_-]+$/.test(fragment)) return { error: "not a board" };
    const text = fragment.replaceAll("-", "+").replaceAll("_", "/");
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const reader = new ByteReader(bytes);
    if (reader.take(1)[0] !== CREW_MARK) return { error: "not a board" };
    const headLength = reader.varint();
    if (headLength < 2 || headLength > 1500) return { error: "bad header" };
    const head = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(reader.take(headLength)));
    if (!head || head.v !== 1 || typeof head.k !== "string" || !head.k || head.k.length > 60 || !known.mission(head.k)) return { error: "bad challenge" };
    if (!Array.isArray(head.n) || head.n.length < 1 || head.n.length > MAX_RUNS_IN_LINK || !head.n.every((name) => typeof name === "string")) return { error: "bad names" };
    const count = reader.varint();
    if (count !== head.n.length) return { error: "bad count" };
    const runs = [];
    for (let i = 0; i < count; i += 1) {
      const length = reader.varint();
      if (length < 8 || length > LIMITS.fragment) return { error: "bad run" };
      const blob = reader.take(length);
      const { ghost } = await decodeBytes(blob, known);
      if (!ghost || ghost.meta.mission !== head.k) return { error: "bad run" };
      runs.push({ n: cleanName(head.n[i]) || ghost.meta.name, t: ghost.meta.seconds, s: ghost.meta.stars, f: bytesFragment(blob) });
    }
    if (reader.at !== bytes.length) return { error: "extra data" };
    return { key: head.k, runs };
  } catch {
    return { error: "malformed" };
  }
}
