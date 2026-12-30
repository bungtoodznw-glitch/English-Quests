# Cloud Save Implementation Plan (My House, stage 1)

**Goal:** A student who logs in on another device continues from their own save.
**Architecture:** One JSON save per student in a new `M4Q_Save` tab, with a revision number. The client loads before it may upload, and resolves differences with a pure `cloudDecide` / `cloudMerge` pair. One POST carries both the save and the dashboard row.
**Tech stack:** single-file HTML/JS game, Google Apps Script, node + Playwright tests.
**Spec:** docs/superpowers/specs/2026-12-23-my-house-design.md section 7
**Execution:** native, in session (approved by the user with the design). Local commits only: do not push.

## Global constraints
- Never upload (save or dashboard row) until a load has succeeded.
- On conflict: cleared guardians and bought items are united; coins come from the newer copy.
- Reset must also clear the online copy, and an old device must not bring it back.
- Offline play works and uploads later. An old deployed `Code.gs` must keep today's dashboard sync working.
- No names or student IDs in any response.

## Review focus
- Blank new device, day rollover already saved -> server copy wins, coins kept.
- Two devices open at once -> conflict reply, merge, nothing cleared is lost.
- Upload succeeds but the reply is unreadable -> next cycle reloads and settles.
- Reset on A while B is offline with old progress -> reset wins.
- Wrong class number on load -> refused, counts toward the lock.

## Tasks
- [x] 1. `Code.gs`: `auth_(no,sid)`, `loadSave_(sid)`, `writeSave_(sid,p)`, `writeProgress_`. `GET action=load` -> `{ok,save:{rev,epoch,at,data}|null}`; `POST t:'save'` -> `{ok,rev}` or `{ok:false,reason:'conflict',save}`. Test: `tests/server.test.js`
- [x] 2. `index.html`: pure block between `/*CLOUD-PURE*/` markers: `cloudBlank(data)`, `cloudDecide(meta,data,save)` -> `'local'|'server'|'merge'`, `cloudMerge(data,at,save)`. Test: `tests/merge.test.js`
- [x] 3. `index.html`: `Cloud` module (load, push, apply), Start button waits for the load, reset raises the epoch, status line. Test: `tests/e2e.test.js`, which runs the real `Code.gs` behind the page
