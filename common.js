// 公開ページ（index.html / play.html）で共通に使うもの。
// EXP（問題と送信先）は data.js が用意する。

const STORE = {
  user: "ms_user",      // 登録した名前と、その人を区別するキー
  done: "ms_done",      // 解き終わった問題（キーごと）
  unsent: "ms_unsent",  // 送れなかった記録（あとで送り直す）
};

function loadJSON(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; }
  catch { return fallback; }
}
function saveJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

function randomId(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, b => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
}

function getUser() { return loadJSON(STORE.user, null); }

function registerUser(name) {
  const user = { name, key: randomId(8), registered_at: new Date().toISOString() };
  saveJSON(STORE.user, user);
  return user;
}

// 解いた結果（クリア／あきらめた）を、この端末に覚えておく
function getDone(user) { return (loadJSON(STORE.done, {})[user.key]) || {}; }
function setDone(user, no, outcome) {
  const all = loadJSON(STORE.done, {});
  all[user.key] = { ...(all[user.key] || {}), [no]: outcome };
  saveJSON(STORE.done, all);
}

// 記録を送る。送信先が未設定、または通信に失敗したら、この端末にためておく
async function sendRecord(record) {
  if (!EXP.endpoint) { queueRecord(record); return false; }
  try {
    await fetch(EXP.endpoint, {
      method: "POST",
      mode: "no-cors",               // Google Apps Script へはこの形で送る（返事は読めない）
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(record),
    });
    return true;
  } catch {
    queueRecord(record);
    return false;
  }
}

// ページを閉じるときの送信（途中までの記録）。完了を待てないので sendBeacon を使う
function beaconRecord(record) {
  if (!EXP.endpoint || !navigator.sendBeacon) { queueRecord(record); return; }
  const ok = navigator.sendBeacon(EXP.endpoint, new Blob([JSON.stringify(record)], { type: "text/plain;charset=utf-8" }));
  if (!ok) queueRecord(record);
}

function queueRecord(record) {
  // 同じ回の記録は新しいものだけ残す（ただし完了した記録は途中の記録より優先）
  const q = loadJSON(STORE.unsent, []);
  const keep = q.filter(r => r.session_id !== record.session_id);
  const old = q.find(r => r.session_id === record.session_id);
  keep.push(old && old.final && !record.final ? old : record);
  saveJSON(STORE.unsent, keep);
}

async function flushUnsent() {
  const q = loadJSON(STORE.unsent, []);
  if (!q.length || !EXP.endpoint) return q.length;
  saveJSON(STORE.unsent, []);
  for (const r of q) await sendRecord(r);
  return loadJSON(STORE.unsent, []).length;
}

function puzzleLabel(p) { return p.label || `問題 ${p.no}`; }
document.addEventListener("DOMContentLoaded", () => {
  for (const el of document.querySelectorAll(".count")) el.textContent = EXP.puzzles.length;
});
function puzzleByNo(no) { return EXP.puzzles.find(p => p.no === no); }
