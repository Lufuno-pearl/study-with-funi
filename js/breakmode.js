/* Break mode: school holidays without the guilt.
   Your streak freezes, study pings go quiet, the smart timetable pauses, your house sees "On break",
   and the dashboard counts down to school. Plus break goals, warm-up weeks and your year in review.
   Needs funi-v21-setup.sql. */
(() => {
  const F = window.Funi, $ = F.$, esc = F.esc, S = F.s;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const me = () => (F.me ? F.me.id : null);
  const today = () => F.todayISO();
  const prof = () => S.profile || {};
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const niceDay = (iso) => { const d = new Date(iso + "T00:00:00"); return d.getDate() + " " + MONTHS[d.getMonth()]; };
  let goals = [], goalsMissing = false, missing = false;

  /* ---------- who is on break ---------- */
  const profOf = (id) => (id === me() ? prof() : (F.profiles && F.profiles[id]) || {});
  const onBreak = (p, iso) => { iso = iso || today(); return !!(p && p.break_until && iso < p.break_until && iso >= (p.break_from || "0000")); };
  F.onBreak = (id) => onBreak(id ? profOf(id) : prof());
  F.onBreakOn = (date) => onBreak(prof(), F.isoOf(date)); // the smart timetable skips these days
  F.breakWins = (id, withFrozen) => { const p = profOf(id); return p && p.break_until ? [{ from: p.break_from || p.break_until, until: p.break_until, frozen: withFrozen && p.break_streak != null ? +p.break_streak : null }] : []; };
  // what your partners and house see
  F.breakLabel = (id) => { const p = profOf(id); return onBreak(p) && p.break_public !== false ? "On break" + (p.break_note ? " · " + p.break_note : "") : ""; };
  const daysTo = (iso) => F.daysLeft(iso);

  /* ---------- the dashboard ---------- */
  const beach = '<svg class="brk-art" viewBox="0 0 160 120" aria-hidden="true"><circle cx="122" cy="30" r="17" fill="#FFD45C"/><path d="M0 92 Q40 84 80 92 T160 90 V120 H0z" fill="#F3D79A"/><path d="M52 118 Q54 74 68 50" stroke="#8A5A2B" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M68 50 q-28-10-40 7 q19-5 40-7 q-12-21-33-19 q21 5 33 19 q7-24 31-24 q-19 10-31 24 q26-2 36 14 q-19-12-36-14z" fill="#2F9E5B"/><ellipse cx="116" cy="108" rx="22" ry="5" fill="#E2B460"/><path d="M96 108 q20-32 40 0z" fill="#FF7A8A"/><path d="M116 78 v30" stroke="#fff" stroke-width="2.5"/><path d="M8 100 q6-4 12 0 t12 0" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/></svg>';
  function streakNow() {
    const rows = F.lastCircleStats || null, mine = rows && rows.find((r) => r.user_id === me());
    if (!mine || !F.streakOf) return prof().break_streak != null ? +prof().break_streak : null;
    return F.streakOf(mine.study_days, F.breakWins(me(), true));
  }
  function recapYear() { const d = new Date(); return d.getMonth() <= 1 ? d.getFullYear() - 1 : d.getFullYear(); }
  function render() {
    const box = $("breakBox"); if (!box || !F.me) return;
    const p = prof(), on = onBreak(p);
    $("dashNext").hidden = on;
    if (on) {
      const back = p.break_until, left = daysTo(back), streak = streakNow(), warm = read("funi.warm", "1") !== "0" && left > 0 && left <= 14;
      const done = goals.filter((g) => g.done).length;
      box.innerHTML =
        '<div class="brk-hero">' + beach + '<span class="brk-eb">You\'re on break 🏖️</span><b class="brk-h">Rest is part of the plan</b><span>School starts on ' + esc(niceDay(back)) + "</span>" +
          '<span class="brk-clock" data-count="' + esc(back) + 'T08:00:00">' + F.clockLeft(back + "T08:00:00") + '</span><button type="button" class="brk-set" data-brk-open>Break settings</button></div>' +
        (warm ? '<div class="card brk-warm"><b>🔥 Warm-up time</b><span class="hint">School is ' + left + " day" + (left === 1 ? "" : "s") + " away. Get your new year ready, one small thing at a time.</span>" +
          '<div class="brk-btns">' + (F.activeYear && F.activeYear() < +back.slice(0, 4) ? '<button type="button" class="btn primary small" data-ny-start>Start ' + back.slice(0, 4) + "</button>" : '<button type="button" class="btn primary small" data-go="priorities">Add my new modules</button>') + '<button type="button" class="btn ghost small" data-go="exams">Add tests &amp; exams</button><button type="button" class="btn ghost small" data-go="study">Try a 20-min session</button></div></div>' : "") +
        '<div class="brk-row"><div class="card brk-ice"><span class="brk-num">' + (streak == null ? "🧊" : streak) + '</span><span><b>Streak frozen</b><span class="hint">' + (streak == null ? "It's safe while you're on break" : "It waits for you until " + esc(niveShort(back))) + "</span></span></div>" +
          '<button type="button" class="card brk-up" data-brk-note><b>What I\'m up to</b><span class="hint">' + (p.break_note ? esc(p.break_note) : "Tell your house what you're doing this break") + "</span></button></div>" +
        '<div class="card brk-goals"><div class="between"><h2>🎯 Break goals</h2>' + (goals.length ? '<span class="pill mint">' + done + " of " + goals.length + "</span>" : "") + "</div>" +
          (goalsMissing ? '<p class="hint">Run funi-v21-setup.sql in Supabase to switch on break goals.</p>' :
          '<p class="hint">Only if you feel like it. Learn something new, read a book, rest properly.</p>' +
          goals.map((g) => '<div class="brk-goal"><button type="button" class="check sm' + (g.done ? " on" : "") + '" data-bg-tick="' + esc(g.id) + '" aria-pressed="' + !!g.done + '" aria-label="' + (g.done ? "Not done: " : "Done: ") + esc(g.title) + '"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button><span class="grow' + (g.done ? " done" : "") + '">' + esc(g.title) + '</span><button type="button" class="x-btn" data-bg-del="' + esc(g.id) + '" aria-label="Remove ' + esc(g.title) + '">×</button></div>').join("") +
          '<form class="brk-add" id="bgForm"><input id="bgIn" maxlength="80" placeholder="Add a goal, e.g. learn Git" aria-label="New break goal"><button class="btn primary small">Add</button></form>') + "</div>" +
        '<button type="button" class="card brk-recap" data-recap><span class="brk-gift" aria-hidden="true">🎁</span><span class="grow"><b>Your ' + recapYear() + " with Funi</b><span class=\"hint\">Hours studied, tests written, your top module and best streak</span></span><svg viewBox=\"0 0 24 24\" class=\"chev\"><path d=\"M9 6l6 6-6 6\"/></svg></button>";
      box.hidden = false; return;
    }
    // not on break
    const ended = p.break_until && today() >= p.break_until && -daysTo(p.break_until) <= 3 && read("funi.brkBack", "") !== p.break_until;
    if (ended) {
      box.innerHTML = '<div class="card brk-back"><b>Welcome back! 🎒</b><span class="hint">School has started. Your streak was kept safe' + (p.break_streak ? " at " + +p.break_streak + " days" : "") + ". Study 15 minutes today to keep it going.</span>" +
        '<div class="brk-btns"><button type="button" class="btn primary small" data-go="priorities">Add my modules</button><button type="button" class="btn ghost small" data-brk-hide="back">Got it</button></div></div>';
      box.hidden = false; return;
    }
    const noTests = !F.upcoming().length && ((S.items || []).length + (S.pastItems || []).length) > 0, snooze = read("funi.brkAsk", "");
    if (noTests && (!snooze || snooze < today())) {
      box.innerHTML = '<div class="card brk-ask"><span class="brk-gift" aria-hidden="true">🏖️</span><span class="grow"><b>No tests left. Are you on holiday?</b><span class="hint">Turn on Break mode: your streak freezes and Funi stops reminding you to study.</span>' +
        '<span class="brk-btns"><button type="button" class="btn primary small" data-brk-open>Turn on Break mode</button><button type="button" class="btn ghost small" data-brk-hide="ask">Not now</button></span></span></div>';
      box.hidden = false; return;
    }
    box.hidden = true; box.innerHTML = "";
  }
  function niveShort(iso) { const d = new Date(iso + "T00:00:00"); return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3); }
  F.renderBreak = render;
  F.on("view:dash", () => { render(); refreshStreak(); });
  F.on("data", () => { if (S.view === "dash") render(); });
  F.on("login", () => { setTimeout(() => { loadGoals(); renderProfileCard(); }, 800); });
  async function refreshStreak() {
    if (!onBreak(prof()) || !F.loadCircleStats) return;
    try { F.lastCircleStats = await F.loadCircleStats(); } catch (e) {}
    if (S.view === "dash") render();
  }

  /* ---------- break goals ---------- */
  async function loadGoals() {
    if (!F.sb || !F.me) return;
    const { data, error } = await F.sb.from("break_goals").select("*").eq("user_id", me()).order("created_at");
    goalsMissing = !!error; goals = data || [];
    if (S.view === "dash") render();
  }
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "bgForm") return; e.preventDefault();
    const t = $("bgIn").value.trim(); if (!t) return;
    const { data, error } = await F.sb.from("break_goals").insert({ user_id: me(), title: t.slice(0, 80) }).select().single();
    if (error) return F.toast("Couldn't add: " + error.message, { long: true });
    goals.push(data); render(); const i = $("bgIn"); if (i) i.focus();
  });

  /* ---------- clicks ---------- */
  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-brk-open]")) return openSheet();
    if (e.target.closest("[data-brk-note]")) { openSheet(); setTimeout(() => $("brkNote").focus(), 50); return; }
    if (e.target.closest("[data-recap]")) return openRecap();
    const h = e.target.closest("[data-brk-hide]");
    if (h) {
      if (h.dataset.brkHide === "back") write("funi.brkBack", prof().break_until || "");
      else { const d = new Date(); d.setDate(d.getDate() + 14); write("funi.brkAsk", F.isoOf(d)); }
      render(); return;
    }
    const t = e.target.closest("[data-bg-tick]");
    if (t) {
      const g = goals.find((x) => x.id === t.dataset.bgTick); if (!g) return;
      g.done = !g.done; render();
      if (g.done) { F.toast("Nice one! 🎉"); if (F.chime) F.chime("message"); }
      const { error } = await F.sb.from("break_goals").update({ done: g.done }).eq("id", g.id);
      if (error) { g.done = !g.done; render(); F.toast("Couldn't save: " + error.message); }
      return;
    }
    const d = e.target.closest("[data-bg-del]");
    if (d) {
      const g = goals.find((x) => x.id === d.dataset.bgDel); if (!g) return;
      goals = goals.filter((x) => x !== g); render();
      const { error } = await F.sb.from("break_goals").delete().eq("id", g.id);
      if (error) { goals.push(g); render(); F.toast("Couldn't remove: " + error.message); }
    }
  });

  /* ---------- the settings sheet ---------- */
  function openSheet() {
    const p = prof(), on = onBreak(p);
    $("brkTitle").textContent = on ? "Break settings" : "Turn on Break mode";
    const def = new Date(); def.setDate(def.getDate() + 60);
    $("brkUntil").min = F.isoOf(new Date(Date.now() + 864e5));
    $("brkUntil").value = on ? p.break_until : "";
    $("brkUntil").placeholder = F.isoOf(def);
    $("brkNote").value = p.break_note || "";
    $("brkQuiet").checked = p.break_quiet !== false;
    $("brkPublic").checked = p.break_public !== false;
    $("brkWarm").checked = read("funi.warm", "1") !== "0";
    $("brkEnd").hidden = !on; $("brkSave").textContent = on ? "Save" : "Start my break";
    F.showError("brkError", "");
    $("brkSheet").showModal();
  }
  async function savePatch(patch) {
    const { error } = await F.sb.from("study_profiles").update(patch).eq("id", me());
    if (error) { F.showError("brkError", /break_|schema cache|column/i.test(error.message) ? "Break mode needs one setup step: run funi-v21-setup.sql in Supabase." : error.message); return false; }
    Object.assign(S.profile || (S.profile = { id: me() }), patch);
    if (F.profiles) F.profiles[me()] = Object.assign(F.profiles[me()] || {}, S.profile);
    return true;
  }
  $("brkForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const until = $("brkUntil").value, p = prof(), on = onBreak(p);
    if (!until) return F.showError("brkError", "Choose the day school starts again.");
    if (until <= today()) return F.showError("brkError", "That day has already come. Choose a day after today.");
    write("funi.warm", $("brkWarm").checked ? "1" : "0");
    const patch = { break_until: until, break_note: $("brkNote").value.trim().slice(0, 80) || null, break_quiet: $("brkQuiet").checked, break_public: $("brkPublic").checked };
    if (!on) {
      // the break starts the day after your last test or exam (if that was in the last 3 weeks), so the
      // days you rested after exams don't cost you your streak
      patch.break_from = breakStart();
      let st = null;
      try { if (F.loadCircleStats && F.streakOf) { const rows = await F.loadCircleStats(true), mine = rows && rows.find((r) => r.user_id === me()); if (mine) st = F.streakOf(mine.study_days, [{ from: patch.break_from, until }]); } } catch (er) {}
      patch.break_streak = st;
    }
    $("brkSave").disabled = true;
    const ok = await savePatch(patch);
    $("brkSave").disabled = false; if (!ok) return;
    $("brkSheet").close();
    if (!on) { F.toast("Enjoy your break! 🏖️ See you on " + niceDay(until) + ".", { long: true }); loadGoals(); }
    else F.toast("Saved.");
    afterChange();
  });
  function breakStart() {
    const t = today(), floor = new Date(); floor.setDate(floor.getDate() - 21);
    const last = (S.items || []).concat(S.pastItems || []).map((x) => x.due_date).filter((d) => d && d < t && d >= F.isoOf(floor)).sort().pop();
    if (!last) return t;
    const d = new Date(last + "T12:00:00"); d.setDate(d.getDate() + 1); return F.isoOf(d);
  }
  $("brkEnd").onclick = async () => {
    if (!(await F.confirm("End your break now?", "Study reminders come back and your smart timetable starts again. Your streak carries on from where it was.", "End break"))) return;
    if (await savePatch({ break_until: today() })) { write("funi.brkBack", today()); $("brkSheet").close(); F.toast("Welcome back! 🎒 Let's go."); afterChange(); }
  };
  function afterChange() { render(); renderProfileCard(); if (F.renderPlan && S.view === "plan") F.renderPlan(); F.emit("break:changed"); }

  /* ---------- Profile › Break mode ---------- */
  function renderProfileCard() {
    if (!$("brkStatus")) return;
    const p = prof(), on = onBreak(p);
    $("brkStatus").textContent = on ? "You're on break until " + niceDay(p.break_until) + ". Your streak is frozen and study reminders are quiet." : "On school holiday? Freeze your streak and pause study reminders until school starts.";
    $("brkOpen").textContent = on ? "Break settings" : "Turn on Break mode";
  }
  F.on("view:profile", renderProfileCard);

  /* ---------- the house: who is on break ---------- */
  function renderHouse() {
    const el = $("hsBreak"); if (!el || !F.houseCtx) return;
    const ctx = F.houseCtx(); if (!ctx.cur) { el.hidden = true; return; }
    const list = ctx.members.filter((m) => F.breakLabel(m.user_id));
    if (!list.length) { el.hidden = true; el.innerHTML = ""; return; }
    const all = list.length === ctx.members.length;
    el.innerHTML = '<div class="card hs-brk"><b>🏖️ ' + (all ? "Everyone's on break" : list.length + " on break") + "</b>" +
      list.map((m) => { const p = profOf(m.user_id); return '<div class="hs-brk-row"><span class="ava sm">' + F.avatar(p.id ? p : { id: m.user_id }) + '</span><span class="grow"><b>' + esc(m.user_id === me() ? "You" : F.nameOf(p.id ? p : { id: m.user_id })) + "</b><span>" + esc(p.break_note || "Resting") + '</span></span><span class="pill butter">Back ' + esc(niveShort(p.break_until)) + "</span></div>"; }).join("") + "</div>";
    el.hidden = false;
  }
  F.on("house:open", renderHouse);
  F.on("break:changed", renderHouse);

  /* ---------- your year in review ---------- */
  let recap = null, slide = 0;
  const hours = (sec) => { const h = sec / 3600; return h >= 10 ? Math.round(h) : Math.round(h * 10) / 10; };
  function slides(r, y) {
    const out = [];
    out.push({ c: "rc-1", k: "In " + y + " you studied", n: hours(r.seconds) + " h", t: r.seconds >= 86400 ? "That's about " + Math.round(r.seconds / 86400) + " full days with your books." : r.seconds ? "Every minute counted." : "Start a session and next year's recap fills up." });
    if (r.days) out.push({ c: "rc-2", k: "Days you studied 15+ minutes", n: String(r.days), t: r.sessions + " study session" + (r.sessions === 1 ? "" : "s") + " in total." });
    out.push({ c: "rc-3", k: "Tests and exams written", n: String(r.written || 0), t: r.written ? "Every one of them is behind you now. Proud of you." : "Add your tests next year and Funi counts them." });
    if (r.top_module) out.push({ c: "rc-4", k: "Your most-studied module", n: r.top_module, t: hours(r.top_module_seconds) + " h of your time and love." });
    if (r.streak) out.push({ c: "rc-5", k: "Your longest streak", n: r.streak + " day" + (r.streak === 1 ? "" : "s"), t: r.streak_from ? "From " + niveShort(r.streak_from) + " to " + niveShort(r.streak_to) + "." : "" });
    if (r.best_day && r.best_day_seconds) out.push({ c: "rc-6", k: "Your biggest study day", n: niveShort(r.best_day), t: hours(r.best_day_seconds) + " h of focus in one day. Legend." });
    return out;
  }
  async function openRecap(yy) {
    const y = +yy || recapYear(); slide = 0;
    $("rcTitle").textContent = "Your " + y + " with Funi";
    $("rcBody").innerHTML = '<p class="hint">Counting up your year…</p>'; $("rcBtns").hidden = true;
    $("recapSheet").showModal();
    const { data, error } = await F.sb.rpc("funi_year_recap", { y });
    if (error || !data) { $("rcBody").innerHTML = '<div class="empty"><b>One setup step first</b><span>Run funi-v21-setup.sql in Supabase to see your year in review.</span></div>'; return; }
    recap = { y, list: slides(typeof data === "string" ? JSON.parse(data) : data, y) };
    $("rcBtns").hidden = false; drawRecap();
  }
  function drawRecap() {
    const s = recap.list[slide], last = slide === recap.list.length - 1;
    $("rcBody").innerHTML = '<div class="rc-card ' + s.c + '"><span class="rc-top">' + recap.y + " · " + (slide + 1) + "/" + recap.list.length + '</span><span class="rc-k">' + esc(s.k) + '</span><span class="rc-n">' + esc(s.n) + '</span><span class="rc-t">' + esc(s.t) + "</span></div>" +
      '<div class="rc-dots">' + recap.list.map((_, i) => '<i class="' + (i === slide ? "on" : "") + '"></i>').join("") + "</div>";
    $("rcPrev").disabled = slide === 0;
    $("rcNext").textContent = last ? "Save as a picture" : "Next";
  }
  $("rcPrev").onclick = () => { if (slide > 0) { slide--; drawRecap(); } };
  $("rcNext").onclick = () => { if (slide < recap.list.length - 1) { slide++; drawRecap(); } else sharePicture(); };
  $("rcBody").addEventListener("click", (e) => { if (!recap) return; const r = e.currentTarget.getBoundingClientRect(); if (e.clientX > r.left + r.width / 2) $("rcNext").click(); else $("rcPrev").click(); });

  // one picture with the whole year, for WhatsApp status or LinkedIn
  async function sharePicture() {
    const c = document.createElement("canvas"), W = 1080, H = 1350; c.width = W; c.height = H;
    const g = c.getContext("2d"), grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#7556DC"); grad.addColorStop(1, "#E25C7E"); g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.fillStyle = "#fff"; g.textBaseline = "top";
    const name = F.nameOf(prof().id ? prof() : { id: me() });
    g.font = "800 44px Nunito, system-ui, sans-serif"; g.fillText("Study with Funi", 80, 80);
    g.font = "800 84px Nunito, system-ui, sans-serif"; g.fillText(name + "'s " + recap.y, 80, 150);
    let y = 300;
    recap.list.forEach((s) => {
      g.globalAlpha = .18; g.fillStyle = "#fff"; roundRect(g, 60, y - 18, W - 120, 138, 32); g.fill(); g.globalAlpha = 1; g.fillStyle = "#fff";
      g.font = "700 34px Nunito, system-ui, sans-serif"; g.fillText(s.k, 100, y);
      g.font = "800 64px Nunito, system-ui, sans-serif"; g.fillText(s.n, 100, y + 44);
      y += 160;
    });
    g.font = "700 32px Nunito, system-ui, sans-serif"; g.globalAlpha = .9; g.fillText("study-with-funi.vercel.app", 80, H - 90);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    if (!blob) return F.toast("Couldn't make the picture on this phone.");
    const file = new File([blob], "my-" + recap.y + "-with-funi.png", { type: "image/png" });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "My " + recap.y + " with Funi" }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    F.toast("Saved to your downloads 📸");
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  $("brkOpen").onclick = openSheet;
  F.openBreak = openSheet;
  F.openRecap = openRecap;
  if (F.me) setTimeout(() => { loadGoals(); renderProfileCard(); }, 800);
})();
