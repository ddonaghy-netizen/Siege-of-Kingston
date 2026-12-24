/**
 * Siege of Kingston class server (Google Apps Script)
 *
 * Students type their first name and last initial. The game gives each student a code
 * (like OWL-4827) that shows on their opening screen. This script keeps everything in this Google Sheet:
 *   Players      - name, code, progress, last played (look up a student's code here if they forget it)
 *   Leaderboard  - every player's records
 *   Online       - who is playing right now and for how long
 *   Trades       - card trades between players
 *   Raid         - the Class Raid Boss: everyone's damage, round by round
 *   Duels        - head-to-head duels between players
 *   Suggestions  - ideas and bug reports students send from the Suggestion box
 *   Moot         - damage each student dealt in the Dragon-Moot class event
 * The Players tab also shows each student's House.
 *
 * This file lives on GitHub next to index.html. The small Code.gs in Apps Script loads it,
 * so updating the server only means uploading a new server.js to GitHub. Changes go live within about 5 minutes.
 */

/* Where the game itself lives. The server fetches it from here so students never have to open GitHub. */
var GAME_URL = "https://ddonaghy-netizen.github.io/Siege-of-Kingston/";

/* Sends the whole game page to the little loader on the Google Site. */
/* A second home for the game (Cloudflare). If GitHub is slow or down, the server fetches the game from here instead. */
var GAME_MIRROR = "";
function game_() {
  var urls = [GAME_URL].concat(GAME_MIRROR ? [GAME_MIRROR] : []), html = "", code = 0;
  for (var i = 0; i < urls.length && !html; i++) {
    try { var r = UrlFetchApp.fetch(urls[i] + "?v=" + Date.now(), { muteHttpExceptions: true, followRedirects: true }); code = r.getResponseCode();
      if (code === 200 && r.getContentText().indexOf("<html") >= 0) html = r.getContentText("UTF-8"); } catch (err) {}
  }
  /* Last resort: read index.html straight from the private GitHub repository. */
  if (!html && typeof ghRaw_ === "function") html = ghRaw_("index.html");
  if (!html) return ContentService.createTextOutput("ERROR " + code).setMimeType(ContentService.MimeType.TEXT);
  var me = "";
  try { me = ScriptApp.getService().getUrl() || ""; } catch (err) {}
  /* Mark the page as loaded through this server, so the game always talks back to the server that sent it. */
  html = html.replace(/<head>/i, "<head><script>window.SOK_SERVED_BY=" + JSON.stringify(String(me)) + ";</script>");
  return ContentService.createTextOutput(html).setMimeType(ContentService.MimeType.TEXT);
}

var PLAYERS = "Players";
var ONLINE = "Online";

/* ---------- requests from the game ---------- */
function SOK_doGet(e) {
  var p = (e && e.parameter) || {}, out;
  if (p.action === "game") return game_();
  try {
    if (p.action === "load") out = load_(p.code);
    else if (p.action === "status") out = status_(p.code);
    else if (p.action === "roster") out = teacher_(p.key) ? roster_() : { ok: false, error: "teacher" };
    else if (p.action === "lock") out = teacher_(p.key) ? lock_(p.pid, p.on === "1") : { ok: false, error: "teacher" };
    else if (p.action === "duels") out = teacher_(p.key) ? setDuels_(p.on === "1") : { ok: false, error: "teacher" };
    else if (p.action === "delplayer") out = teacher_(p.key) ? (owner_(p.key) || teacherList_().indexOf(String(p.pid)) < 0 ? deletePlayer_(p.pid) : { ok: false, error: "owner" }) : { ok: false, error: "teacher" };
    else if (p.action === "inspect") out = owner_(p.key) ? inspect_(p.pid) : { ok: false, error: "owner" };
    else if (p.action === "remove") out = teacher_(p.key) ? setRemoved_(p.pid, p.on === "1") : { ok: false, error: "teacher" };
    else if (p.action === "lockall") out = teacher_(p.key) ? lockAll_(p.on === "1") : { ok: false, error: "teacher" };
    else if (p.action === "match") out = match_(p.code, p.id);
    else if (p.action === "dmove") out = matchMove_(p.code, p.id, p.round, p.m);
    else if (p.action === "dforfeit") out = matchForfeit_(p.code, p.id, p.self === "1");
    else if (p.action === "board") out = board_();
    else if (p.action === "online") out = online_();
    else if (p.action === "trades") out = trades_(p.code);
    else if (p.action === "class") out = classInfo_(p.code);
    else if (p.action === "coophost") out = coopHost_(p.code, p.snap);
    else if (p.action === "coopjoin") out = coopJoin_(p.code, p.name, p.host);
    else if (p.action === "coopview") out = coopView_(p.code, p.host);
    else if (p.action === "coopact") out = coopAct_(p.code, p.name, p.host, p.act);
    else if (p.action === "coopinvite") out = coopInvite_(p.code, p.name, p.to);
    else if (p.action === "coopinvx") out = coopInviteDone_(p.code, p.from);
    else if (p.action === "coopleave") out = coopLeave_(p.code, p.host);
    else if (p.action === "setteacher") out = owner_(p.key) ? setTeacher_(p.pid, p.on === "1") : { ok: false, error: "owner" };
    else if (p.action === "mootstart") out = teacher_(p.key) ? mootStart_(p.hp, p.days) : { ok: false, error: "teacher" };
    else if (p.action === "mootstop") out = teacher_(p.key) ? mootStop_() : { ok: false, error: "teacher" };
    else if (p.action === "suggestions") out = teacher_(p.key) ? suggestions_() : { ok: false, error: "teacher" };
    else if (p.action === "sugmark") out = teacher_(p.key) ? sugMark_(p.row, p.status) : { ok: false, error: "teacher" };
    else if (p.action === "profile") out = profile_(p.user);
    else if (p.action === "seasonstart") out = teacher_(p.key) ? seasonStart_() : { ok: false, error: "teacher" };
    else if (p.action === "announce") out = teacher_(p.key) ? announce_(p.text, p.rcode, p.on === "1") : { ok: false, error: "teacher" };
    else if (p.action === "sheet") out = { ok: true, sheet: book_().getUrl() };
    else out = { ok: true, server: "Siege of Kingston", version: 23 };
  } catch (err) {
    out = { ok: false, error: "server", detail: String(err && err.message || err) };
  }
  return send_(out, p.callback);
}

function SOK_doPost(e) {
  var b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return send_({ ok: false }); }
  /* "Playing now" pings don't need to wait in line. Everything else waits up to 25 seconds, then goes ahead anyway rather than being lost. */
  var lock = null;
  if (b.action !== "beat") { lock = LockService.getScriptLock(); if (!lock.tryLock(25000)) lock = null; }
  try {
    if (b.action === "save") save_(b);
    if (b.action === "beat") beat_(b);
    if (b.action === "trade") tradeOffer_(b);
    if (b.action === "tradeanswer") tradeAnswer_(b);
    if (b.action === "raid") raidHit_(b);
    if (b.action === "duel") duelOffer_(b);
    if (b.action === "duelanswer") duelAnswer_(b);
    if (b.action === "suggest") suggest_(b);
    if (b.action === "moothit") mootHit_(b);
  } catch (err) {
    return send_({ ok: false, detail: String(err && err.message || err) });
  } finally {
    if (lock) lock.releaseLock();
  }
  return send_({ ok: true });
}

/* ---------- helpers ---------- */
function send_(obj, callback) {
  var text = JSON.stringify(obj);
  if (callback && /^[A-Za-z0-9_]+$/.test(callback)) {
    return ContentService.createTextOutput(callback + "(" + text + ")").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function book_() {
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  var props = PropertiesService.getScriptProperties(), id = props.getProperty("SHEET_ID");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (err) {} }
  var ss = SpreadsheetApp.create("Siege of Kingston Class Server");
  props.setProperty("SHEET_ID", ss.getId());
  return ss;
}

function tab_(name, headers) {
  var ss = book_(), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(headers); sh.setFrozenRows(1); }
  return sh;
}

function cleanCode_(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12); }
function cleanName_(n) { return String(n || "").replace(/[^A-Za-z .'\-]/g, "").replace(/\s+/g, " ").trim().slice(0, 24); }
function showCode_(c) { return c.replace(/^([A-Z]+)([0-9]+)$/, "$1-$2"); }

function findRow_(sh, code) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var codes = sh.getRange(2, 2, last - 1, 1).getValues();
  for (var i = 0; i < codes.length; i++) if (cleanCode_(codes[i][0]) === code) return i + 2;
  return 0;
}

function playersTab_() {
  var sh = tab_(PLAYERS, ["Name", "Code", "Last played", "Glory", "Progress (used by the game)", "Stats (used by the game)", "House"]);
  if (sh.getRange(1, 7).getValue() !== "House") sh.getRange(1, 7).setValue("House");
  return sh;
}
var HOUSES = { kingston: "House Kingston", ravens: "Ravens Keep", warren: "Warren", kinfras: "Kinfras" };

/* ---------- saving and loading progress ---------- */
function save_(b) {
  var code = cleanCode_(b.code), name = cleanName_(b.name), data = String(b.data || "");
  if (code.length < 4 || !name || data.indexOf("SOK2-") !== 0 || data.length > 45000) return;
  if (isDeleted_(code)) return;
  var stats = "{}";
  try { stats = JSON.stringify(b.stats || {}).slice(0, 4000); } catch (err) {}
  var glory = (b.stats && b.stats.glory) || 0;
  var sh = playersTab_(), row = findRow_(sh, code);
  var house = HOUSES[b.house] ? b.house : "";
  if (row && !house) house = String(sh.getRange(row, 7).getValue() || "");
  var values = [[name, showCode_(code), new Date(), glory, data, stats, house]];
  if (row) sh.getRange(row, 1, 1, 7).setValues(values);
  else sh.appendRow(values[0]);
  try { writeBoard_(); } catch (err) {}
}

/* Owner only: read one player's save to check it is healthy. Changes nothing. */
function inspect_(pid) {
  pid = String(pid || "").replace(/[^a-f0-9]/g, "").slice(0, 10);
  var sh = playersTab_(), last = sh.getLastRow();
  if (!pid || last < 2) return { ok: false, error: "not-found" };
  var rows = sh.getRange(2, 1, last - 1, 7).getValues();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (pid_(cleanCode_(r[1])) !== pid) continue;
    var stats = {}; try { stats = JSON.parse(r[5] || "{}"); } catch (err) {}
    return { ok: true, name: String(r[0]), code: String(r[1]), last: r[2] ? Utilities.formatDate(new Date(r[2]), Session.getScriptTimeZone(), "MMM d, h:mm a") : "",
      data: String(r[4] || ""), size: String(r[4] || "").length, limit: 45000, stats: stats, house: String(r[6] || "") };
  }
  return { ok: false, error: "not-found" };
}
function load_(code) {
  code = cleanCode_(code);
  var sh = playersTab_(), row = findRow_(sh, code);
  if (!row) return { ok: false, error: "not-found" };
  var r = sh.getRange(row, 1, 1, 6).getValues()[0];
  return { ok: true, name: String(r[0]), code: showCode_(code), data: String(r[4]) };
}

/* ---------- teacher lockout ----------
 * The teacher (signed in with the creator code) can pause one student, or the whole class.
 * A paused student's game shows a "paused by your teacher" screen until they are unpaused.
 * Who is paused is kept in the Players tab, column H ("Paused"), so it follows them to any computer.
 */
var TEACHER_HASH = "281buvkfyui";
function devHash_(str) {
  str = String(str || "").trim().toLowerCase() + "|sok-dev-salt";
  var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (var i = 0, ch; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
/* The owner code always works. Players the owner has made teachers send "t:" + their own player code. */
function owner_(key) { return !!key && devHash_(key) === TEACHER_HASH; }
function teacherList_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("TEACHERS") || "[]"); } catch (err) { return []; } }
function isTeacherCode_(code) { code = cleanCode_(code); return code.length >= 4 && !isDeleted_(code) && teacherList_().indexOf(pid_(code)) >= 0; }
function teacher_(key) {
  key = String(key || "");
  if (owner_(key)) return true;
  return key.indexOf("t:") === 0 && isTeacherCode_(key.slice(2));
}
function setTeacher_(pid, on) {
  pid = String(pid || ""); if (!pid) return { ok: false };
  var list = teacherList_().filter(function (x) { return x !== pid; });
  if (on) list.push(pid);
  PropertiesService.getScriptProperties().setProperty("TEACHERS", JSON.stringify(list));
  return { ok: true, teachers: list };
}
function pausedCol_(sh) { if (sh.getRange(1, 8).getValue() !== "Paused") sh.getRange(1, 8).setValue("Paused"); return 8; }
function status_(code) {
  code = cleanCode_(code);
  if (code.length >= 4 && isDeleted_(code)) return { ok: true, deleted: true, locked: false, all: false };
  if (code.length >= 4 && isRemoved_(code)) return { ok: true, removed: true, locked: false, all: false };
  var all = PropertiesService.getScriptProperties().getProperty("LOCK_ALL") === "1";
  var sh = playersTab_(), row = code.length >= 4 ? findRow_(sh, code) : 0, me = false;
  if (row) me = String(sh.getRange(row, pausedCol_(sh)).getValue()) === "yes";
  var tch = code.length >= 4 && isTeacherCode_(code);
  return { ok: true, locked: tch ? false : (me || all), all: all, teacher: tch, invites: code.length >= 4 ? coopInvites_(code) : [], ann: annGet_(), season: seasonGet_() };
}
/* A classmate's profile card (only the fields the game chose to share) */
function profile_(user) {
  user = String(user || "").trim().toLowerCase(); if (!user) return { ok: false, error: "missing" };
  var p = players_().filter(function (x) { return String(x.name).trim().toLowerCase() === user && x.code !== "OWNER1000"; })[0];
  if (!p || !p.stats || !p.stats.pf) return { ok: true, profile: null };
  var f = p.stats.pf, keep = ["name","av","lvl","lg","lgn","ti","fav","favn","rare","rn","rr","best","boss","waves","lore","ach","achN","hero","duels"], out = {};
  keep.forEach(function (k) { if (f[k] !== undefined) out[k] = f[k]; });
  out.name = p.name;
  return { ok: true, profile: out };
}
/* League seasons: the teacher starts a new one; each game pays out the old season when it sees the new id */
function seasonGet_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("SEASON") || "null"); } catch (e) { return null; }
}
function seasonStart_() {
  var old = seasonGet_(), n = (old && old.n || 0) + 1, s = { id: "s" + n + "-" + Date.now(), n: n, at: Date.now() };
  PropertiesService.getScriptProperties().setProperty("SEASON", JSON.stringify(s));
  return { ok: true, season: s };
}
/* Announcement banner shown at the top of every student's game */
function annGet_() {
  try { var a = JSON.parse(PropertiesService.getScriptProperties().getProperty("ANNOUNCE") || "null"); return a && a.on ? a : null; } catch (e) { return null; }
}
function announce_(text, rcode, on) {
  var a = { on: !!on, text: String(text || "").replace(/[<>]/g, "").slice(0, 220), code: String(rcode || "").replace(/[^A-Za-z0-9 \-]/g, "").slice(0, 40), at: Date.now() };
  if (a.on && !a.text && !a.code) return { ok: false, error: "empty" };
  PropertiesService.getScriptProperties().setProperty("ANNOUNCE", JSON.stringify(a));
  return { ok: true, ann: a.on ? a : null };
}
function roster_() {
  var sh = playersTab_(), last = sh.getLastRow(), col = pausedCol_(sh), list = [];
  var online = {}, teachers = teacherList_(), removed = removedList_();
  online_().players.forEach(function (o) { online[o.pid] = o; });
  if (last >= 2) sh.getRange(2, 1, last - 1, col).getValues().forEach(function (r) {
    if (!r[0]) return;
    var pid = pid_(cleanCode_(r[1])), o = online[pid];
    list.push({ user: String(r[0]), pid: pid, removed: removed.indexOf(pid) >= 0, teacher: teachers.indexOf(pid) >= 0, paused: String(r[col - 1]) === "yes", online: !!o, doing: o ? o.doing : "", minutes: o ? o.minutes : 0,
      last: r[2] ? Utilities.formatDate(new Date(r[2]), Session.getScriptTimeZone(), "MMM d, h:mm a") : "" });
  });
  list.sort(function (a, b) { return (b.online - a.online) || a.user.localeCompare(b.user); });
  return { ok: true, players: list, all: PropertiesService.getScriptProperties().getProperty("LOCK_ALL") === "1", duelsOn: duelsOn_() };
}
function lock_(pid, on) {
  var sh = playersTab_(), last = sh.getLastRow(), col = pausedCol_(sh);
  if (last >= 2) {
    var codes = sh.getRange(2, 2, last - 1, 1).getValues();
    for (var i = 0; i < codes.length; i++) if (pid_(cleanCode_(codes[i][0])) === pid) { sh.getRange(i + 2, col).setValue(on ? "yes" : ""); break; }
  }
  return roster_();
}
/* ---------- deleting a player ----------
 * The teacher can delete a player. Their row leaves the Players and Online tabs (so they drop off the
 * leaderboard and the class list), and their code is remembered as deleted so their game can't quietly
 * save them back. Their game shows "your account was removed" and lets them start a new account.
 */
/* ---------- removing a player (reversible) ----------
 * Removing takes a player off this server's class list, leaderboards and "playing now" list, but keeps their
 * row and save exactly as they are. Reactivating puts them straight back. Their game is told they were removed:
 * on the GitHub link it moves to the public server with all its progress; on the school Site it shows a calm notice.
 */
function removedList_() { var s = PropertiesService.getScriptProperties().getProperty("REMOVED") || ""; return s ? s.split(",") : []; }
function isRemoved_(code) { return removedList_().indexOf(pid_(code)) >= 0; }
function setRemoved_(pid, on) {
  pid = String(pid || "").replace(/[^a-f0-9]/g, "").slice(0, 10);
  if (!pid) return { ok: false, error: "no-player" };
  var list = removedList_().filter(function (x) { return x !== pid; });
  if (on) list.push(pid);
  PropertiesService.getScriptProperties().setProperty("REMOVED", list.slice(-600).join(","));
  try { writeBoard_(); } catch (err) {}
  return roster_();
}
function deletedList_() { var s = PropertiesService.getScriptProperties().getProperty("DELETED") || ""; return s ? s.split(",") : []; }
function isDeleted_(code) { return deletedList_().indexOf(pid_(code)) >= 0; }
function deletePlayer_(pid) {
  pid = String(pid || "").replace(/[^a-f0-9]/g, "").slice(0, 10);
  if (!pid) return { ok: false, error: "no-player" };
  [playersTab_(), onlineTab_()].forEach(function (sh) {
    var last = sh.getLastRow(); if (last < 2) return;
    var codes = sh.getRange(2, 2, last - 1, 1).getValues();
    for (var i = codes.length - 1; i >= 0; i--) if (pid_(cleanCode_(codes[i][0])) === pid) sh.deleteRow(i + 2);
  });
  var list = deletedList_(); if (list.indexOf(pid) < 0) list.push(pid);
  PropertiesService.getScriptProperties().setProperty("DELETED", list.slice(-600).join(","));
  try { writeBoard_(); } catch (err) {}
  return roster_();
}
function lockAll_(on) {
  PropertiesService.getScriptProperties().setProperty("LOCK_ALL", on ? "1" : "");
  return roster_();
}

/* ---------- class leaderboard ---------- */
var CATS = [
  ["endless", function (s) { return s.endless || 0; }, function (s) { return "Wave " + (s.endless || 0); }, function (s) { return ""; }],
  ["wins", function (s) { return (s.wins || 0) * 10 + (s.hardRank || 0); }, function (s) { return (s.wins || 0) + " wins"; }, function (s) { return s.hardest ? "Hardest: " + s.hardest : ""; }],
  ["bosses", function (s) { return s.bosses || 0; }, function (s) { return (s.bosses || 0) + " bosses"; }, function (s) { return ""; }],
  ["cards", function (s) { return (s.cards || 0) * 100 + (s.fa || 0); }, function (s) { return (s.cards || 0) + "/" + (s.cardsMax || 50) + " cards"; }, function (s) { return (s.fa || 0) + " Full Art"; }],
  ["bounties", function (s) { return s.bounties || 0; }, function (s) { return (s.bounties || 0) + " bounties"; }, function (s) { return s.brank ? s.brank + " rank" : ""; }],
  ["quiz", function (s) { return s.quiz || 0; }, function (s) { return (s.quiz || 0) + " correct"; }, function (s) { return ""; }],
  ["week", function (s) { return s.wk === weekKey_() ? (s.week || 0) : 0; }, function (s) { return (s.wk === weekKey_() ? (s.week || 0) : 0) + " waves"; }, function (s) { return ""; }],
  ["duels", function (s) { return s.duels || 0; }, function (s) { return (s.duels || 0) + " duels won"; }, function (s) { return ""; }],
  ["level", function (s) { return (s.lvl || 0) * 1000000 + (s.xp || 0); }, function (s) { return "Level " + (s.lvl || 1); }, function (s) { return s.ti || ""; }],
  ["league", function (s) { var se = seasonGet_(); return se && s.sea && s.sea !== se.id ? 0 : (s.lp || 0); }, function (s) { return (s.lp || 0) + " LP"; }, function (s) { return s.lgn || ""; }]
];

function weekKey_() {
  var d = new Date(), j = new Date(d.getFullYear(), 0, 1);
  return d.getFullYear() + "-" + Math.floor(((d - j) / 86400000 + j.getDay()) / 7);
}

function players_() {
  var sh = playersTab_(), last = sh.getLastRow(), removedSet = {};
  removedList_().forEach(function (x) { removedSet[x] = 1; });
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 6).getValues().map(function (r) {
    var st = {}; try { st = JSON.parse(r[5] || "{}"); } catch (err) {}
    return { name: String(r[0]), code: cleanCode_(r[1]), stats: st };
  }).filter(function (p) { return p.name && removedSet[pid_(p.code)] !== 1; });
}

function board_() {
  var ps = players_().filter(function (p) { return p.code !== "OWNER1000"; }), out = { updated: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "MMM d, h:mm a") };
  CATS.forEach(function (c) {
    out[c[0]] = ps.map(function (p) { return { user: p.name, av: String(p.stats.av || ""), score: c[1](p.stats), value: c[2](p.stats), extra: c[3](p.stats), lvl: p.stats.lvl || 0, lg: p.stats.lg || 0, ti: String(p.stats.ti || "") }; })
      .filter(function (e) { return e.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 10)
      .map(function (e) { return { user: e.user, av: e.av, value: e.value, extra: e.extra, lvl: e.lvl, lg: e.lg, ti: e.ti }; });
  });
  return out;
}

/* Keeps a readable "Leaderboard" tab in the Sheet, best Endless wave first. */
function writeBoard_() {
  var sh = tab_("Leaderboard", ["Name"]);
  var rows = [["Name", "Endless best wave", "Sieges won", "Hardest beaten", "Bosses", "Cards found", "Full Art", "Bounties", "Book questions right", "Waves this week", "Glory"]];
  players_().forEach(function (p) {
    var s = p.stats;
    rows.push([p.name, s.endless || 0, s.wins || 0, s.hardest || "", s.bosses || 0, s.cards || 0, s.fa || 0, s.bounties || 0, s.quiz || 0, s.wk === weekKey_() ? (s.week || 0) : 0, s.glory || 0]);
  });
  sh.clearContents();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  if (rows.length > 2) sh.getRange(2, 1, rows.length - 1, rows[0].length).sort({ column: 2, ascending: false });
}

/* ---------- who is playing right now ---------- */
function onlineTab_() { return tab_(ONLINE, ["Name", "Code", "Playing since", "Last seen", "Doing", "Minutes this session"]); }

function beat_(b) {
  var code = cleanCode_(b.code), name = cleanName_(b.name);
  if (code.length < 4 || !name || isDeleted_(code)) return;
  var sh = onlineTab_(), row = findRow_(sh, code), now = new Date();
  var started = new Date(Number(b.started) || now.getTime());
  var values = [[name, showCode_(code), started, now, String(b.doing || "").slice(0, 60), Math.max(0, Math.round((now - started) / 60000)), b.help ? "yes" : ""]];
  if (sh.getRange(1, 7).getValue() !== "Help") sh.getRange(1, 7).setValue("Help");
  if (row) sh.getRange(row, 1, 1, 7).setValues(values);
  else sh.appendRow(values[0]);
}

function online_() {
  var sh = onlineTab_(), last = sh.getLastRow(), now = new Date(), out = [], cards = tradeCards_();
  var gone = {}; removedList_().forEach(function (x) { gone[x] = 1; });
  if (last >= 2) sh.getRange(2, 1, last - 1, 7).getValues().forEach(function (r) {
    if (r[0] && r[3] && (now - new Date(r[3])) < 3 * 60000) {
      var code = cleanCode_(r[1]);
      if (gone[pid_(code)] === 1) return;
      out.push({ user: String(r[0]), pid: pid_(code), av: cards["av:" + code] || "", cards: cards[code] || {}, minutes: Math.max(0, Math.round((now - new Date(r[2])) / 60000)), doing: String(r[4] || ""), help: String(r[6]) === "yes" });
    }
  });
  out.sort(function (a, b) { return b.minutes - a.minutes; });
  return { players: out, updated: Utilities.formatDate(now, Session.getScriptTimeZone(), "h:mm a") };
}

/* ---------- card trading ----------
 * A player offers cards and/or Silver to another player who is online, and asks for cards and/or Silver back.
 * The other player accepts or declines. Each player's game then swaps the cards on its own side.
 * Players are only ever shown each other's names, never their codes.
 */
var TRADES = "Trades";
function tradesTab_() { return tab_(TRADES, ["Trade", "From", "To", "Gives", "Gives Silver", "Wants", "Wants Silver", "Status", "Sent", "From id", "To id"]); }

function pid_(code) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "sok-player|" + code);
  return bytes.slice(0, 5).map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}

/* Cards each player can trade (sent by their game with every save). */
function tradeCards_() {
  var sh = playersTab_(), last = sh.getLastRow(), out = {};
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 6).getValues().forEach(function (r) {
    try { var st = JSON.parse(r[5] || "{}"); out[cleanCode_(r[1])] = st.tr || {}; out["av:" + cleanCode_(r[1])] = String(st.av || ""); } catch (err) {}
  });
  return out;
}

function idList_(a) { return (Array.isArray(a) ? a : []).map(function (x) { return String(x).replace(/[^A-Za-z0-9_]/g, "").slice(0, 30); }).filter(String).slice(0, 10); }

function tradeOffer_(b) {
  var code = cleanCode_(b.code), id = String(b.id || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 16);
  if (code.length < 4 || !id || !b.toPid) return;
  var sh = tradesTab_(), last = sh.getLastRow();
  if (last >= 2 && sh.getRange(2, 1, last - 1, 1).getValues().some(function (r) { return String(r[0]) === id; })) return;
  var toName = "", ol = online_().players;
  for (var i = 0; i < ol.length; i++) if (ol[i].pid === b.toPid) toName = ol[i].user;
  if (!toName) toName = String(b.toName || "").slice(0, 24);
  sh.appendRow([id, cleanName_(b.name), toName, JSON.stringify(idList_(b.give)), Math.max(0, Math.floor(Number(b.giveSilver) || 0)),
    JSON.stringify(idList_(b.want)), Math.max(0, Math.floor(Number(b.wantSilver) || 0)), "waiting", new Date(), pid_(code), String(b.toPid).slice(0, 12)]);
}

/* answer: "accept" or "decline" (by the player it was sent to), "cancel" (by the sender) */
function tradeAnswer_(b) {
  var code = cleanCode_(b.code), me = pid_(code), sh = tradesTab_(), last = sh.getLastRow();
  if (last < 2) return;
  var rows = sh.getRange(2, 1, last - 1, 11).getValues();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[0]) !== String(b.id) || r[7] !== "waiting") continue;
    var status = "";
    if (b.answer === "accept" && r[10] === me) status = "accepted";
    if (b.answer === "decline" && r[10] === me) status = "declined";
    if (b.answer === "cancel" && r[9] === me) status = "cancelled";
    if (status) sh.getRange(i + 2, 8).setValue(status);
    return;
  }
}

/* Everything from the last 3 days that involves this player. */
function trades_(code) {
  code = cleanCode_(code);
  var me = pid_(code), sh = tradesTab_(), last = sh.getLastRow(), now = new Date(), out = [];
  if (last >= 2) sh.getRange(2, 1, last - 1, 11).getValues().forEach(function (r, i) {
    if (r[9] !== me && r[10] !== me) return;
    if (now - new Date(r[8]) > 3 * 86400000) return;
    var status = String(r[7]);
    if (status === "waiting" && now - new Date(r[8]) > 86400000) { status = "expired"; sh.getRange(i + 2, 8).setValue(status); }
    out.push({ id: String(r[0]), mine: r[9] === me, from: String(r[1]), to: String(r[2]), give: JSON.parse(r[3] || "[]"), giveSilver: Number(r[4]) || 0,
      want: JSON.parse(r[5] || "[]"), wantSilver: Number(r[6]) || 0, status: status });
  });
  return { ok: true, me: me, trades: out };
}

/* ---------- class info: houses, raid boss and duels in one request ---------- */
function classInfo_(code) {
  code = cleanCode_(code);
  return { ok: true, me: pid_(code), houses: houses_(), raid: raidState_(code), duels: duels_(code), duelsOn: duelsOn_(), moot: mootState_(code) };
}

/* ---------- houses ---------- */
function houses_() {
  var sh = playersTab_(), last = sh.getLastRow(), out = {};
  Object.keys(HOUSES).forEach(function (k) { out[k] = { name: HOUSES[k], points: 0, members: 0 }; });
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 7).getValues().forEach(function (r) {
    var h = out[String(r[6])]; if (!h) return;
    var st = {}; try { st = JSON.parse(r[5] || "{}"); } catch (err) {}
    h.members++; h.points += Math.max(0, Math.floor(Number(st.hpts) || 0));
  });
  return out;
}

/* ---------- class raid boss ----------
 * Every wave a student holds hits the boss. When the class brings it down, everyone who hit it gets a reward
 * and a new, tougher boss appears. Boss health grows with how many students have played this week.
 */
function raidTab_() { return tab_("Raid", ["Round", "Name", "Code", "Damage", "Last hit"]); }
function raidProps_() {
  var pr = PropertiesService.getScriptProperties();
  var st = { round: Number(pr.getProperty("RAID_ROUND")) || 0, max: Number(pr.getProperty("RAID_MAX")) || 0, dmg: Number(pr.getProperty("RAID_DMG")) || 0 };
  if (!st.round) st = raidNew_(1);
  return st;
}
function raidNew_(round) {
  var sh = playersTab_(), last = sh.getLastRow(), active = 0, week = 7 * 86400000, now = new Date();
  if (last >= 2) sh.getRange(2, 3, last - 1, 1).getValues().forEach(function (r) { if (r[0] && now - new Date(r[0]) < week) active++; });
  var max = Math.max(400, active * 150) + (round - 1) * 50;
  var pr = PropertiesService.getScriptProperties();
  pr.setProperty("RAID_ROUND", String(round)); pr.setProperty("RAID_MAX", String(max)); pr.setProperty("RAID_DMG", "0");
  return { round: round, max: max, dmg: 0 };
}
function raidHit_(b) {
  var code = cleanCode_(b.code), name = cleanName_(b.name), dmg = Math.max(0, Math.min(500, Math.floor(Number(b.dmg) || 0)));
  if (code.length < 4 || !name || !dmg) return;
  var st = raidProps_(), sh = raidTab_(), last = sh.getLastRow(), row = 0;
  if (last >= 2) { var rows = sh.getRange(2, 1, last - 1, 3).getValues(); for (var i = 0; i < rows.length; i++) if (Number(rows[i][0]) === st.round && cleanCode_(rows[i][2]) === code) { row = i + 2; break; } }
  if (row) sh.getRange(row, 4, 1, 2).setValues([[Number(sh.getRange(row, 4).getValue()) + dmg, new Date()]]);
  else sh.appendRow([st.round, name, showCode_(code), dmg, new Date()]);
  var total = st.dmg + dmg;
  if (total >= st.max) raidNew_(st.round + 1);
  else PropertiesService.getScriptProperties().setProperty("RAID_DMG", String(total));
}
function raidState_(code) {
  var st = raidProps_(), sh = raidTab_(), last = sh.getLastRow(), top = {}, mine = {}, myDmg = 0;
  if (last >= 2) sh.getRange(2, 1, last - 1, 4).getValues().forEach(function (r) {
    var rd = Number(r[0]);
    if (rd === st.round) top[r[1]] = (top[r[1]] || 0) + Number(r[3]);
    if (cleanCode_(r[2]) === code) { if (rd === st.round) myDmg += Number(r[3]); else if (rd < st.round) mine[rd] = 1; }
  });
  var list = Object.keys(top).map(function (n) { return { name: n, dmg: top[n] }; }).sort(function (a, b) { return b.dmg - a.dmg; }).slice(0, 5);
  return { round: st.round, max: st.max, dmg: st.dmg, myDmg: myDmg, top: list, beaten: Object.keys(mine).map(Number).slice(-5) };
}

/* ---------- duels ---------- */
function duelsTab_() { return tab_("Duels", ["Duel", "From", "To", "Status", "Sent", "Winner", "From id", "To id", "From deck", "To deck", "Seed"]); }
function deck_(a) { return (Array.isArray(a) ? a : []).map(function (x) { return String(x).replace(/[^A-Za-z0-9_]/g, "").slice(0, 30); }).filter(String).slice(0, 30); }
/* the teacher can switch live duels off for the whole class (Teacher tab) */
function duelsOn_() { return PropertiesService.getScriptProperties().getProperty("DUELS_OFF") !== "1"; }
function setDuels_(on) {
  PropertiesService.getScriptProperties().setProperty("DUELS_OFF", on ? "" : "1");
  if (!on) { /* challenges nobody has answered yet are cancelled */
    var sh = duelsTab_(), last = sh.getLastRow();
    if (last >= 2) sh.getRange(2, 4, last - 1, 1).getValues().forEach(function (r, i) { if (String(r[0]) === "waiting") sh.getRange(i + 2, 4).setValue("cancelled"); });
  }
  return roster_();
}
function duelOffer_(b) {
  if (!duelsOn_()) return;
  var code = cleanCode_(b.code), id = String(b.id || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 16);
  if (code.length < 4 || !id || !b.toPid) return;
  var sh = duelsTab_(), last = sh.getLastRow();
  if (last >= 2 && sh.getRange(2, 1, last - 1, 1).getValues().some(function (r) { return String(r[0]) === id; })) return;
  var toName = "", ol = online_().players;
  for (var i = 0; i < ol.length; i++) if (ol[i].pid === b.toPid) toName = ol[i].user;
  if (!toName) toName = String(b.toName || "").slice(0, 24);
  sh.appendRow([id, cleanName_(b.name), toName, "waiting", new Date(), "", pid_(code), String(b.toPid).slice(0, 12), JSON.stringify(deck_(b.deck)), "", Math.floor(Math.random() * 1e9)]);
}
function duelAnswer_(b) {
  if (b.answer === "accept" && !duelsOn_()) return;
  var code = cleanCode_(b.code), me = pid_(code), sh = duelsTab_(), last = sh.getLastRow();
  if (last < 2) return;
  var rows = sh.getRange(2, 1, last - 1, 11).getValues();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[0]) !== String(b.id)) continue;
    if (b.answer === "result" && (r[6] === me || r[7] === me) && r[3] === "accepted") { if (!r[5]) sh.getRange(i + 2, 6).setValue(String(b.winner || "").slice(0, 24)); sh.getRange(i + 2, 4).setValue("finished"); return; }
    if (r[3] !== "waiting") return;
    if (b.answer === "accept" && r[7] === me) sh.getRange(i + 2, 4, 1, 1).setValue("accepted"), sh.getRange(i + 2, 10).setValue(JSON.stringify(deck_(b.deck)));
    if (b.answer === "decline" && r[7] === me) sh.getRange(i + 2, 4).setValue("declined");
    if (b.answer === "cancel" && r[6] === me) sh.getRange(i + 2, 4).setValue("cancelled");
    return;
  }
}
/* ---------- live duels ----------
 * A wall battle between two players. Each turn both players send the cards they played.
 * The server keeps each turn hidden until both are in, then shows them to both players,
 * who replay the same battle on their screens.
 * Moves live in Script Properties ("M_<duel id>") so they are quick to read and write.
 */
function duelRow_(id) {
  var sh = duelsTab_(), last = sh.getLastRow();
  if (last < 2) return null;
  var rows = sh.getRange(2, 1, last - 1, 11).getValues();
  for (var i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(id)) return { r: rows[i], row: i + 2, sh: sh };
  return null;
}
function matchGet_(id) { var s = PropertiesService.getScriptProperties().getProperty("M_" + id); try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function matchPut_(id, m) { PropertiesService.getScriptProperties().setProperty("M_" + id, JSON.stringify(m)); }
function matchClean_() {
  var P = PropertiesService.getScriptProperties(), all = P.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) { if (k.indexOf("M_") !== 0) return; try { if (now - JSON.parse(all[k]).t > 6 * 3600000) P.deleteProperty(k); } catch (e) { P.deleteProperty(k); } });
}
function match_(code, id, fresh) {
  code = cleanCode_(code); var me = pid_(code), d = duelRow_(id);
  if (!d) return { ok: false, error: "no-duel" };
  var r = d.r, side = r[6] === me ? 0 : r[7] === me ? 1 : -1;
  if (side < 0) return { ok: false, error: "not-yours" };
  var m = fresh || matchGet_(id) || { moves: [], cur: [null, null], seen: [0, 0], ff: -1, t: Date.now(), start: Date.now() };
  var now = Date.now();
  if (!fresh && now - (m.seen[side] || 0) > 8000) { m.seen[side] = now; m.t = now; matchPut_(id, m); }
  return { ok: true, id: String(id), side: side, status: String(r[3]), from: String(r[1]), to: String(r[2]),
    fromDeck: JSON.parse(r[8] || "[]"), toDeck: JSON.parse(r[9] || "[]"), seed: Number(r[10]) || 1,
    moves: m.moves, ready: [!!m.cur[0], !!m.cur[1]], ff: m.ff, away: [now - Math.max(m.seen[0] || 0, m.start || now), now - Math.max(m.seen[1] || 0, m.start || now)] };
}
function matchMove_(code, id, round, mv) {
  code = cleanCode_(code); var me = pid_(code), d = duelRow_(id);
  if (!d) return { ok: false, error: "no-duel" };
  var side = d.r[6] === me ? 0 : d.r[7] === me ? 1 : -1;
  if (side < 0 || String(d.r[3]) !== "accepted") return match_(code, id);
  mv = String(mv || ""); if (mv.length > 400 || !/^(-|[a-z0-9_]+@-?[0-4](,[a-z0-9_]+@-?[0-4]){0,20})$/.test(mv)) return { ok: false, error: "bad-move" };
  var lock = LockService.getScriptLock(); lock.tryLock(10000);
  try {
    var m = matchGet_(id) || { moves: [], cur: [null, null], seen: [0, 0], ff: -1, t: Date.now(), start: Date.now() };
    if (Number(round) === m.moves.length && !m.cur[side] && m.ff < 0) {
      m.cur[side] = mv; m.seen[side] = Date.now(); m.t = Date.now();
      if (m.cur[0] && m.cur[1]) { m.moves.push([m.cur[0], m.cur[1]]); m.cur = [null, null]; }
      matchPut_(id, m);
      if (Math.random() < 0.05) matchClean_();
    }
    return match_(code, id, m);
  } finally { try { lock.releaseLock(); } catch (e) {} }
}
function matchForfeit_(code, id, self) {
  code = cleanCode_(code); var me = pid_(code), d = duelRow_(id);
  if (!d) return { ok: false, error: "no-duel" };
  var side = d.r[6] === me ? 0 : d.r[7] === me ? 1 : -1;
  if (side < 0) return { ok: false, error: "not-yours" };
  var m = matchGet_(id) || { moves: [], cur: [null, null], seen: [0, 0], ff: -1, t: Date.now(), start: Date.now() };
  var other = 1 - side, now = Date.now();
  if (m.ff < 0) {
    if (self) m.ff = side;
    else if (now - Math.max(m.seen[other] || 0, m.start || now) > 60000 && !m.cur[other]) m.ff = other;
    m.t = now; matchPut_(id, m);
  }
  return match_(code, id, m);
}
function duels_(code) {
  var me = pid_(code), sh = duelsTab_(), last = sh.getLastRow(), now = new Date(), out = [];
  if (last >= 2) sh.getRange(2, 1, last - 1, 11).getValues().forEach(function (r, i) {
    if (r[6] !== me && r[7] !== me) return;
    if (now - new Date(r[4]) > 3 * 86400000) return;
    var status = String(r[3]);
    if (status === "waiting" && now - new Date(r[4]) > 3600000) { status = "expired"; sh.getRange(i + 2, 4).setValue(status); }
    out.push({ id: String(r[0]), mine: r[6] === me, from: String(r[1]), to: String(r[2]), status: status, sent: new Date(r[4]).getTime(),
      fromDeck: JSON.parse(r[8] || "[]"), toDeck: JSON.parse(r[9] || "[]"), seed: Number(r[10]) || 1 });
  });
  return out;
}

/* ---------- Suggestion box ---------- */
var SUGGEST = "Suggestions";
var SUG_KINDS = ["Idea", "Card idea", "Story idea", "Bug"];
function suggestTab_() { return tab_(SUGGEST, ["Sent", "Name", "Code", "Type", "Suggestion", "Status"]); }
function sugText_(s, max) {
  s = String(s || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s; /* never let a suggestion run as a spreadsheet formula */
  return s;
}
function suggest_(b) {
  var code = cleanCode_(b.code), name = cleanName_(b.name), text = sugText_(b.text, 500);
  if (code.length < 4 || !name || text.length < 3 || isDeleted_(code)) return;
  var kind = SUG_KINDS.indexOf(b.kind) >= 0 ? b.kind : "Idea";
  var sh = suggestTab_(), last = sh.getLastRow(), today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"), count = 0;
  if (last >= 2) {
    var start = Math.max(2, last - 300);
    sh.getRange(start, 1, last - start + 1, 3).getValues().forEach(function (r) {
      var d = r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "yyyy-MM-dd") : String(r[0]).slice(0, 10);
      if (String(r[2]) === showCode_(code) && d === today) count++;
    });
  }
  if (count >= 5) return; /* 5 a day per student keeps the box readable */
  sh.appendRow([new Date(), name, showCode_(code), kind, text, "New"]);
}
function suggestions_() {
  var sh = suggestTab_(), last = sh.getLastRow(), list = [];
  if (last >= 2) {
    var start = Math.max(2, last - 99);
    sh.getRange(start, 1, last - start + 1, 6).getValues().forEach(function (r, i) {
      if (String(r[5]) === "Hidden") return;
      list.push({ row: start + i, sent: r[0] instanceof Date ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), "MMM d, h:mm a") : String(r[0]),
        name: String(r[1]), kind: String(r[3]), text: String(r[4]).replace(/^'/, ""), status: String(r[5] || "New") });
    });
  }
  list.reverse();
  return { ok: true, suggestions: list };
}
function sugMark_(row, status) {
  row = parseInt(row, 10);
  if (["New", "Planned", "Done", "Hidden"].indexOf(status) < 0) return { ok: false };
  var sh = suggestTab_();
  if (!(row >= 2 && row <= sh.getLastRow())) return { ok: false };
  sh.getRange(row, 6).setValue(status);
  return { ok: true };
}

/* ---------- Dragon-Moot: a class event the teacher starts from the Teacher tab ----------
 * The whole class fights one dragon. Each student can send 3 fights a day (up to 400 damage each).
 * If the class brings it down before time runs out, everyone who hit it gets a reward. */
function mootTab_() { return tab_("Moot", ["Event", "Name", "Code", "Damage", "Fights today", "Last hit"]); }
function mootProps_() {
  var raw = PropertiesService.getScriptProperties().getProperty("MOOT"), st = null;
  try { st = JSON.parse(raw || "null"); } catch (err) {}
  return st || { on: false };
}
function mootSave_(st) { PropertiesService.getScriptProperties().setProperty("MOOT", JSON.stringify(st)); }
function mootStart_(hp, days) {
  hp = Math.max(200, Math.min(50000, Math.floor(Number(hp) || 6000)));
  days = Math.max(1, Math.min(14, Math.floor(Number(days) || 7)));
  var st = { on: true, id: "m" + Date.now(), max: hp, dmg: 0, beaten: false, started: Date.now(), ends: Date.now() + days * 86400000 };
  mootSave_(st);
  return { ok: true, moot: mootState_("") };
}
function mootStop_() { var st = mootProps_(); st.on = false; mootSave_(st); return { ok: true, moot: mootState_("") }; }
function mootHit_(b) {
  var code = cleanCode_(b.code), name = cleanName_(b.name), dmg = Math.max(0, Math.min(400, Math.floor(Number(b.dmg) || 0)));
  if (code.length < 4 || !name || !dmg || isDeleted_(code)) return;
  /* doPost already holds the script lock, so two hits can't clash */
  {
    var st = mootProps_(); if (!st.on || st.beaten || Date.now() > st.ends) return;
    var sh = mootTab_(), last = sh.getLastRow(), row = 0, today = new Date().toDateString();
    if (last >= 2) { var rows = sh.getRange(2, 1, last - 1, 6).getValues(); for (var i = 0; i < rows.length; i++) if (String(rows[i][0]) === st.id && cleanCode_(rows[i][2]) === code) { row = i + 2; break; } }
    if (row) {
      var r = sh.getRange(row, 1, 1, 6).getValues()[0], n = new Date(r[5]).toDateString() === today ? Number(r[4]) || 0 : 0;
      if (n >= 3) return; /* 3 fights a day */
      sh.getRange(row, 4, 1, 3).setValues([[Number(r[3]) + dmg, n + 1, new Date()]]);
    } else sh.appendRow([st.id, name, showCode_(code), dmg, 1, new Date()]);
    st.dmg += dmg; if (st.dmg >= st.max) { st.dmg = st.max; st.beaten = true; }
    mootSave_(st);
  }
}
function mootState_(code) {
  var st = mootProps_(); if (!st.id) return { on: false };
  var live = st.on && (st.beaten || Date.now() <= st.ends);
  var sh = mootTab_(), last = sh.getLastRow(), top = {}, mine = 0;
  if (last >= 2) sh.getRange(2, 1, last - 1, 4).getValues().forEach(function (r) {
    if (String(r[0]) !== st.id) return;
    top[r[1]] = (top[r[1]] || 0) + Number(r[3]);
    if (code && cleanCode_(r[2]) === code) mine += Number(r[3]);
  });
  var list = Object.keys(top).map(function (n) { return { name: n, dmg: top[n] }; }).sort(function (a, b) { return b.dmg - a.dmg; }).slice(0, 3);
  return { on: live, id: st.id, max: st.max, dmg: st.dmg, beaten: !!st.beaten, ends: st.ends, myDmg: mine, top: list };
}

/* ---------- Hop in: classmates help each other in Siege mode ----------
 * The player in a siege (the host) sends a small picture of their battle every few seconds.
 * Helpers see it and send one helping action per host turn. The host's game applies it.
 * Up to 2 helpers in a siege, up to 5 in the Winter Dungeon.
 * Everything lives in the script cache for a few minutes, so nothing is written to the Sheet. */
function coopKey_(hostPid) { return "coop:" + String(hostPid || "").replace(/[^a-f0-9]/g, "").slice(0, 12); }
function coopGet_(hostPid) { try { return JSON.parse(CacheService.getScriptCache().get(coopKey_(hostPid)) || "null"); } catch (err) { return null; } }
function coopPut_(hostPid, st) { CacheService.getScriptCache().put(coopKey_(hostPid), JSON.stringify(st), 600); }
function coopLock_(f) { var lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return { ok: false, error: "busy" }; try { return f(); } finally { lock.releaseLock(); } }
function coopHost_(code, snap) {
  code = cleanCode_(code); if (code.length < 4 || isDeleted_(code)) return { ok: false };
  var pid = pid_(code), s = null;
  try { s = JSON.parse(String(snap || "null")); } catch (err) {}
  return coopLock_(function () {
    var st = coopGet_(pid) || { helpers: {}, q: [] }, now = Date.now();
    st.snap = s; st.at = now;
    Object.keys(st.helpers).forEach(function (h) { if (now - st.helpers[h].t > 30000) delete st.helpers[h]; });
    var q = st.q || []; st.q = [];
    coopPut_(pid, st);
    return { ok: true, helpers: Object.keys(st.helpers).map(function (h) { return st.helpers[h].name; }), actions: q };
  });
}
function coopJoin_(code, name, host) {
  code = cleanCode_(code); name = cleanName_(name); if (code.length < 4 || !name || isDeleted_(code)) return { ok: false };
  return coopLock_(function () {
    var st = coopGet_(host); if (!st || !st.snap || Date.now() - st.at > 30000) return { ok: false, error: "gone" };
    var me = pid_(code); if (me === String(host)) return { ok: false, error: "self" };
    var cap = st.snap && st.snap.d ? 5 : 2; /* the Winter Dungeon takes a whole team of helpers */
    if (!st.helpers[me] && Object.keys(st.helpers).length >= cap) return { ok: false, error: "full", cap: cap };
    st.helpers[me] = { name: name, t: Date.now(), used: st.helpers[me] ? st.helpers[me].used : -1 };
    coopPut_(host, st);
    return { ok: true };
  });
}
function coopView_(code, host) {
  code = cleanCode_(code); var me = pid_(code), st = coopGet_(host);
  if (!st || !st.snap || Date.now() - st.at > 30000) return { ok: true, gone: true };
  if (st.helpers[me]) { st.helpers[me].t = Date.now(); coopPut_(host, st); }
  return { ok: true, snap: st.snap, joined: !!st.helpers[me], used: st.helpers[me] ? st.helpers[me].used : -1,
    helpers: Object.keys(st.helpers).map(function (h) { return st.helpers[h].name; }) };
}
function coopAct_(code, name, host, act) {
  code = cleanCode_(code); if (code.length < 4 || isDeleted_(code)) return { ok: false };
  var a = null; try { a = JSON.parse(String(act || "null")); } catch (err) {}
  if (!a || ["unit", "strike", "aid", "shield"].indexOf(a.k) < 0) return { ok: false, error: "bad" };
  return coopLock_(function () {
    var me = pid_(code), st = coopGet_(host); if (!st || !st.snap || !st.helpers[me]) return { ok: false, error: "gone" };
    var turnKey = String(st.snap.w) + ":" + String(st.snap.t);
    if (st.helpers[me].used === turnKey) return { ok: false, error: "used" };
    st.helpers[me].used = turnKey; st.helpers[me].t = Date.now();
    st.q = (st.q || []).concat([{ k: a.k, id: String(a.id || "").slice(0, 30), lane: Math.max(0, Math.min(4, Number(a.lane) || 0)), from: cleanName_(name) || st.helpers[me].name }]);
    coopPut_(host, st);
    return { ok: true, used: turnKey };
  });
}
function coopLeave_(code, host) {
  code = cleanCode_(code); var me = pid_(code);
  return coopLock_(function () { var st = coopGet_(host); if (st && st.helpers[me]) { delete st.helpers[me]; coopPut_(host, st); } return { ok: true }; });
}

/* ---------- Party invites: a player in a siege or the Winter Dungeon asks a classmate to hop in ---------- */
function invKey_(pid) { return "inv:" + String(pid || "").replace(/[^a-f0-9]/g, "").slice(0, 12); }
function coopInvites_(code) {
  var c = CacheService.getScriptCache(), list = [];
  try { list = JSON.parse(c.get(invKey_(pid_(cleanCode_(code)))) || "[]"); } catch (err) {}
  var now = Date.now();
  return list.filter(function (x) { return now - x.at < 120000; });
}
function coopInvite_(code, name, to) {
  code = cleanCode_(code); name = cleanName_(name); to = String(to || "").replace(/[^a-f0-9]/g, "").slice(0, 12);
  if (code.length < 4 || !name || !to || isDeleted_(code)) return { ok: false };
  var me = pid_(code); if (me === to) return { ok: false, error: "self" };
  return coopLock_(function () {
    var c = CacheService.getScriptCache(), list = [];
    try { list = JSON.parse(c.get(invKey_(to)) || "[]"); } catch (err) {}
    var st = coopGet_(me), now = Date.now();
    list = list.filter(function (x) { return x.from !== me && now - x.at < 120000; }).slice(-4);
    list.push({ from: me, name: name, d: st && st.snap && st.snap.d ? 1 : 0, at: now });
    c.put(invKey_(to), JSON.stringify(list), 300);
    return { ok: true };
  });
}
function coopInviteDone_(code, from) {
  code = cleanCode_(code); if (code.length < 4) return { ok: false };
  return coopLock_(function () {
    var c = CacheService.getScriptCache(), key = invKey_(pid_(code)), list = [];
    try { list = JSON.parse(c.get(key) || "[]"); } catch (err) {}
    c.put(key, JSON.stringify(list.filter(function (x) { return x.from !== String(from); })), 300);
    return { ok: true };
  });
}
