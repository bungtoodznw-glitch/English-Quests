/**
 * M.4 English Quest — Apps Script backend (standalone script)
 *
 * What it does
 *   GET  ?action=login&no=5&sid=12345  -> {ok:true, room:"4/1"} after checking the Roster tab
 *   GET  ?action=board&unit=1          -> {ok:true, board:[{nick,acc,ms}...]} top 3 fastest accurate players (Challenger Hall)
 *   GET  ?action=load&no=5&sid=12345   -> {ok:true, save:{rev,epoch,at,data}|null} the student's own online save
 *   GET  ?action=houses&no=5&sid=12345 -> classmates' houses: nickname, hearts, layout and a random id (never names or student IDs)
 *   POST text/plain JSON {t:"heart",id,on} -> gives or takes back one heart for a classmate's house
 *   POST text/plain JSON {t:"save",...}     -> stores the save in M4Q_Save and the dashboard row in M4Q_Data
 *   POST text/plain JSON {t:"progress",...} -> dashboard row only (game versions before v55)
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
const SAVE_TAB = 'M4Q_Save';  // created automatically on the first save
const HOUSE_TAB = 'M4Q_House'; // created automatically; tick column H to hide a house from classmates
const MAX_SAVE = 45000;       // characters; a sheet cell holds 50,000
const TEST_ROOM = 'ทดสอบ';     // roster room for the teacher's own accounts: works like a class, kept off the Challenger board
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

/** Checks number + student ID against the roster, with a lock after repeated misses. */
function auth_(no, sid) {
  if (!no || !sid) return { ok: false, reason: 'bad' };
  const cache = CacheService.getScriptCache(), fk = 'fail_' + sid;
  const fails = Number(cache.get(fk) || 0);
  if (fails >= MAX_FAILS) return { ok: false, reason: 'locked' };
  const m = rosterMap_()[sid];
  if (m && m[0] === no) { if (fails) cache.remove(fk); return { ok: true, room: m[1] }; }
  cache.put(fk, String(fails + 1), LOCK_SECONDS);
  return { ok: false, reason: 'bad' };
}

/** Row number of a student ID in column A, or 0. */
function findRow_(sh, sid) {
  const last = sh.getLastRow();
  if (last < 2) return 0;
  const ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (norm_(ids[i][0]) === sid) return i + 2;
  return 0;
}

/** Writes one row per student. Only adding a new row needs the script-wide lock. */
function upsert_(sh, sid, row) {
  let r = findRow_(sh, sid);
  if (r) { sh.getRange(r, 1, 1, row.length).setValues([row]); return; }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    r = findRow_(sh, sid) || Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(r, 1).setNumberFormat('@');            // keep IDs such as 00001 as text
    sh.getRange(r, 1, 1, row.length).setValues([row]);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
}

function tab_(name, head) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (sh) return sh;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, head.length).setValues([head]);
      sh.setFrozenRows(1);
      SpreadsheetApp.flush();
    }
  } finally { lock.releaseLock(); }
  return sh;
}

function saveTab_() { return tab_(SAVE_TAB, ['เลขประจำตัว', 'รุ่น', 'รอบรีเซ็ต', 'เวลาในเครื่อง', 'บันทึกเมื่อ', 'เซฟ (ห้ามแก้)']); }
function houseTab_() { return tab_(HOUSE_TAB, ['เลขประจำตัว', 'ห้อง', 'ชื่อตัวละคร', 'รหัสบ้าน (ห้ามแก้)', 'เจ้าของปิดบ้าน', 'ผังห้อง (ห้ามแก้)', 'แก้ล่าสุด', 'ครูซ่อน (ติ๊ก)', 'หัวใจจาก (ห้ามแก้)']); }

/** Publishes a student's layout for classmates. Columns H (hidden by teacher) and I (hearts) are never overwritten here. */
function writeHouse_(sid, room, p) {
  const h = (p.data || {}).house;
  if (!h || !Array.isArray(h.items)) return;
  const items = h.items.slice(0, 120).map(function (o) { return { i: String(o.i).slice(0, 24), x: Number(o.x) || 0, y: Number(o.y) || 0, f: o.f ? 1 : 0 }; });
  const big = (p.u || []).length === UNITS && p.u.every(function (u) { return u[3]; });
  const json = JSON.stringify({ items: items, wall: String(h.wall || 's').slice(0, 8), floor: String(h.floor || 's').slice(0, 8), big: big });
  const sh = houseTab_(), r = findRow_(sh, sid), nick = String(p.nick || '').slice(0, 16), closed = h.closed ? 1 : 0;
  if (!r) {
    if (!items.length) return;
    upsert_(sh, sid, [sid, room, nick, Utilities.getUuid().slice(0, 13), closed, json, new Date(), false, '']);
    try { sh.getRange(findRow_(sh, sid), 8).insertCheckboxes(); } catch (e) { /* TRUE typed by hand works too */ }
  } else {
    const v = sh.getRange(r, 1, 1, 6).getValues()[0];
    if (String(v[1]) === room && String(v[2]) === nick && Number(v[4]) === closed && v[5] === json) return;
    sh.getRange(r, 1, 1, 7).setValues([[sid, room, nick, v[3], closed, json, new Date()]]);
  }
  CacheService.getScriptCache().remove('houses_' + room);
}

const ids_ = function (v) { return String(v || '').split(',').filter(String); };
const true_ = function (v) { return v === true || String(v).toUpperCase() === 'TRUE'; };

/** Houses of one classroom, for the server's own use: this list still holds student IDs. */
function roomHouses_(room) {
  const cache = CacheService.getScriptCache(), hit = cache.get('houses_' + room);
  if (hit) return JSON.parse(hit);
  const sh = houseTab_(), last = sh.getLastRow(), list = [];
  if (last >= 2) sh.getRange(2, 1, last - 1, 9).getValues().forEach(function (r) {
    if (String(r[1]).trim() === room) list.push({ sid: norm_(r[0]), nick: String(r[2]), id: String(r[3]), shut: Number(r[4]) === 1 || true_(r[7]), hidden: true_(r[7]), house: String(r[5]), hearts: ids_(r[8]) });
  });
  try { cache.put('houses_' + room, JSON.stringify(list), 60); } catch (e) { /* too large: skip cache */ }
  return list;
}

function houses_(sid, room) {
  const out = { ok: true, me: { hearts: 0, hidden: false }, houses: [] };
  roomHouses_(room).forEach(function (o) {
    if (o.sid === sid) { out.me = { hearts: o.hearts.length, hidden: o.hidden }; return; }
    if (o.shut) return;
    let h; try { h = JSON.parse(o.house); } catch (e) { return; }
    if (h.items && h.items.length) out.houses.push({ id: o.id, nick: o.nick, hearts: o.hearts.length, mine: o.hearts.indexOf(sid) >= 0, house: h });
  });
  return out;
}

function heart_(sid, room, id, on) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = houseTab_(), last = sh.getLastRow();
    if (last < 2) return { ok: false, reason: 'gone' };
    const rows = sh.getRange(2, 1, last - 1, 9).getValues();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (String(r[3]) !== String(id) || String(r[1]).trim() !== room) continue;
      if (norm_(r[0]) === sid || Number(r[4]) === 1 || true_(r[7])) break;
      const who = ids_(r[8]).filter(function (x) { return x !== sid; });
      if (on) who.push(sid);
      sh.getRange(i + 2, 9).setNumberFormat('@');
      sh.getRange(i + 2, 9, 1, 1).setValues([[who.join(',')]]);
      SpreadsheetApp.flush();
      CacheService.getScriptCache().remove('houses_' + room);
      return { ok: true, hearts: who.length, mine: !!on };
    }
    return { ok: false, reason: 'gone' };
  } finally { lock.releaseLock(); }
}

/** Size of the progress in a dashboard row: guardians beaten first, then answers given. */
function weight_(row) {
  let w = 0;
  for (let i = 0; i < UNITS; i++) w += (Number(row[11 + i * 4]) || 0) * 1e6 + (Number(row[9 + i * 4]) || 0) + (Number(row[10 + i * 4]) || 0);
  return w;
}

/** Students who played before online saves existed: rebuild what the dashboard row still knows, for use on an empty device only. */
function fromDashboard_(sid) {
  const sh = ss_().getSheetByName(DATA_TAB), r = findRow_(sh, sid);
  if (!r) return null;
  const v = sh.getRange(r, 1, 1, 9 + UNITS * 5).getValues()[0], n = function (x) { return Number(x) || 0; };
  if (!n(v[4]) && !weight_(v)) return null;
  const defeated = {}, completions = {}, acc = {}, opened = [];
  for (let i = 0; i < UNITS; i++) {
    const u = 'u' + (i + 1), c = 9 + i * 4, ok = n(v[c]), beaten = Math.min(3, n(v[c + 2])), ms = n(v[9 + UNITS * 4 + i]);
    defeated[u] = ['main', 'apprentice', 'rival'].slice(0, beaten);
    completions[u] = ok;
    if (ok || n(v[c + 1])) acc[u] = { ok: ok, bad: n(v[c + 1]), t: ms * ok, n: ms ? ok : 0 };
    if (beaten) opened.push(u);
  }
  return { rev: 0, epoch: 0, at: 0, seed: true, data: {
    profile: { name: String(v[3]).slice(0, 16) },
    save: { score: n(v[4]), completions: completions, defeated: defeated, opened: opened, keyRule: 2 },
    stats: { acc: acc, mistakes: [] }, wallet: { coins: n(v[5]), owned: [] } } };
}

function readSave_(sid) {
  const sh = saveTab_(), r = findRow_(sh, sid);
  if (!r) return { sh: sh, save: null };
  const v = sh.getRange(r, 1, 1, 6).getValues()[0];
  let data = null;
  try { data = JSON.parse(v[5]); } catch (e) { /* damaged cell: treat as empty but keep the revision */ }
  return { sh: sh, save: { rev: Number(v[1]) || 0, epoch: Number(v[2]) || 0, at: Number(v[3]) || 0, data: data || {} } };
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'login' || p.action === 'load' || p.action === 'houses') {
    const no = norm_(p.no), sid = norm_(p.sid), a = auth_(no, sid);
    if (!a.ok || p.action === 'login') return out_(a);
    if (p.action === 'houses') return out_(houses_(sid, a.room));
    return out_({ ok: true, save: readSave_(sid).save || fromDashboard_(sid) });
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
      if (Number(r[8]) === 1 || String(r[1]).trim() === TEST_ROOM || !nick || avg <= 0 || ok + bad < MIN_ANSWERS || ok / (ok + bad) < MIN_ACC) return;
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
  if (!p || ['progress', 'save', 'heart'].indexOf(p.t) < 0) return out_({ ok: false });
  const sid = norm_(p.sid), no = norm_(p.no);
  const a = auth_(no, sid);                              // same check and lock as login, so posts cannot be used to guess numbers
  if (!a.ok) return out_({ ok: false, reason: a.reason === 'locked' ? 'locked' : 'unknown' });
  const room = a.room, test = room === TEST_ROOM;
  if (p.t === 'heart') return out_(heart_(sid, room, p.id, !!p.on));

  let rev = 0;
  if (p.t === 'save') {
    const json = JSON.stringify(p.data || {});
    if (json.length > MAX_SAVE) return out_({ ok: false, reason: 'size' });
    const cur = readSave_(sid);
    if (cur.save && cur.save.rev !== Number(p.base)) return out_({ ok: false, reason: 'conflict', save: cur.save });
    rev = (cur.save ? cur.save.rev : 0) + 1;
    upsert_(cur.sh, sid, [sid, rev, Number(p.epoch) || 0, Number(p.at) || 0, new Date(), json]);
  }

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

  // Never let a device with less progress lower a student's recorded results. Only a real Reset (epoch above 0) may.
  const data = ss_().getSheetByName(DATA_TAB), old = findRow_(data, sid);
  const lower = old && !(Number(p.epoch) > 0) && weight_(row) < weight_(data.getRange(old, 1, 1, row.length).getValues()[0]);
  if (!lower) upsert_(data, sid, row);
  if (p.t === 'save') writeHouse_(sid, room, p);
  return out_(p.t === 'save' ? { ok: true, rev: rev } : { ok: true });
}
