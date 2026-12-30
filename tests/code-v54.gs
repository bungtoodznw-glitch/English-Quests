/**
 * M.4 English Quest — Apps Script backend (standalone script)
 *
 * What it does
 *   GET  ?action=login&no=5&sid=12345  -> {ok:true, room:"4/1"} after checking the Roster tab
 *   GET  ?action=board&unit=1          -> {ok:true, board:[{nick,acc,ms}...]} top 3 fastest accurate players (Challenger Hall)
 *   POST text/plain JSON {t:"progress",...} -> upserts one row per student in M4Q_Data
 *   The chapter tabs ("บท 1".."บท 8") and "M4Q สรุป" read M4Q_Data with formulas.
 *
 * Deploy
 *   1. script.google.com -> New project -> paste this file as Code.gs
 *   2. Deploy -> New deployment -> type "Web app"
 *        Execute as: Me      Who has access: Anyone
 *   3. Copy the /exec URL and give it to the game (teacher link on the login screen,
 *      or the "syncUrl" field in the m4eq-config tag of index.html).
 *   4. After editing this file: Deploy -> Manage deployments -> edit -> New version.
 *
 * Roster tab layout (existing): A = room (text, e.g. "4/1"), B = number, C = student ID.
 * The Roster is never sent to the browser; only the verdict and the room are.
 */

const SHEET_ID = '1jqefao2OjIKk5GtAyr-oaRvn2XdR1513qk7k8zvX9vg';
const ROSTER_TAB = 'Roster';
const DATA_TAB = 'M4Q_Data';
const TEST_SIDS = ['00000', '00001', '00002', '00003', '00004'];
const TEST_NO = '1234';
const MAX_FAILS = 8;          // wrong logins allowed per student ID ...
const LOCK_SECONDS = 600;     // ... within this window
const UNITS = 8;

function ss_() { return SpreadsheetApp.openById(SHEET_ID); }
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function norm_(v) { return String(v == null ? '' : v).replace(/[\s​]/g, ''); }

/** sid -> [no, room], cached for 6 hours (cleared by clearRosterCache or a new deployment). */
function rosterMap_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('roster_v1');
  if (hit) return JSON.parse(hit);
  const sh = ss_().getSheetByName(ROSTER_TAB);
  const rows = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 3).getDisplayValues();
  const map = {};
  rows.forEach(function (r) {
    const sid = norm_(r[2]);
    if (sid) map[sid] = [norm_(r[1]), String(r[0]).trim()];
  });
  try { cache.put('roster_v1', JSON.stringify(map), 21600); } catch (e) { /* too large: skip cache */ }
  return map;
}
function clearRosterCache() { CacheService.getScriptCache().remove('roster_v1'); }

function isTest_(no, sid) { return no === TEST_NO && TEST_SIDS.indexOf(sid) >= 0; }

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'login') {
    const no = norm_(p.no), sid = norm_(p.sid);
    if (!no || !sid) return out_({ ok: false, reason: 'bad' });
    if (isTest_(no, sid)) return out_({ ok: true, room: 'ครู (ทดสอบ)' });
    const cache = CacheService.getScriptCache(), fk = 'fail_' + sid;
    const fails = Number(cache.get(fk) || 0);
    if (fails >= MAX_FAILS) return out_({ ok: false, reason: 'locked' });
    const m = rosterMap_()[sid];
    if (m && m[0] === no) { cache.remove(fk); return out_({ ok: true, room: m[1] }); }
    cache.put(fk, String(fails + 1), LOCK_SECONDS);
    return out_({ ok: false, reason: 'bad' });
  }
  if (p.action === 'board') return out_(board_(Number(p.unit)));
  return out_({ ok: true, service: 'm4eq' });
}

/**
 * Challenger board for one chapter: up to 3 players with >= MIN_ANSWERS answers and >= MIN_ACC accuracy,
 * fastest average answer time first. Only the nickname, accuracy and speed leave the sheet (no names, IDs or rooms).
 */
const MIN_ANSWERS = 8;
const MIN_ACC = 0.7;
function board_(unit) {
  if (!(unit >= 1 && unit <= UNITS)) return { ok: false };
  const cache = CacheService.getScriptCache(), ck = 'board_' + unit;
  const hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  const sh = ss_().getSheetByName(DATA_TAB), last = sh.getLastRow();
  const res = { ok: true, board: [] };
  if (last >= 2) {
    const rows = sh.getRange(2, 1, last - 1, 9 + UNITS * 4 + UNITS).getValues();
    const okC = 9 + (unit - 1) * 4, avgC = 9 + UNITS * 4 + (unit - 1);
    const list = [];
    rows.forEach(function (r) {
      const nick = String(r[3] || '').trim(), ok = Number(r[okC]) || 0, bad = Number(r[okC + 1]) || 0, avg = Number(r[avgC]) || 0;
      if (Number(r[8]) === 1 || !nick || avg <= 0 || ok + bad < MIN_ANSWERS || ok / (ok + bad) < MIN_ACC) return;
      list.push({ nick: nick.slice(0, 16), acc: Math.round(100 * ok / (ok + bad)), ms: Math.round(avg) });
    });
    list.sort(function (a, b) { return a.ms - b.ms; });
    res.board = list.slice(0, 3);
  }
  cache.put(ck, JSON.stringify(res), 120);
  return res;
}

function doPost(e) {
  let p;
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false }); }
  if (!p || p.t !== 'progress') return out_({ ok: false });
  const sid = norm_(p.sid), no = norm_(p.no);
  const test = isTest_(no, sid);
  const m = rosterMap_()[sid];
  if (!test && !(m && m[0] === no)) return out_({ ok: false, reason: 'unknown' });   // ignore junk posts

  const room = test ? 'ทดสอบ' : m[1];
  const num = function (v) { v = Number(v); return isFinite(v) ? v : 0; };
  const row = [sid, room, no, String(p.nick || '').slice(0, 30), num(p.score), num(p.coins), num(p.streak),
               new Date(), test ? 1 : 0];
  for (let i = 0; i < UNITS; i++) {
    const u = (p.u && p.u[i]) || [0, 0, 0, 0];
    row.push(num(u[0]), num(u[1]), num(u[2]), num(u[3]));
  }
  for (let i = 0; i < UNITS; i++) {                       // average answer time per chapter (ms) -> columns AP..AW
    const u = (p.u && p.u[i]) || [];
    row.push(num(u[4]));
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = ss_().getSheetByName(DATA_TAB);
    const last = sh.getLastRow();
    let target = 0;
    if (last >= 2) {
      const ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
      for (let i = 0; i < ids.length; i++) { if (norm_(ids[i][0]) === sid) { target = i + 2; break; } }
    }
    if (!target) target = Math.max(last, 1) + 1;
    sh.getRange(target, 1, 1, row.length).setValues([row]);
  } finally {
    lock.releaseLock();
  }
  return out_({ ok: true });
}
