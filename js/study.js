/* Funi study features: tests & exams, modules & priorities, "What do I need?", study timetable,
 * focus / study sessions (with focus time for the dashboard), and tasks & reminders. */
(function () {
  "use strict";
  const F = window.Funi, $ = F.$, esc = F.esc, S = F.s;
  const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const READY = ["", "Lost", "Shaky", "Okay", "Good", "Ready"];
  const grip = '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>';
  const bell = '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/></svg>';
  const upSvg = '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>';
  const downSvg = '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
  const tickSvg = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const key = (k) => "funi." + k + "." + (F.me ? F.me.id : "x");
  const sameCode = (a, b) => String(a || "").trim().toUpperCase() === String(b || "").trim().toUpperCase();
  F.sameCode = sameCode;

  /* =====================================================================
     TESTS & EXAMS
     ===================================================================== */
  // a test counts as written once its end time has passed (no end time: once the day is over)
  const hmNow = () => { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const written = (x) => { const today = F.todayISO(); return x.due_date < today || (x.due_date === today && !!x.end_time && hmNow() >= String(x.end_time).slice(0, 5)); };
  F.isWritten = written;
  F.upcoming = () => {
    const today = F.todayISO();
    return S.items.filter((x) => x.due_date >= today && !written(x)).sort((a, b) =>
      (a.due_date + (a.start_time || "")).localeCompare(b.due_date + (b.start_time || "")));
  };
  F.nextExamFor = (code) => F.upcoming().find((x) => sameCode(x.module, code));
  const chipClass = (n) => (n <= 7 ? "soon" : n <= 21 ? "mid" : "far");

  async function loadItems() {
    S.items = F.read(key("items"), []); S.pastItems = F.read(key("pastItems"), []);
    const { data, error } = await F.sb.from("assessments").select("*").gte("due_date", F.todayISO()).order("due_date");
    if (error) { F.status("homeStatus", "Showing your saved copy. Couldn't reach Funi's server."); return; }
    F.status("homeStatus", "");
    S.items = thisYear(data || []); F.store(key("items"), S.items);
    // tests already written (the last year), for the Written list
    const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
    const past = await F.sb.from("assessments").select("*").gte("due_date", yearAgo).lt("due_date", F.todayISO()).order("due_date", { ascending: false });
    if (!past.error) { S.pastItems = thisYear(past.data || []); F.store(key("pastItems"), S.pastItems); }
  }
  // after you start a new school year, last year's tests and tasks stay in that year's history
  const yStart = () => (F.yearStart ? F.yearStart() : "0000");
  const thisYear = (rows) => rows.filter((x) => !x.due_date || x.due_date >= yStart());
  F.thisYearOnly = thisYear;
  S.pastItems = [];
  const timeRange = (x) => (x.start_time ? F.niceTime(x.start_time) + (x.end_time ? "–" + F.niceTime(x.end_time) : "") : "");
  F.examRow = (x, withDelete) => {
    const d = F.daysLeft(x.due_date);
    const need = withDelete ? testNeed(x) : null;
    return '<div class="item"><' + (withDelete ? 'button type="button" class="txt as-btn" data-edit-exam="' + esc(x.id) + '" aria-label="Edit ' + esc(x.module) + " " + esc(x.kind) + '"' : 'div class="txt"') + "><b>" + esc(x.module) + " · " + esc(x.kind) + "</b><span>" +
      F.niceDate(x.due_date) + (x.start_time ? " · " + timeRange(x) : "") + (x.venue ? " · " + esc(x.venue) : "") +
      (need != null && !written(x) ? " · need " + Math.max(0, Math.round(need)) + "%" : "") +
      "</span></" + (withDelete ? "button" : "div") + ">" + (written(x) ? '<span class="chip-d done">✓ Written</span>' : '<span class="chip-d ' + chipClass(d) + '">' + F.tickHTML(x) + "</span>") +
      (withDelete ? '<button class="x-btn" data-del-exam="' + esc(x.id) + '" aria-label="Delete ' + esc(x.module) + " " + esc(x.kind) + '">×</button>' : "") + "</div>";
  };
  let examSeg = "soon";
  function renderExams() {
    const fromY = S.profile && S.profile.study_year ? S.profile.study_year + "-01-01" : "0000"; // older years are in history
    const done = S.items.filter(written).concat(S.pastItems.filter((x) => !S.items.some((i) => i.id === x.id))).filter((x) => x.due_date >= fromY).sort((a, b) => (b.due_date + (b.start_time || "")).localeCompare(a.due_date + (a.start_time || "")));
    document.querySelectorAll("#examSeg [data-eseg]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.eseg === examSeg)));
    const tab = document.querySelector('#examSeg [data-eseg="done"]'); if (tab) tab.textContent = "Written ✓" + (done.length ? " (" + done.length + ")" : "");
    if (examSeg === "done") {
      if (!done.length) { $("examList").innerHTML = '<div class="empty"><b>Nothing written yet</b><span>When a test or exam ends, it moves here so you can see everything you\'ve written.</span></div>'; return; }
      let html = "", month = "";
      done.forEach((x) => { const m = new Date(x.due_date + "T12:00").toLocaleDateString(undefined, { month: "long", year: "numeric" });
        if (m !== month) { html += (month ? "</div>" : "") + '<span class="label">' + esc(m) + '</span><div class="list">'; month = m; }
        html += F.examRow(x, true); });
      $("examList").innerHTML = html + "</div>"; return;
    }
    const list = F.upcoming();
    $("examList").innerHTML = list.length ? '<div class="list">' + list.map((x) => F.examRow(x, true)).join("") + "</div>"
      : '<div class="empty"><b>No tests or exams coming up</b><span>Add one and Funi starts counting down.</span></div>';
  }
  $("examSeg").addEventListener("click", (e) => { const b = e.target.closest("[data-eseg]"); if (!b) return; examSeg = b.dataset.eseg; renderExams(); });
  // move a test to Written the moment it ends, while Funi is open
  setInterval(() => { if (S.view === "exams") renderExams(); }, 60000);
  $("examList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del-exam]"); if (!b) return;
    const x = S.items.concat(S.pastItems).find((i) => i.id === b.dataset.delExam);
    if (!(await F.confirm("Delete this " + (x ? x.kind.toLowerCase() : "test") + "?", x ? x.module + " on " + F.niceDate(x.due_date) : "", "Delete"))) return;
    const { error } = await F.sb.from("assessments").delete().eq("id", b.dataset.delExam);
    if (error) return F.toast("Couldn't delete: " + error.message);
    S.items = S.items.filter((i) => i.id !== b.dataset.delExam); F.store(key("items"), S.items);
    S.pastItems = S.pastItems.filter((i) => i.id !== b.dataset.delExam); F.store(key("pastItems"), S.pastItems);
    renderExams(); F.emit("data");
  });
  let editingExam = null;
  const MARK_IDS = [["fSoFar", "so_far"], ["fDone", "done_pct"], ["fWorth", "worth_pct"], ["fWant", "want_pct"]];
  function liveNeed() {
    const v = (id) => { const n = parseFloat($(id).value); return isFinite(n) ? n : null; };
    const n = testNeed({ so_far: v("fSoFar"), done_pct: v("fDone"), worth_pct: v("fWorth"), want_pct: v("fWant") });
    $("fNeedBox").hidden = n == null;
    if (n == null) return;
    $("fNeed").textContent = Math.max(0, Math.round(n)) + "%";
    $("fNeedWant").textContent = v("fWant") + "%";
    $("fNeedNote").textContent = n > 100 ? "That's over 100%, so Funi gives this module extra hours in your timetable." : n <= 0 ? "You're already above that. Funi keeps you ticking over." : "The higher this is, the more hours Funi gives this module.";
  }
  MARK_IDS.forEach(([id]) => $(id).addEventListener("input", liveNeed));
  F.openExamSheet = (x) => {
    editingExam = x && x.id ? x : null;
    $("examForm").reset(); $("fTime").value = "09:00"; $("fEnd").value = "12:00"; $("fDate").min = editingExam ? "" : F.todayISO();
    $("moduleCodes").innerHTML = S.modules.map((m) => '<option value="' + esc(m.code) + '">').join("");
    $("examTitle").textContent = editingExam ? editingExam.module + " · " + editingExam.kind : "New test or exam";
    $("examSave").textContent = editingExam ? "Save changes" : "Save";
    if (editingExam) {
      const x0 = editingExam; $("fModule").value = x0.module; $("fKind").value = x0.kind; $("fDate").value = x0.due_date;
      $("fTime").value = x0.start_time ? String(x0.start_time).slice(0, 5) : ""; $("fEnd").value = x0.end_time ? String(x0.end_time).slice(0, 5) : ""; $("fVenue").value = x0.venue || "";
      MARK_IDS.forEach(([id, k]) => { $(id).value = x0[k] != null ? +x0[k] : ""; });
      // nothing typed yet: fill in from the marks book
      const g = x0.so_far == null && F.gradeSoFar ? F.gradeSoFar(x0.module) : null;
      if (g && g.avg != null) { $("fSoFar").value = g.avg; $("fDone").value = g.done; if (g.target && !$("fWant").value) $("fWant").value = g.target; }
    }
    $("fMarks").open = !!(editingExam && editingExam.worth_pct != null);
    liveNeed(); F.showError("examError", ""); $("examSheet").showModal();
  };
  F.editExam = (id) => { const x = S.items.concat(S.pastItems || []).find((i) => i.id === id); if (x) F.openExamSheet(x); };
  $("examList").addEventListener("click", (e) => { const b = e.target.closest("[data-edit-exam]"); if (b) F.editExam(b.dataset.editExam); });
  $("addExamBtn").onclick = () => F.openExamSheet();
  $("examForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const row = { module: $("fModule").value.trim().toUpperCase(), kind: $("fKind").value, due_date: $("fDate").value,
      start_time: $("fTime").value || null, venue: $("fVenue").value.trim() || null };
    if (!row.module || !row.due_date) return F.showError("examError", "Add the module and the date.");
    const end = $("fEnd").value || null;
    if (end && row.start_time && end <= row.start_time) return F.showError("examError", "The end time must be after the start time.");
    // your marks for this test (optional): what you need is worked out from these
    const marks = {}; let anyMark = false;
    MARK_IDS.forEach(([id, k]) => { const n = parseFloat($(id).value); marks[k] = isFinite(n) ? Math.max(0, Math.min(100, n)) : null; if (marks[k] != null) anyMark = true; });
    if (anyMark && !(marks.worth_pct > 0)) return F.showError("examError", "Add what this test is worth, so Funi can work out the mark you need.");
    $("examSave").disabled = true;
    const full = Object.assign({ end_time: end }, row, marks);
    let data, error;
    if (editingExam) {
      ({ data, error } = await F.sb.from("assessments").update(full).eq("id", editingExam.id).select().single());
      // before funi-v17-setup.sql there's no end time: save the rest
      if (error && /end_time/i.test(error.message)) { delete full.end_time; ({ data, error } = await F.sb.from("assessments").update(full).eq("id", editingExam.id).select().single()); }
      if (error && /so_far|done_pct|worth_pct|want_pct/i.test(error.message)) { $("examSave").disabled = false; return F.showError("examError", "Marks for tests need one setup step: run funi-v18-setup.sql in Supabase."); }
    } else {
      ({ data, error } = await F.sb.from("assessments").insert(full).select().single());
      if (error && /so_far|done_pct|worth_pct|want_pct|end_time|schema cache/i.test(error.message)) ({ data, error } = await F.sb.from("assessments").insert(end ? Object.assign({ end_time: end }, row) : row).select().single());
      if (error && /end_time/.test(error.message)) ({ data, error } = await F.sb.from("assessments").insert(row).select().single()); // before funi-v17-setup.sql
    }
    $("examSave").disabled = false;
    if (error) return F.showError("examError", "Couldn't save: " + error.message);
    if (editingExam) {
      [S.items, S.pastItems].forEach((arr) => { const i = arr.findIndex((x) => x.id === data.id); if (i >= 0) arr[i] = data; });
      F.store(key("items"), S.items); F.store(key("pastItems"), S.pastItems);
      $("examSheet").close(); renderExams(); F.emit("data"); if (S.view === "plan") renderPlan();
      const n = testNeed(data); F.toast(n != null ? "Saved. You need " + Math.max(0, Math.round(n)) + "% in this " + data.kind.toLowerCase() + ". Your timetable is updated." : "Saved."); return;
    }
    S.items.push(data); F.store(key("items"), S.items);
    $("examSheet").close();
    if (!S.modules.some((m) => sameCode(m.code, row.module))) await addModule(row.module, "", true);
    renderExams(); F.emit("data");
    const d = F.daysLeft(data.due_date);
    F.toast(d === 0 ? "Saved. It's today, you've got this!" : "Saved. " + d + (d === 1 ? " day" : " days") + " to go.");
  });

  /* ---------- share my exam timetable + modules with partners (never marks) ---------- */
  $("shareExamsBtn").onclick = () => {
    const exams = F.upcoming().map((x) => ({ module: x.module, kind: x.kind, due_date: x.due_date, start_time: x.start_time || null, venue: x.venue || null })).slice(0, 60);
    const modules = F.orderedModules().map((m) => ({ code: m.code, name: m.name || null })).slice(0, 30);
    if (!exams.length && !modules.length) return F.toast("Add your tests, exams or modules first, then share them.");
    F.pickPartner({ title: "Share my exam timetable", text: exams.length + " test" + (exams.length === 1 ? "" : "s") + " & exams and " + modules.length + " module" + (modules.length === 1 ? "" : "s") + ". They choose what to add. Your marks stay private." }, async (ids) => {
      const { error } = await F.sb.from("exam_shares").insert(ids.map((to) => ({ from_id: F.me.id, to_id: to, exams, modules })));
      if (error) return F.toast(/exam_shares/.test(error.message) ? "Sharing needs one setup step: run funi-v10-setup.sql in Supabase." : "Couldn't share: " + error.message, { long: true });
      F.toast("Shared! They'll get a notification to add them.");
    }, { multi: true, ok: "Share" });
  };
  let share = null;
  const examKey = (x) => [String(x.module).trim().toUpperCase(), x.kind, x.due_date].join("|");
  async function openShare(id) {
    $("shBody").innerHTML = '<p class="hint">Loading…</p>'; $("shBtns").hidden = true;
    const { data, error } = await F.sb.from("exam_shares").select("*").eq("id", id).maybeSingle();
    if (error || !data) { $("shBody").innerHTML = '<div class="empty"><b>This share isn\'t available</b><span>It may have been removed.</span></div>'; return; }
    share = data;
    const who = (F.profiles && F.profiles[data.from_id]) ? F.nameOf(F.profiles[data.from_id]) : "Your study partner";
    $("shTitle").textContent = who + "'s timetable";
    $("shSub").textContent = data.imported_at ? "You added from this before. You can add more." : "Tick what you want. Nothing is added until you tap Add.";
    const today = F.todayISO(), mine = new Set(S.items.map(examKey)), haveMods = S.modules.length > 0;
    const exams = (data.exams || []).filter((x) => x.due_date >= today);
    const mods = data.modules || [];
    const examHtml = exams.length ? exams.map((x, i) => {
      const dup = mine.has(examKey(x)), doing = S.modules.some((m) => sameCode(m.code, x.module));
      const on = !dup && (!haveMods || doing);
      return '<label class="pick-row' + (dup ? " dup" : "") + '"><input type="checkbox" data-sx="' + i + '"' + (on ? " checked" : "") + (dup ? " disabled" : "") + '><span class="grow"><b>' + esc(x.module) + " · " + esc(x.kind) + "</b><span>" +
        F.niceDate(x.due_date) + (x.start_time ? " · " + F.niceTime(x.start_time) : "") + (x.venue ? " · " + esc(x.venue) : "") + (dup ? " · already in your exams" : "") + '</span></span><span class="chip-d ' + chipClass(F.daysLeft(x.due_date)) + '">' + F.daysLeft(x.due_date) + " d</span></label>";
    }).join("") : '<p class="hint">No upcoming tests or exams in this share.</p>';
    const modHtml = mods.length ? mods.map((m, i) => {
      const have = S.modules.some((x) => sameCode(x.code, m.code));
      return '<label class="pick-row' + (have ? " dup" : "") + '"><input type="checkbox" data-sm="' + i + '"' + (!have && !haveMods ? " checked" : "") + (have ? " disabled" : "") + '><span class="grow"><b>' + esc(m.code) + "</b><span>" + esc(m.name || "Module") + (have ? " · already yours" : "") + "</span></span></label>";
    }).join("") : "";
    $("shBody").innerHTML = '<div class="between"><h2>Tests &amp; exams</h2><button type="button" class="link" data-sh-all="sx">Select all</button></div>' + examHtml +
      (mods.length ? '<div class="between" style="margin-top:8px"><h2>Modules</h2><button type="button" class="link" data-sh-all="sm">Select all</button></div>' + modHtml : "") +
      '<p class="hint">' + esc(who) + "'s marks are private and never shared.</p>";
    $("shBtns").hidden = false; countShare();
  }
  function countShare() { const n = $("shBody").querySelectorAll("input:checked:not(:disabled)").length; $("shAdd").textContent = n ? "Add " + n + " selected" : "Add selected"; $("shAdd").disabled = !n; }
  $("shBody").addEventListener("change", countShare);
  $("shBody").addEventListener("click", (e) => { const b = e.target.closest("[data-sh-all]"); if (!b) return; $("shBody").querySelectorAll("input[data-" + b.dataset.shAll + "]:not(:disabled)").forEach((c) => { c.checked = true; }); countShare(); });
  $("shAdd").onclick = async () => {
    if (!share) return;
    const exams = [...$("shBody").querySelectorAll("input[data-sx]:checked:not(:disabled)")].map((c) => share.exams.filter((x) => x.due_date >= F.todayISO())[+c.dataset.sx]);
    const mods = [...$("shBody").querySelectorAll("input[data-sm]:checked:not(:disabled)")].map((c) => share.modules[+c.dataset.sm]);
    $("shAdd").disabled = true;
    if (exams.length) {
      const rows = exams.map((x) => ({ module: String(x.module).trim().toUpperCase(), kind: x.kind, due_date: x.due_date, start_time: x.start_time || null, venue: x.venue || null }));
      const { data, error } = await F.sb.from("assessments").insert(rows).select();
      if (error) { $("shAdd").disabled = false; return F.toast("Couldn't add: " + error.message, { long: true }); }
      S.items.push(...(data || [])); F.store(key("items"), S.items);
    }
    for (const m of mods) if (!S.modules.some((x) => sameCode(x.code, m.code))) await addModule(m.code, m.name || "", true);
    await addMissingModules();
    F.sb.from("exam_shares").update({ imported_at: new Date().toISOString() }).eq("id", share.id).then(() => {}, () => {});
    F.emit("data");
    F.toast("Added " + (exams.length ? exams.length + " test" + (exams.length === 1 ? "" : "s") + "/exam" + (exams.length === 1 ? "" : "s") : "") + (exams.length && mods.length ? " and " : "") + (mods.length ? mods.length + " module" + (mods.length === 1 ? "" : "s") : "") + ". Funi is counting down!", { long: true });
    F.go("exams");
  };
  F.on("view:share", (id) => { if (id) openShare(id); });

  /* =====================================================================
     MODULES & PRIORITIES
     ===================================================================== */
  const prioMode = () => F.read(key("prioMode"), "auto");
  function needFor(m, target) {
    if (!m || m.class_mark == null) return null;
    const cm = +m.class_mark, w = Math.max(0.05, (m.exam_weight == null ? 60 : +m.exam_weight) / 100), sub = m.subminimum == null ? 40 : +m.subminimum;
    return Math.max(0, Math.ceil(Math.max((target - cm * (1 - w)) / w, sub)));
  }
  F.needFor = needFor;
  function moduleScore(m) {
    const pass = needFor(m, 50);
    const needTerm = pass == null ? 1.5 : pass > 100 ? 3.5 : Math.min(4, Math.max(0, (pass - 30) / 60 * 4));
    const exam = F.nextExamFor(m.code), d = exam ? F.daysLeft(exam.due_date) : null;
    const urgency = d == null ? 0 : Math.min(3, 6 / Math.max(d, 1));
    return needTerm + urgency + (5 - (m.confidence || 3)) / 4 * 2;
  }
  F.orderedModules = () => {
    if (prioMode() === "manual") return S.modules.slice().sort((a, b) => (a.priority || 999) - (b.priority || 999));
    return S.modules.slice().sort((a, b) => moduleScore(b) - moduleScore(a));
  };
  F.levelOf = (m) => {
    const list = F.orderedModules(), i = list.findIndex((x) => x.id === m.id), n = list.length;
    if (prioMode() === "manual") return i < Math.ceil(n / 3) ? "High" : i < Math.ceil(2 * n / 3) ? "Medium" : "Low";
    const sc = moduleScore(m); return sc >= 4.5 ? "High" : sc >= 2.5 ? "Medium" : "Low";
  };
  F.readinessOf = (m) => (m ? (m.confidence || 3) * 20 : 40);
  function whyOf(m) {
    const exam = F.nextExamFor(m.code), pass = needFor(m, 50), bits = [];
    if (pass != null) bits.push(pass > 100 ? "Needs more than 100%" : "Needs " + pass + "%");
    if (exam) bits.push(exam.kind.toLowerCase() + " in " + F.daysLeft(exam.due_date) + " days");
    if (pass == null) bits.push("class mark not added");
    const s = bits.join(" · "); return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const PILL = { High: "peach", Medium: "butter", Low: "mint" };

  async function loadModules() {
    S.modules = F.read(key("mods"), []);
    const { data, error } = await F.sb.from("modules").select("*").order("priority", { ascending: true, nullsFirst: false }).order("created_at");
    if (!error) {
      // school years (funi-v22-setup.sql): modules from years you've finished are history, not this year's
      if (data && data.length) F.hasYears = "year" in data[0];
      const old = (m) => m.archived || (F.isOldYear && F.isOldYear(m));
      S.oldModules = (data || []).filter(old); S.modules = (data || []).filter((m) => !old(m)); F.store(key("mods"), S.modules);
    }
  }
  F.loadModules = loadModules;
  async function syncMatchModules() {
    if (!F.sb || !F.me) return;
    const codes = [...new Set(S.modules.map((m) => m.code.trim().toUpperCase()))];
    if (codes.length) await F.sb.from("study_profile_modules").upsert(codes.map((c) => ({ user_id: F.me.id, module_code: c, updated_at: new Date().toISOString() })), { onConflict: "user_id,module_code" });
    const { data } = await F.sb.from("study_profile_modules").select("module_code").eq("user_id", F.me.id);
    for (const r of data || []) if (!codes.includes(String(r.module_code).toUpperCase())) await F.sb.from("study_profile_modules").delete().eq("user_id", F.me.id).eq("module_code", r.module_code);
  }

  function fileCount(code) { const n = (S.files || []).filter((f) => sameCode(f.module_code, code)).length; return n ? "Files (" + n + ")" : "Files"; }
  function renderPriorities() {
    const mode = prioMode();
    document.querySelectorAll("[data-prio]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.prio === mode)));
    $("modList").classList.toggle("manual", mode === "manual");
    $("prioNote").textContent = mode === "manual" ? "Drag a module, or use the arrows, to put them in your own order." : "Ordered by the marks you need, how soon the exam is and how ready you feel.";
    const mods = F.orderedModules();
    $("modList").innerHTML = mods.length ? mods.map((m, i) => {
      const conf = m.confidence || 3, lvl = F.levelOf(m);
      let dots = "";
      for (let k = 1; k <= 5; k++) dots += '<button type="button" class="dotb' + (k <= conf ? " on" : "") + '" data-conf="' + k + '" aria-label="Ready ' + k + ' of 5"></button>';
      return '<article class="mod" data-mid="' + esc(m.id) + '">' +
        '<div class="mod-head"><span class="mod-rank">' + (i + 1) + '</span><div class="txt"><b>' + esc(m.code) + (m.name ? " · " + esc(m.name) : "") + "</b><span>" + esc(whyOf(m)) + "</span></div>" +
        '<span class="pill ' + PILL[lvl] + '">' + lvl + "</span>" +
        (mode === "manual" ? '<span class="order-btns"><button type="button" class="ord" data-move="-1" aria-label="Move ' + esc(m.code) + ' up"' + (i === 0 ? " disabled" : "") + '>' + upSvg + '</button><button type="button" class="ord" data-move="1" aria-label="Move ' + esc(m.code) + ' down"' + (i === mods.length - 1 ? " disabled" : "") + '>' + downSvg + '</button></span>' +
          '<button type="button" class="handle" aria-label="Drag to reorder ' + esc(m.code) + '">' + grip + "</button>" : "") + "</div>" +
        '<div class="dots"><span class="lbl">How ready?</span>' + dots + "<em>" + READY[conf] + "</em></div>" +
        '<div class="mod-foot"><button type="button" class="link" data-marks="' + esc(m.id) + '">' + (m.class_mark == null ? "Add my marks" : "Marks: class " + m.class_mark + "%") + "</button>" +
        '<button type="button" class="link" data-files="' + esc(m.code) + '">' + fileCount(m.code) + "</button>" +
        '<button type="button" class="x-btn" data-rm aria-label="Remove ' + esc(m.code) + '">×</button></div></article>';
    }).join("") : '<div class="empty"><b>No modules yet</b><span>Add your modules below. Funi also adds them from your tests.</span></div>';
  }
  F.renderPriorities = renderPriorities;
  document.querySelectorAll("[data-prio]").forEach((b) => b.addEventListener("click", () => {
    const mode = b.dataset.prio;
    if (mode === "manual" && prioMode() === "auto") { F.orderedModules().forEach((m, i) => { m.priority = i + 1; }); savePriorities(); }
    F.store(key("prioMode"), mode); renderPriorities(); F.emit("data");
  }));

  const saveTimers = {};
  F.saveModule = (m, patch) => saveModule(m, patch);
  function saveModule(m, patch) {
    Object.assign(m, patch); F.store(key("mods"), S.modules);
    const k = m.id + Object.keys(patch).join();
    clearTimeout(saveTimers[k]);
    saveTimers[k] = setTimeout(async () => {
      const { error } = await F.sb.from("modules").update(patch).eq("id", m.id);
      if (error) F.toast(/column/i.test(error.message) ? "Run funi-v2-setup.sql in Supabase to save exam weights." : "Couldn't save: " + error.message, { long: true });
    }, 400);
  }
  $("modList").addEventListener("click", async (e) => {
    const card = e.target.closest(".mod"); if (!card) return;
    const m = S.modules.find((x) => x.id === card.dataset.mid);
    const mv = e.target.closest("[data-move]");
    if (mv) {
      const list = F.orderedModules(), i = list.findIndex((x) => x.id === m.id), j = i + +mv.dataset.move;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      list.forEach((x, k) => { x.priority = k + 1; });
      renderPriorities(); savePriorities(); F.emit("data");
      const again = $("modList").querySelector('.mod[data-mid="' + m.id + '"] [data-move="' + mv.dataset.move + '"]');
      if (again && !again.disabled) again.focus();
      return;
    }
    const conf = e.target.closest("[data-conf]");
    if (conf) { saveModule(m, { confidence: +conf.dataset.conf }); renderPriorities(); F.emit("data"); return; }
    const fl = e.target.closest("[data-files]");
    if (fl) { F.go("modfiles:" + fl.dataset.files); return; }
    const mk = e.target.closest("[data-marks]");
    if (mk) { F.marksModule = m.id; F.go("marks"); return; }
    if (e.target.closest("[data-rm]")) {
      if (!(await F.confirm("Remove " + m.code + "?", "Its marks are removed too. Your tests for it stay.", "Remove"))) return;
      const { error } = await removeModule(m);
      if (error) return F.toast("Couldn't remove: " + error.message);
    }
  });
  async function removeModule(m) {
    const { error } = await F.sb.from("modules").delete().eq("id", m.id);
    if (error) return { error };
    S.modules = S.modules.filter((x) => x.id !== m.id); F.store(key("mods"), S.modules);
    renderPriorities(); syncMatchModules(); F.emit("data");
    return { error: null };
  }
  F.removeModule = removeModule;
  // drag to reorder (I'll choose). Phone: hold the handle. Computer: drag the handle or the card itself.
  let drag = null;
  $("modList").addEventListener("pointerdown", (e) => {
    if (prioMode() !== "manual" || e.button > 0) return;
    const h = e.target.closest(".handle");
    const card = e.target.closest(".mod");
    if (!card) return;
    if (!h && (e.pointerType !== "mouse" || e.target.closest("button, a, input, select"))) return;
    e.preventDefault();
    drag = { card, id: e.pointerId, y: e.clientY, moved: false };
    window.addEventListener("pointermove", onDragMove);
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  });
  function onDragMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) { if (Math.abs(e.clientY - drag.y) < 4) return; drag.moved = true; drag.card.classList.add("dragging"); document.body.classList.add("is-dragging"); }
    e.preventDefault();
    const list = $("modList");
    let before = null;
    for (const o of list.querySelectorAll(".mod:not(.dragging)")) { const r = o.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) { before = o; break; } }
    if (before !== drag.card.nextElementSibling && before !== drag.card) list.insertBefore(drag.card, before);
    if (e.clientY < 90) window.scrollBy(0, -12); else if (e.clientY > window.innerHeight - 160) window.scrollBy(0, 12);
  }
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    window.removeEventListener("pointermove", onDragMove);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
    const moved = drag.moved;
    drag.card.classList.remove("dragging"); document.body.classList.remove("is-dragging");
    drag = null;
    if (!moved) return;
    [...$("modList").querySelectorAll(".mod")].forEach((c, i) => { const m = S.modules.find((x) => x.id === c.dataset.mid); if (m) m.priority = i + 1; });
    renderPriorities(); savePriorities(); F.emit("data");
  }
  async function savePriorities() {
    F.store(key("mods"), S.modules);
    await Promise.all(S.modules.map((m) => F.sb.from("modules").update({ priority: m.priority }).eq("id", m.id)));
  }
  async function addModule(code, name, quiet, semester) {
    const row = { code: code.trim().toUpperCase(), name: (name || "").trim() || null, priority: S.modules.length + 1, confidence: 3 };
    const yr = F.activeYear ? F.activeYear() : new Date().getFullYear();
    // a module from a year you finished: bring it back to this year (its old marks stay in history)
    const old = (S.oldModules || []).find((m) => sameCode(m.code, row.code));
    if (old) {
      const patch = { archived: false, year: yr, class_mark: null, final_mark: null, priority: row.priority };
      if (row.name) patch.name = row.name; if (semester) patch.semester = semester;
      const { error } = await F.sb.from("modules").update(patch).eq("id", old.id);
      if (error) { if (!quiet) F.showError("modError", "Couldn't add: " + error.message); return false; }
      Object.assign(old, patch); S.oldModules = S.oldModules.filter((m) => m !== old); S.modules.push(old); F.store(key("mods"), S.modules); syncMatchModules(); return true;
    }
    let { data, error } = await F.sb.from("modules").insert(F.hasYears !== false ? Object.assign({ year: yr, semester: semester || null }, row) : row).select().single();
    if (error && /year|semester|schema cache|column/i.test(error.message)) { F.hasYears = false; ({ data, error } = await F.sb.from("modules").insert(row).select().single()); }
    if (error) { if (!quiet) F.showError("modError", "Couldn't add: " + error.message); return false; }
    S.modules.push(data); F.store(key("mods"), S.modules); syncMatchModules(); return true;
  }
  F.addModuleRow = addModule;
  // from "Add from a photo or text" (ttread.js)
  F.addFromTimetable = async (mods, items) => {
    let nm = 0, ni = 0;
    for (const m of mods) if (!S.modules.some((x) => sameCode(x.code, m.code)) && await addModule(m.code, m.name || "", true, m.semester)) nm++;
    if (items.length) {
      const rows = items.map((x) => ({ module: x.module, kind: x.kind, due_date: x.due_date, start_time: x.start_time, end_time: x.end_time, venue: x.venue }));
      let { data, error } = await F.sb.from("assessments").insert(rows).select();
      if (error && /end_time|schema cache/i.test(error.message)) ({ data, error } = await F.sb.from("assessments").insert(rows.map((r) => { const c = Object.assign({}, r); delete c.end_time; return c; })).select());
      if (error) return { error: error.message };
      const today = F.todayISO();
      (data || []).forEach((x) => { if (x.due_date >= today) S.items.push(x); else S.pastItems.push(x); }); ni = (data || []).length;
      F.store(key("items"), S.items);
      await addMissingModules();
    }
    renderPriorities(); F.emit("data");
    return { mods: nm, items: ni };
  };
  $("modForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = $("modCode").value.trim();
    if (!code) return F.showError("modError", "Add the module code.");
    if (S.modules.some((m) => sameCode(m.code, code))) return F.showError("modError", "That module is already in your list.");
    F.showError("modError", "");
    if (await addModule(code, $("modName").value)) { $("modForm").reset(); renderPriorities(); F.emit("data"); F.toast(code.toUpperCase() + " added. Tap “Add my marks” to see what you need."); }
  });
  // a test for a module that isn't in your list adds the module, but only tests from this school year
  // (so last year's modules never sneak back into the new year)
  async function addMissingModules() {
    if (F.me && !S.profile) return; // wait until we know which year you're in (boot runs this again)
    const missing = [...new Set(thisYear(S.items).filter((x) => x.due_date >= yStart()).map((x) => x.module.trim().toUpperCase()))].filter((c) => c && !S.modules.some((m) => sameCode(m.code, c)));
    for (const c of missing) await addModule(c, "", true);
  }
  F.addMissingModules = addMissingModules;

  /* =====================================================================
     WHAT DO I NEED? (standalone)
     ===================================================================== */
  function fillMarks() {
    const mods = F.orderedModules();
    $("mModule").innerHTML = mods.map((m) => '<option value="' + esc(m.id) + '">' + esc(m.code + (m.name ? " · " + m.name : "")) + "</option>").join("") +
      '<option value="">Just checking (don\'t save)</option>';
    const id = F.marksModule && mods.some((m) => m.id === F.marksModule) ? F.marksModule : mods.length ? mods[0].id : "";
    $("mModule").value = id; loadMarksFrom(id);
  }
  function loadMarksFrom(id) {
    const m = S.modules.find((x) => x.id === id);
    setMark("mClass", m && m.class_mark != null ? +m.class_mark : 50);
    setMark("mWeight", m && m.exam_weight != null ? +m.exam_weight : 60);
    setMark("mSub", m && m.subminimum != null ? +m.subminimum : 40);
    $("mSave").textContent = m ? "Save and update my priorities" : "Add a module to save marks";
    $("mSave").disabled = !m;
    calcMarks();
  }
  const r1 = (n) => String(Math.round(n * 10) / 10);
  // each mark has a slider (moves in 1s) and a box you can type an exact number into (e.g. 22 or 66.5)
  const MARK_LIMITS = { mClass: [0, 100], mWeight: [1, 100], mSub: [0, 100] };
  function setMark(id, v) { $(id + "N").value = r1(v); $(id).value = Math.round(v); }
  function markVal(id) {
    const [lo, hi] = MARK_LIMITS[id], raw = parseFloat($(id + "N").value);
    return isNaN(raw) ? +$(id).value : Math.min(hi, Math.max(lo, raw));
  }
  // marks you need from the exam: first out of the exam's share (e.g. "10.4 out of 40"), then as a % of the exam paper
  function examNeed(m, target) {
    const w = Math.max(5, m.exam_weight), have = m.class_mark * (100 - w) / 100;
    let pts = Math.max(0, target - have), pct = (pts / w) * 100;
    const subPct = m.subminimum, bySub = pct < subPct, subPts = (subPct / 100) * w;
    return { w, have, pts, pct: Math.ceil(pct - 1e-9), bySub, subPts, subPct, reach: pct <= 100,
      minPts: Math.max(pts, subPts), minPct: Math.ceil(Math.max(pct, subPct) - 1e-9) };
  }
  function calcMarks() {
    const m = { class_mark: markVal("mClass"), exam_weight: markVal("mWeight"), subminimum: markVal("mSub") };
    $("mClassW").textContent = "So class work counts " + r1(100 - m.exam_weight) + "%.";
    const p = examNeed(m, 50);
    $("mHave").innerHTML = "<span>Your class mark already gives you</span><b>" + r1(p.have) + " out of " + (100 - p.w) + "</b><span>The exam is worth the other " + p.w + ".</span>";
    if (!p.reach) {
      $("mPass").textContent = "Out of reach"; $("mPct").textContent = "";
      $("mNote").textContent = "Even " + p.w + " out of " + p.w + " won't get you to 50. Ask your lecturer about a supp.";
    } else {
      $("mPass").textContent = p.pts <= 0 ? "Already there!" : r1(p.pts) + " out of " + p.w;
      $("mPct").textContent = p.pts <= 0 ? "Your class mark alone gives you 50 or more." : "That's " + p.pct + "% in the exam paper.";
      $("mNote").textContent = p.bySub ? "But the exam subminimum is " + p.subPct + "%, so you must still get at least " + r1(p.subPts) + " out of " + p.w + " to pass." : p.pct <= m.class_mark ? "Below your class mark. You've got this!" : "That's " + (p.pct - m.class_mark) + " points above your class mark.";
    }
    [[60, "m60"], [75, "m75"]].forEach(([t, id]) => {
      const q = examNeed(m, t);
      $(id).textContent = q.reach ? r1(q.minPts) + " / " + q.w : "Out of reach";
      $(id + "p").textContent = q.reach ? q.minPct + "% in the exam" + (q.bySub ? " (subminimum)" : "") : "";
    });
  }
  ["mClass", "mWeight", "mSub"].forEach((id) => {
    $(id).addEventListener("input", () => { $(id + "N").value = $(id).value; calcMarks(); });
    $(id + "N").addEventListener("input", () => { const v = parseFloat($(id + "N").value); if (!isNaN(v)) $(id).value = Math.round(Math.min(MARK_LIMITS[id][1], Math.max(MARK_LIMITS[id][0], v))); calcMarks(); });
    $(id + "N").addEventListener("change", () => setMark(id, markVal(id)));
  });
  $("mModule").addEventListener("change", () => { F.marksModule = $("mModule").value; loadMarksFrom($("mModule").value); });
  $("mSave").onclick = () => {
    const m = S.modules.find((x) => x.id === $("mModule").value); if (!m) return;
    saveModule(m, { class_mark: markVal("mClass"), exam_weight: markVal("mWeight"), subminimum: markVal("mSub") });
    F.toast("Saved. " + m.code + " is updated in your priorities."); F.emit("data"); F.go("priorities");
  };

  /* =====================================================================
     STUDY TIMETABLE
     ===================================================================== */
  const toMin = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); };
  const toHM = (n) => { const h = Math.floor(n / 60), m = n % 60; return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m; };
  const planSettings = () => F.read(key("plan"), { hours: 3, rest: 0, from: "08:00", to: "22:00", classes: [] });
  function freeSlots(date, st, isToday) {
    let start = toMin(st.from); const end = toMin(st.to);
    if (isToday) { const now = new Date(); start = Math.max(start, Math.ceil((now.getHours() * 60 + now.getMinutes() + 15) / 30) * 30); }
    const busy = st.classes.filter((c) => +c.day === date.getDay()).map((c) => [toMin(c.start), toMin(c.end)]).sort((a, b) => a[0] - b[0]);
    const slots = []; let cur = start;
    for (const [b0, b1] of busy) { if (b0 > cur) slots.push([cur, Math.min(b0, end)]); cur = Math.max(cur, b1 + 15); }
    if (cur < end) slots.push([cur, end]);
    return slots.filter(([a, b]) => b - a >= 45);
  }
  function subjectsFor(dateISO) {
    const ordered = F.orderedModules(), n = Math.max(ordered.length, 1), map = new Map();
    ordered.forEach((m, i) => map.set(m.code.toUpperCase(), { code: m.code, rank: i, mod: m }));
    F.upcoming().forEach((x) => { const k = x.module.trim().toUpperCase(); if (!map.has(k)) map.set(k, { code: x.module.trim(), rank: n, mod: null }); });
    const out = [];
    map.forEach((s, k) => {
      const exam = F.upcoming().find((x) => x.module.trim().toUpperCase() === k && x.due_date > dateISO);
      if (F.upcoming().some((x) => x.module.trim().toUpperCase() === k && x.due_date === dateISO)) return;
      const daysTo = exam ? Math.round((new Date(exam.due_date + "T00:00:00") - new Date(dateISO + "T00:00:00")) / 86400000) : 60;
      const conf = s.mod ? s.mod.confidence || 3 : 3, pass = s.mod ? needFor(s.mod, 50) : null;
      const needTerm = pass == null ? 1 : pass > 100 ? 3 : Math.max(0, (pass - 30) / 60 * 3);
      out.push({ code: s.code, conf, pass, daysTo, exam, score: 8 / Math.max(daysTo, 1) + 3 * (n - Math.min(s.rank, n) + 1) / (n + 1) + needTerm + (5 - conf) / 2 });
    });
    return out;
  }
  function taskFor(s) {
    if (s.exam && s.daysTo <= 3) return "Timed past paper, then mark it with the memo";
    if (s.exam && s.daysTo <= 7) return "Past paper questions on your weakest topics";
    if (s.pass != null && s.pass > 70) return "Big marks needed: redo tutorials and past exam questions";
    if (s.conf <= 2) return "Rework your notes and redo tutorial problems";
    return "Practice questions and a quick summary sheet";
  }
  function buildDay(date, st, isToday) {
    const dateISO = F.isoOf(date);
    if (+st.rest === date.getDay()) return { rest: true, blocks: [] };
    const subs = subjectsFor(dateISO);
    if (!subs.length) return { empty: true, blocks: [] };
    let left = st.hours * 60; const blocks = [];
    for (const [a, b] of freeSlots(date, st, isToday)) {
      let t = a;
      while (left >= 30 && b - t >= 45) {
        const len = Math.min(90, left, b - t);
        subs.sort((x, y) => y.score - x.score);
        const s = subs[0];
        blocks.push({ start: t, end: t + len, code: s.code, task: taskFor(s), daysTo: s.daysTo, exam: s.exam, conf: s.conf, pass: s.pass, key: dateISO + "|" + t + "|" + s.code });
        s.score *= 0.55; left -= len; t += len + 15;
      }
      if (left < 30) break;
    }
    return { blocks };
  }
  /* ---------- the smart plan (the model and optimiser live in js/smartplan.js) ---------- */
  const CONF_R = [0.5, 0.2, 0.35, 0.5, 0.65, 0.8]; // how ready you feel -> how much you remember now
  // the mark you need in this test to keep your average where you want it
  function testNeed(x) {
    if (!x || !(+x.worth_pct > 0) || x.want_pct == null || x.so_far == null) return null;
    const d = +x.done_pct || 0, w = +x.worth_pct;
    return (+x.want_pct * (d + w) - +x.so_far * d) / w;
  }
  F.testNeed = testNeed;
  function freeHours(date, st, isToday) {
    const row = new Array(24).fill(false);
    if (+st.rest === date.getDay()) return row;
    if (F.isMyBirthdayOn && F.isMyBirthdayOn(date)) return row; // your birthday: a rest day
    if (F.onBreakOn && F.onBreakOn(date)) return row; // school break: no study blocks
    freeSlots(date, st, isToday).forEach(([a, b]) => { for (let h = Math.ceil(a / 60); (h + 1) * 60 <= b; h++) row[h] = true; });
    // a test's own hours aren't for studying
    F.upcoming().filter((x) => x.due_date === F.isoOf(date)).forEach((x) => {
      const s0 = x.start_time ? toMin(x.start_time) : 540, e0 = x.end_time ? toMin(x.end_time) : s0 + 120;
      for (let h = Math.floor(s0 / 60); h * 60 < e0 && h < 24; h++) row[h] = false; });
    return row;
  }
  function smartInput(st) {
    const base = new Date(); base.setHours(0, 0, 0, 0);
    const free = [], freeAllDay = [], cap = [];
    for (let d = 0; d < 7; d++) { const date = new Date(base); date.setDate(base.getDate() + d);
      free.push(freeHours(date, st, d === 0)); freeAllDay.push(freeHours(date, st, false)); cap.push(+st.hours || 3); }
    const map = new Map();
    F.orderedModules().forEach((m) => map.set(m.code.trim().toUpperCase(), { code: m.code, mod: m }));
    F.upcoming().forEach((x) => { const k = x.module.trim().toUpperCase(); if (!map.has(k)) map.set(k, { code: x.module.trim(), mod: null }); });
    const mods = [];
    map.forEach((sx, k) => {
      const test = F.upcoming().find((x) => x.module.trim().toUpperCase() === k);
      let testH = 21 * 24;
      if (test) testH = Math.round((new Date(test.due_date + "T00:00:00") - base) / 3600e3) + (test.start_time ? toMin(test.start_time) / 60 : 9);
      const tn = testNeed(test), en = sx.mod ? needFor(sx.mod, +sx.mod.target || 50) : null, need = tn != null ? tn : en != null ? en : 60;
      const conf = sx.mod ? sx.mod.confidence || 3 : 3, R0 = CONF_R[conf] || 0.5;
      // tests after this week still get hours, but the closest tests come first
      const far = testH > 8 * 24 ? Math.max(0.35, (8 * 24) / testH) : 1;
      mods.push({ code: sx.code, test, need, needFrom: tn != null ? "test" : en != null ? "exam" : null, conf, R0, S0: 1.2 + 1.5 * R0, testH,
        w: (0.4 + 0.8 * Math.max(0, Math.min(1.1, need / 100))) * (test ? far : 0.5) });
    });
    return { free, freeAllDay, cap, mods, base };
  }
  // planned once, then kept for the day (it only changes when your tests, modules or settings change)
  function smartWeek(st) {
    if (!F.planWeekSmart) return null;
    const I = smartInput(st), core = (fr) => ({ free: fr, cap: I.cap, mods: I.mods.map((m) => ({ R0: m.R0, S0: m.S0, w: m.w, testH: m.testH })) });
    const P = core(I.free), k = F.todayISO() + "|" + JSON.stringify(core(I.freeAllDay));
    let c = F.read(key("smartplan"), null);
    if (!c || c.k !== k || !Array.isArray(c.A)) { const r = F.planWeekSmart(P, F.todayISO()); c = { k, A: r.A }; F.store(key("smartplan"), c); }
    return { I, P, A: c.A, ev: F.smartPlanCore.evaluate(P, c.A) };
  }
  F.smartWeek = () => smartWeek(planSettings());
  function smartDay(W, d, date) {
    const dateISO = F.isoOf(date), row = W.A[d], blocks = [];
    for (let h = 0; h < 24; h++) {
      const m = row[h]; if (m < 0 || !W.I.mods[m]) continue;
      let e = h; while (e + 1 < 24 && row[e + 1] === m) e++;
      const mm = W.I.mods[m], daysTo = mm.test ? Math.round((new Date(mm.test.due_date + "T00:00:00") - new Date(dateISO + "T00:00:00")) / 864e5) : 60;
      blocks.push({ start: h * 60, end: (e + 1) * 60, code: mm.code, task: taskFor({ exam: mm.test, daysTo, conf: mm.conf, pass: mm.need }), daysTo, exam: mm.test, key: dateISO + "|" + h * 60 + "|" + mm.code });
      h = e;
    }
    return blocks;
  }
  function drawReady(W) {
    const box = $("planReady"); if (!box) return;
    const list = W ? W.I.mods.map((m, i) => ({ m, pct: Math.round(W.ev.atTest[i] * 100) })).filter((x) => x.m.test).sort((a, b) => a.m.testH - b.m.testH) : [];
    box.hidden = !list.length;
    if (list.length && !list.some((x) => x.m.code === planMod)) planMod = list[0].m.code;
    box.innerHTML = list.map(({ m, pct }) => { const d = m.test ? F.daysLeft(m.test.due_date) : 0;
      const soon = m.testH <= 8 * 24; // further away: planned closer to the time, so no forecast yet
      return '<button type="button" class="mc ' + colorOf(m.code) + (m.code === planMod ? " on" : "") + '" data-mod-pick="' + esc(m.code) + '" data-edit-test="' + esc(m.test.id) + '" aria-pressed="' + (m.code === planMod) + '" aria-label="' + esc(m.code) + (soon ? ": " + pct + "% ready on test day" : "") + '. Tap to add your marks for this test."><b>' + esc(m.code) + "</b><span>" + esc(m.test.kind) + " " + (d === 0 ? "today" : d === 1 ? "tomorrow" : "in " + d + " days") + '</span><span class="pct">' + (soon ? pct + "%" : "Later") + '</span><span class="hint2">' + (m.code === planMod ? "Tap again: add marks" : m.needFrom === "test" ? "Need " + Math.max(0, Math.round(m.need)) + "%" : "Add marks") + "</span></button>"; }).join("");
  }
  const COLORS = ["c-peach", "c-lav", "c-mint", "c-butter", "c-pink", "c-sky"];
  F.colorOf = (code) => colorOf(code);
  function colorOf(code) { const i = F.orderedModules().findIndex((m) => sameCode(m.code, code)); return COLORS[(i < 0 ? 5 : i) % COLORS.length]; }
  let planSel = 0, planMod = null, planW = null;
  /* the whole week as one grid, like the demo */
  function drawWeekGrid(W, st) {
    const base = W.I.base, done = F.read(key("done"), {}), nowH = new Date().getHours();
    const h0 = Math.floor(toMin(st.from) / 60), h1 = Math.ceil(toMin(st.to) / 60);
    const blocksByDay = [];
    for (let d = 0; d < 7; d++) { const date = new Date(base); date.setDate(base.getDate() + d); blocksByDay.push(+st.rest === date.getDay() ? [] : smartDay(W, d, date)); }
    let html = '<span></span>';
    for (let d = 0; d < 7; d++) { const date = new Date(base); date.setDate(base.getDate() + d);
      const testDay = F.upcoming().some((x) => x.due_date === F.isoOf(date));
      html += '<span class="pg-h' + (testDay ? " test" : "") + (+st.rest === date.getDay() ? " rest" : "") + '">' + (d === 0 ? "Today" : DAY[date.getDay()]) + "<br>" + date.getDate() + "</span>"; }
    for (let h = h0; h < h1; h++) {
      html += '<span class="pg-t">' + String(h).padStart(2, "0") + "</span>";
      for (let d = 0; d < 7; d++) {
        const date = new Date(base); date.setDate(base.getDate() + d); const iso = F.isoOf(date), past = d === 0 && h < nowH;
        const test = F.upcoming().find((x) => x.due_date === iso && h * 60 < (x.end_time ? toMin(x.end_time) : (x.start_time ? toMin(x.start_time) : 540) + 120) && (h + 1) * 60 > (x.start_time ? toMin(x.start_time) : 540));
        if (test) { const first = Math.floor((test.start_time ? toMin(test.start_time) : 540) / 60) === h; html += '<span class="pg-c test" title="' + esc(test.module + " " + test.kind) + '">' + (first ? esc(test.module.slice(0, 4)) : "") + "</span>"; continue; }
        const cls = st.classes.some((c) => +c.day === date.getDay() && toMin(c.start) < (h + 1) * 60 && toMin(c.end) > h * 60);
        if (cls) { html += '<span class="pg-c cls" title="Class"></span>'; continue; }
        const b = blocksByDay[d].find((x) => x.start <= h * 60 && x.end > h * 60);
        if (b) { const isDone = !!done[b.key];
          html += '<button type="button" class="pg-c blk ' + colorOf(b.code) + (planMod && b.code !== planMod ? " dim" : "") + (isDone ? " done" : "") + (past ? " past" : "") + '" data-blk="' + d + "|" + b.start + '" title="' + esc(b.code) + '">' + (b.start === h * 60 ? (isDone ? "✓ " : "") + esc(b.code.slice(0, 4)) : "") + "</button>"; continue; }
        html += '<span class="pg-c' + (past ? " past" : "") + '"></span>';
      } }
    $("planGrid").innerHTML = html;
    $("planGrid").style.gridTemplateColumns = "26px repeat(7, minmax(0, 1fr))";
    planW = { W, blocksByDay };
  }
  function drawForecast(W) {
    const i = W.I.mods.findIndex((m) => m.code === planMod); $("planFc").hidden = i < 0; if (i < 0) return;
    const core = F.smartPlanCore, c = $("planChart"), x = c.getContext("2d"), w = c.width, h = c.height, pad = { l: 70, r: 14, t: 16, b: 34 };
    const css = (v) => getComputedStyle(document.body).getPropertyValue(v).trim() || "#7556DC";
    const sim = core.simulate(W.P, W.A, true).curve[i], none = core.simulate(W.P, core.blank(), true).curve[i];
    const X = (g) => pad.l + (w - pad.l - pad.r) * g / core.HRS, Y = (v) => pad.t + (h - pad.t - pad.b) * (1 - v);
    x.clearRect(0, 0, w, h); x.font = "700 20px Nunito, sans-serif"; x.lineWidth = 1.5; x.strokeStyle = css("--line"); x.fillStyle = css("--muted");
    [0, 0.5, 1].forEach((v) => { x.beginPath(); x.moveTo(pad.l, Y(v)); x.lineTo(w - pad.r, Y(v)); x.stroke(); x.textAlign = "right"; x.fillText(Math.round(v * 100) + "%", pad.l - 8, Y(v) + 7); });
    x.textAlign = "center"; for (let d = 0; d < 7; d++) { const dt = new Date(W.I.base); dt.setDate(dt.getDate() + d); x.fillText(d === 0 ? "Today" : DAY[dt.getDay()], X(d * 24 + 12), h - 8); }
    x.setLineDash([8, 7]); x.strokeStyle = css("--muted"); x.lineWidth = 2.5; x.beginPath(); none.forEach((v, g) => g ? x.lineTo(X(g), Y(v)) : x.moveTo(X(g), Y(v))); x.stroke(); x.setLineDash([]);
    x.strokeStyle = css("--accent"); x.lineWidth = 4; x.beginPath(); sim.forEach((v, g) => g ? x.lineTo(X(g), Y(v)) : x.moveTo(X(g), Y(v))); x.stroke();
    const tH = W.I.mods[i].testH;
    if (tH > 0 && tH < core.HRS) { const v = sim[Math.floor(tH)];
      x.strokeStyle = css("--alert"); x.lineWidth = 2; x.beginPath(); x.moveTo(X(tH), pad.t); x.lineTo(X(tH), h - pad.b); x.stroke();
      x.fillStyle = css("--alert"); x.beginPath(); x.arc(X(tH), Y(v), 8, 0, Math.PI * 2); x.fill();
      x.textAlign = X(tH) > w - 140 ? "right" : "left"; x.fillStyle = css("--ink"); x.font = "800 22px Nunito, sans-serif"; x.fillText("Test: " + Math.round(v * 100) + "%", X(tH) + (x.textAlign === "left" ? 12 : -12), Math.max(pad.t + 20, Y(v) - 12)); }
    else { x.textAlign = "right"; x.fillStyle = css("--ink"); x.font = "800 20px Nunito, sans-serif"; x.fillText("Test after this week →", w - pad.r, pad.t + 20); }
    $("planFcTitle").textContent = "Memory forecast · " + W.I.mods[i].code;
  }
  // tap a block: start studying it, or mark it done
  let blkPick = null;
  $("planGrid").addEventListener("click", (e) => {
    const c = e.target.closest("[data-blk]"); if (!c || !planW) return;
    const [d, st0] = c.dataset.blk.split("|").map(Number), b = planW.blocksByDay[d].find((x) => x.start === st0); if (!b) return;
    blkPick = { d, b }; const date = new Date(planW.W.I.base); date.setDate(date.getDate() + d);
    const done = F.read(key("done"), {}), len = b.end - b.start;
    $("blkTitle").textContent = b.code + " · " + (len >= 60 ? Math.floor(len / 60) + "h" + (len % 60 ? " " + (len % 60) + "m" : "") : len + "m");
    $("blkSub").textContent = (d === 0 ? "Today" : DAY[date.getDay()] + " " + date.getDate()) + ", " + toHM(b.start) + "–" + toHM(b.end) + " · " + b.task + (b.exam ? " · " + b.exam.kind.toLowerCase() + (b.daysTo === 0 ? " later today" : b.daysTo === 1 ? " tomorrow" : " in " + b.daysTo + " days") : "");
    $("blkDone").textContent = done[b.key] ? "Undo done" : "Mark done";
    $("blkStart").hidden = d !== 0 || !!done[b.key];
    $("blkSheet").showModal();
  });
  $("blkDone").onclick = () => { if (!blkPick) return; const done = F.read(key("done"), {}), k = blkPick.b.key; if (done[k]) delete done[k]; else done[k] = 1; F.store(key("done"), done); $("blkSheet").close(); renderPlan(); };
  $("blkStart").onclick = () => { if (!blkPick) return; const b = blkPick.b; $("blkSheet").close(); F.go("study"); $("sesModule").value = b.code; $("sesMinutes").value = Math.min(b.end - b.start, 50); };
  function renderPlan() {
    const st = planSettings(), base = new Date(); base.setHours(0, 0, 0, 0);
    if (F.onBreakOn && F.onBreakOn(base)) {
      const until = (S.profile || {}).break_until;
      $("planSum").hidden = true; $("planFc").hidden = true; $("planDays").hidden = true; $("planBody").hidden = false;
      $("planInfo").textContent = "Paused for the break 🏖️";
      $("planBody").innerHTML = '<div class="empty"><b>Your timetable is resting too 🏖️</b><span>It starts again when school does' + (until ? " (" + esc(F.niceDate(until)) + ")" : "") + '. Want to study anyway? Start a session on the Study tab, or end your break in Profile.</span><button type="button" class="btn ghost small" data-brk-open>Break settings</button></div>';
      return;
    }
    let W = null; try { W = smartWeek(st); } catch (e) { W = null; }
    drawReady(W);
    const smart = !!(W && W.I.mods.length);
    $("planSum").hidden = !smart; $("planDays").hidden = smart; $("planBody").hidden = smart; if (!smart) $("planFc").hidden = true;
    if (smart) {
      const ev = W.ev;
      $("psBig").textContent = ev.readySoon != null ? Math.round(ev.readySoon) + "%" : Math.round(ev.ready) + "%";
      $("psWhat").textContent = ev.readySoon != null ? "ready for this week's tests" : "ready overall (no tests this week)";
      $("psRules").className = "ps-rules " + (ev.broken ? "no" : "ok");
      $("psRules").textContent = ev.broken ? "✗ " + [ev.pen.after ? ev.pen.after + " h after a test" : "", ev.pen.over ? ev.pen.over + " h over your limit" : "", ev.pen.nobreak ? ev.pen.nobreak + " h without a break" : ""].filter(Boolean).join(" · ") : "✓ Keeps all your rules: classes, " + st.hours + "h a day, breaks";
      drawWeekGrid(W, st); drawForecast(W);
    }
    $("planInfo").textContent = (W ? "Smart plan" + (W.ev.readySoon != null ? " · " + Math.round(W.ev.readySoon) + "% ready for this week's tests" : "") : "Made from your priorities") + " · " + st.hours + "h a day" + (st.classes.length ? " · " + st.classes.length + " classes blocked out" : "");
    let strip = "";
    for (let i = 0; i < 7; i++) {
      const d = new Date(base); d.setDate(base.getDate() + i);
      strip += '<button type="button" class="day' + (i === planSel ? " sel" : "") + (+st.rest === d.getDay() ? " rest" : "") + '" data-pi="' + i + '"><small>' + (i === 0 ? "Today" : DAY[d.getDay()]) + "</small><b>" + d.getDate() + "</b></button>";
    }
    $("planDays").innerHTML = strip;
    const day = new Date(base); day.setDate(base.getDate() + planSel);
    const plan = !W ? buildDay(day, st, planSel === 0) : +st.rest === day.getDay() ? { rest: true, blocks: [] } : !W.I.mods.length ? { empty: true, blocks: [] } : { blocks: smartDay(W, planSel, day) },
      done = F.read(key("done"), {});
    if (plan.rest) { $("planBody").innerHTML = '<div class="empty"><b>Rest day</b><span>No study blocks. Rest is part of the plan.</span></div>'; return; }
    if (plan.empty) { $("planBody").innerHTML = '<div class="empty"><b>Nothing to plan yet</b><span>Add your tests and modules, then come back.</span><button class="btn primary small" data-go="priorities">Add modules</button></div>'; return; }
    if (!plan.blocks.length) { $("planBody").innerHTML = '<div class="empty"><b>No free time left today</b><span>Check tomorrow, or change your study hours in settings.</span></div>'; return; }
    const rows = st.classes.filter((c) => +c.day === day.getDay()).map((c) => ({ start: toMin(c.start),
      html: '<div class="tl-row"><span class="tl-time">' + c.start + '</span><div class="cls"><b>Class · ' + esc(c.label || "Class") + "</b><span>Until " + c.end + "</span></div></div>" }));
    plan.blocks.forEach((b) => {
      const isDone = !!done[b.key], len = b.end - b.start;
      const sub = b.exam ? b.task + " · " + b.exam.kind.toLowerCase() + " in " + b.daysTo + " days" : b.task;
      rows.push({ start: b.start, html: '<div class="tl-row"><span class="tl-time">' + toHM(b.start) + '</span><div class="blk ' + colorOf(b.code) + (isDone ? " done" : "") + '">' +
        "<b>" + esc(b.code) + " · " + (len >= 60 ? Math.floor(len / 60) + "h" + (len % 60 ? " " + (len % 60) + "m" : "") : len + "m") + "</b><span>" + esc(sub) + '</span><div class="blk-btns">' +
        (planSel === 0 && !isDone ? '<button type="button" class="btn primary small" data-start-block="' + esc(b.code) + '" data-min="' + Math.min(len, 50) + '">Start</button>' : "") +
        '<button type="button" class="btn ghost small" data-done="' + esc(b.key) + '">' + (isDone ? "Undo" : "Mark done") + "</button></div></div></div>" });
    });
    $("planBody").innerHTML = '<div class="timeline">' + rows.sort((x, y) => x.start - y.start).map((x) => x.html).join("") + "</div>";
  }
  F.renderPlan = renderPlan;
  $("planDays").addEventListener("click", (e) => { const b = e.target.closest("[data-pi]"); if (!b) return; planSel = +b.dataset.pi; renderPlan(); });
  $("planReady").addEventListener("click", (e) => { const b = e.target.closest("[data-mod-pick]"); if (!b) return;
    if (b.dataset.modPick === planMod) { if (F.editExam) F.editExam(b.dataset.editTest); return; }
    planMod = b.dataset.modPick; renderPlan(); });
  $("planBody").addEventListener("click", (e) => {
    const s = e.target.closest("[data-start-block]");
    if (s) { F.go("study"); $("sesModule").value = s.dataset.startBlock; $("sesMinutes").value = s.dataset.min; return; }
    const d = e.target.closest("[data-done]");
    if (d) { const done = F.read(key("done"), {}); if (done[d.dataset.done]) delete done[d.dataset.done]; else done[d.dataset.done] = 1; F.store(key("done"), done); renderPlan(); }
  });
  let draftClasses = [];
  function drawClasses() {
    $("classList").innerHTML = draftClasses.length ? '<div class="list">' + draftClasses.map((c, i) =>
      '<div class="item"><div class="txt"><b>' + DAY[c.day] + " " + c.start + "–" + c.end + "</b><span>" + esc(c.label || "Class") + '</span></div><button type="button" class="x-btn" data-ci="' + i + '" aria-label="Remove class">×</button></div>').join("") + "</div>"
      : '<p class="hint">No classes added yet.</p>';
  }
  $("planSettingsBtn").onclick = () => {
    const st = planSettings();
    $("psHours").value = String(st.hours); $("psRest").value = String(st.rest); $("psFrom").value = st.from; $("psTo").value = st.to;
    draftClasses = st.classes.slice(); drawClasses(); $("planSheet").showModal();
  };
  $("cAdd").onclick = () => {
    const c = { day: +$("cDay").value, start: $("cStart").value, end: $("cEnd").value, label: $("cLabel").value.trim() };
    if (!c.start || !c.end || toMin(c.end) <= toMin(c.start)) return F.toast("The class must end after it starts.");
    draftClasses.push(c); draftClasses.sort((a, b) => (a.day - b.day) || (toMin(a.start) - toMin(b.start)));
    $("cLabel").value = ""; drawClasses();
  };
  $("classList").addEventListener("click", (e) => { const b = e.target.closest("[data-ci]"); if (!b) return; draftClasses.splice(+b.dataset.ci, 1); drawClasses(); });
  $("psSave").onclick = () => {
    if (toMin($("psTo").value) <= toMin($("psFrom").value)) return F.toast("'Stop studying at' must be after 'Study from'.");
    F.store(key("plan"), { hours: +$("psHours").value, rest: +$("psRest").value, from: $("psFrom").value, to: $("psTo").value, classes: draftClasses });
    $("planSheet").close(); renderPlan(); F.toast("Timetable rebuilt.");
  };

  /* =====================================================================
     STUDY SESSION (Study tab) — focus time is tracked for the dashboard
     ===================================================================== */
  let sesFeeling = "Happy", tickTimer = null, lastSync = 0, noV17 = false, localAt = 0; // localAt: when you last paused/resumed here
  async function sesUpdate(id, patch) {
    const p = Object.assign({}, patch);
    if (noV17) { delete p.paused_left; delete p.synced_at; }
    let { error } = await F.sb.from("study_sessions").update(p).eq("id", id);
    if (error && /paused_left|synced_at|schema cache/i.test(error.message)) { noV17 = true; delete p.paused_left; delete p.synced_at; ({ error } = await F.sb.from("study_sessions").update(p).eq("id", id)); }
    return { error };
  }
  const timerKey = () => key("timer");
  F.timerState = () => F.read(timerKey(), null);
  F.fillModuleSelects = () => {
    const codes = [...new Set(F.orderedModules().map((m) => m.code).concat(F.upcoming().map((x) => x.module.trim().toUpperCase())))];
    const keep = $("sesModule").value;
    $("sesModule").innerHTML = codes.map((c) => { const m = S.modules.find((x) => sameCode(x.code, c)); return '<option value="' + esc(c) + '">' + esc(c + (m && m.name ? " · " + m.name : "")) + "</option>"; }).join("") + '<option value="General study">General study</option>';
    if (keep) $("sesModule").value = keep;
    const keepT = $("taskModule").value;
    $("taskModule").innerHTML = '<option value="">None</option>' + codes.map((c) => '<option value="' + esc(c) + '">' + esc(c) + "</option>").join("");
    $("taskModule").value = keepT || "";
  };
  function drawSesFeelings() {
    $("sesFeelings").innerHTML = window.FuniArt.FEELINGS.map((f) => '<button type="button" class="feel" data-sf="' + esc(f) + '" aria-pressed="' + (f === sesFeeling) + '"><span class="face">' + F.face(f) + "</span>" + esc(f) + "</button>").join("");
  }
  $("sesFeelings").addEventListener("click", (e) => { const b = e.target.closest("[data-sf]"); if (!b) return; sesFeeling = b.dataset.sf; drawSesFeelings(); });

  // start one focus round (a new row, so partners see you studying)
  async function startRound(o) {
    let sessionId = null;
    if (F.sb) {
      await F.sb.from("study_sessions").update({ is_active: false, ended_at: new Date().toISOString(), phase_ends_at: null }).eq("user_id", F.me.id).eq("is_active", true).then(() => {}, () => {});
      const row = { user_id: F.me.id, module_code: o.module, feeling: o.feeling, activity: o.activity, share_with_partners: o.share, planned_minutes: o.focusMin };
      const endIso = new Date(o.endAt || Date.now() + o.focusMin * 60000).toISOString();
      const extra = { break_minutes: o.breakMin, phase: "focus", phase_ends_at: endIso };
      if (!noV17) { extra.synced_at = new Date().toISOString(); extra.focus_seconds = 0; }
      if (o.roomId) extra.room_id = o.roomId;
      let { data, error } = await F.sb.from("study_sessions").insert(Object.assign({}, extra, row)).select().single();
      // before funi-v17-setup.sql: drop only the new fields, keep the end time so your other devices can follow
      if (error && /synced_at|paused_left/i.test(error.message)) { noV17 = true; delete extra.synced_at; delete extra.focus_seconds; ({ data, error } = await F.sb.from("study_sessions").insert(Object.assign({}, extra, row)).select().single()); }
      if (error && /column/i.test(error.message)) ({ data, error } = await F.sb.from("study_sessions").insert(row).select().single());
      if (error) F.toast("Your timer started, but partners couldn't be told: " + error.message, { long: true });
      if (data) { sessionId = data.id; S.sessions.push(data); }
    }
    const now = Date.now();
    F.store(timerKey(), { sessionId, module: o.module, activity: o.activity, feeling: o.feeling, share: o.share, focusMin: o.focusMin, breakMin: o.breakMin,
      phase: "focus", endAt: o.endAt || now + o.focusMin * 60000, pausedLeft: null, rounds: o.rounds || 0, totalSec: o.totalSec || 0, startedAt: now, lastTick: now, focusSec: 0,
      roomId: o.roomId || null, roomRound: o.roomRound || 0 });
    showSession(); F.emit("data");
  }
  F.startRound = startRound;
  // used by study rooms: stop my part of the shared round
  F.endMySession = (how) => { const t = F.timerState(); if (live(t)) { tick(); const t2 = F.timerState(); if (live(t2)) { clearInterval(tickTimer); return complete(t2, how || "ended"); } } };
  $("sessionForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const focusMin = Math.round(+$("sesMinutes").value), breakMin = Math.round(+$("sesBreak").value);
    if (!(focusMin >= 1 && focusMin <= 240)) return F.showError("sesError", "Choose 1 to 240 minutes.");
    if (!(breakMin >= 1 && breakMin <= 60)) return F.showError("sesError", "Choose a break of 1 to 60 minutes.");
    F.showError("sesError", "");
    const module = $("sesModule").value || "General study";
    const activity = (document.querySelector('input[name="act"]:checked') || {}).value || "Practice questions";
    if (F.sb && F.setMyFeeling) F.setMyFeeling(sesFeeling, true);
    await startRound({ module, activity, feeling: sesFeeling, share: $("sesShare").checked, focusMin, breakMin });
  });

  const live = (t) => t && (t.phase === "focus" || t.phase === "break");
  function showSession() {
    const t = F.timerState();
    $("sessionForm").hidden = !!t; $("sessionLive").hidden = !live(t); $("sessionDone").hidden = !(t && !live(t));
    clearInterval(tickTimer);
    if (!t) { document.body.classList.remove("bigclock-mode"); return; }
    const p = S.profile || { id: F.me && F.me.id };
    if (!live(t)) { document.body.classList.remove("bigclock-mode"); $("sesBig").textContent = "Big timer"; drawDone(t); return; }
    $("sesAva").innerHTML = F.avatar(p, t.feeling);
    $("sesTitle").textContent = t.module; $("sesSub").textContent = t.activity;
    $("sesFace").innerHTML = F.face(t.feeling); $("sesMood").textContent = t.feeling; $("sesMoodNote").textContent = F.FEELING_NOTES[t.feeling] || "";
    $("sesScene").innerHTML = window.FuniArt.studyScene(F.isPhoto(p.avatar) ? null : p.avatar, t.feeling, p.id);
    $("sesShareNote").hidden = !t.share;
    $("sesEnd").textContent = t.phase === "break" ? "Skip break" : "End session";
    $("sesPause").hidden = !!t.roomId;
    tick(); tickTimer = setInterval(tick, 1000);
  }
  F.showSession = showSession;
  async function syncFocus(t, force) {
    if (!t || !t.sessionId || !F.sb || t.phase !== "focus") return;
    if (!force && Date.now() - lastSync < 60000) return;
    lastSync = Date.now();
    const sec = Math.round(t.focusSec);
    const row = S.sessions.find((s) => s.id === t.sessionId); if (row) row.focus_seconds = sec;
    await sesUpdate(t.sessionId, { focus_seconds: sec, synced_at: new Date().toISOString() });
  }
  // tell the server when this round ends, so it can buzz the phone even if Funi is closed
  function syncPhase(t) {
    if (!t || !t.sessionId || !F.sb) return;
    const ends = t.phase === "focus" && t.pausedLeft == null ? new Date(t.endAt).toISOString() : null;
    // your other devices follow pause / resume from these fields
    sesUpdate(t.sessionId, { phase: t.phase === "focus" ? "focus" : "done", phase_ends_at: ends, paused_left: t.pausedLeft != null ? Math.round(t.pausedLeft) : null,
      focus_seconds: Math.round(t.focusSec || 0), synced_at: new Date().toISOString() }).then(() => {}, () => {});
  }
  F.syncPhase = syncPhase;

  /* ---------- the celebration when a round ends ---------- */
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const fill = (txt, t, mins) => txt.replace("{m}", mins).replace("{mins}", mins === 1 ? "minute" : "minutes").replace("{mod}", t.module).replace("{name}", F.nameOf ? F.nameOf(S.profile || {}) : "you");
  const WIN_TITLES = ["Session complete!", "You did it!", "Well done, {name}!", "Round finished!"];
  const WIN_MSGS = [
    "Proud of you! That's {m} focused {mins} closer to acing {mod}.",
    "That's how it's done. Small steps add up to big marks.",
    "You showed up and did the work. Take a second to feel good about that.",
    "Brain: trained. Future you says thank you!",
    "Look at you go! Drink some water, you earned it."
  ];
  const STOP_MSGS = [
    "Every minute counts. You still gave {mod} {m} {mins} today.",
    "Stopping is okay. You showed up, and that matters.",
    "Good effort! Come back when you're ready, Funi will be here."
  ];
  async function complete(t, how) {
    // how: "time" (timer finished), "late" (finished while Funi was closed), "ended" (they stopped it)
    t.phase = "done"; t.pausedLeft = null; t.doneHow = how;
    if (how !== "ended" || t.focusSec >= 60) t.rounds++;
    t.totalSec = (t.totalSec || 0) + t.focusSec;
    const mins = Math.max(1, Math.round(t.focusSec / 60));
    t.doneTitle = how === "ended" ? "Nice work!" : fill(pick(WIN_TITLES), t, mins);
    t.doneMsg = fill(pick(how === "ended" ? STOP_MSGS : WIN_MSGS), t, mins);
    F.store(timerKey(), t);
    if (how === "time") F.systemNotify(t.doneTitle + " 🎉", t.doneMsg, "session");
    if (t.sessionId && F.sb) {
      const sec = Math.round(t.focusSec);
      const row = S.sessions.find((s) => s.id === t.sessionId); if (row) row.focus_seconds = sec;
      let { error } = await sesUpdate(t.sessionId, { is_active: false, ended_at: new Date().toISOString(), focus_seconds: sec, phase: "done", phase_ends_at: null, paused_left: null });
      if (error && /column/i.test(error.message)) await F.sb.from("study_sessions").update({ is_active: false, ended_at: new Date().toISOString(), focus_seconds: sec }).eq("id", t.sessionId);
    }
    showSession(); F.emit("data"); loadHistory();
  }
  function drawDone(t) {
    const p = S.profile || { id: F.me && F.me.id };
    const ready = t.phase === "ready";
    $("sessionDone").classList.toggle("celebrate", !ready);
    $("doneScene").innerHTML = window.FuniArt.dreamyScene(F.isPhoto(p.avatar) ? null : p.avatar, ready ? "Happy" : "Feeling great", p.id);
    $("doneTitle").textContent = ready ? "Break's over!" : t.doneTitle || "Session complete!";
    $("doneMsg").textContent = ready ? "Feeling fresh? Start another round or call it a day." : t.doneMsg || "";
    const mins = Math.round((t.totalSec || 0) / 60);
    $("doneMin").textContent = mins; $("doneMinLbl").textContent = "minute" + (mins === 1 ? "" : "s") + " focused";
    $("doneRounds").textContent = t.rounds; $("doneRoundsLbl").textContent = "round" + (t.rounds === 1 ? "" : "s") + " done";
    $("doneModule").textContent = t.module;
    $("doneBreak").hidden = ready || !!t.roomId; $("doneBreak").textContent = "Take a " + t.breakMin + " min break";
    $("doneAgain").textContent = t.roomId ? "Back to the room" : ready ? "Start round " + (t.rounds + 1) : "Another round";
  }
  $("doneBreak").onclick = () => {
    const t = F.timerState(); if (!t) return;
    const now = Date.now();
    Object.assign(t, { phase: "break", endAt: now + t.breakMin * 60000, pausedLeft: null, lastTick: now });
    F.store(timerKey(), t); showSession();
  };
  $("doneAgain").onclick = () => {
    const t = F.timerState(); if (!t) return;
    if (t.roomId) { F.go("room:" + t.roomId); return; }
    startRound({ module: t.module, activity: t.activity, feeling: t.feeling, share: t.share, focusMin: t.focusMin, breakMin: t.breakMin, rounds: t.rounds, totalSec: t.totalSec });
  };
  $("doneFinish").onclick = () => {
    const t = F.timerState();
    const mins = t ? Math.max(1, Math.round((t.totalSec || 0) / 60)) : 0;
    F.store(timerKey(), null); showSession(); F.emit("data");
    if (t) F.toast("Saved! " + mins + " minute" + (mins === 1 ? "" : "s") + " added to your dashboard.");
  };

  function tick() {
    const t = F.timerState(); if (!t || !live(t)) return;
    const now = Date.now();
    // count real focus time (also catches up after the app was closed)
    if (t.pausedLeft == null && t.phase === "focus") t.focusSec += Math.max(0, (Math.min(now, t.endAt) - t.lastTick) / 1000);
    t.lastTick = now;
    let left = t.pausedLeft != null ? t.pausedLeft : Math.round((t.endAt - now) / 1000);
    if (left <= 0 && t.pausedLeft == null) {
      const late = now - t.endAt > 15000; // ended while Funi was closed: the phone was already buzzed
      clearInterval(tickTimer);
      if (t.phase === "focus") { complete(t, late ? "late" : "time"); return; }
      t.phase = "ready"; F.store(timerKey(), t);
      if (!late) F.systemNotify("Break's over", "Ready for round " + (t.rounds + 1) + "? Open Funi when you are.", "session");
      showSession(); return;
    }
    F.store(timerKey(), t);
    left = Math.max(0, left);
    const m = Math.floor(left / 60), s = left % 60;
    $("sesClock").textContent = (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
    const paused = t.pausedLeft != null;
    $("sesCheer").textContent = paused ? "Paused" : t.phase === "break" ? "Break time" : "Keep going!";
    $("sesPhase").textContent = paused ? "Tap play when you're ready" : t.phase === "break" ? "Stretch and drink some water" : "You're doing great!" + (t.rounds ? " · Round " + (t.rounds + 1) : "");
    $("sesPause").innerHTML = paused ? '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>' : '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
    $("sesPause").setAttribute("aria-label", paused ? "Resume" : "Pause");
    syncFocus(t, false);
  }
  $("sesPause").onclick = () => {
    const t = F.timerState(); if (!live(t)) return;
    tick();
    const t2 = F.timerState(); if (!live(t2)) return;
    if (t2.pausedLeft != null) { t2.endAt = Date.now() + t2.pausedLeft * 1000; t2.pausedLeft = null; t2.lastTick = Date.now(); }
    else t2.pausedLeft = Math.max(0, Math.round((t2.endAt - Date.now()) / 1000));
    localAt = Date.now(); lastSync = Date.now();
    F.store(timerKey(), t2); tick(); syncPhase(t2);
  };
  $("sesBig").onclick = () => {
    const on = document.body.classList.toggle("bigclock-mode");
    $("sesBig").textContent = on ? "Exit big timer" : "Big timer";
    F.scrollTo(0);
  };
  $("sesEnd").onclick = async () => {
    const t0 = F.timerState(); if (!live(t0)) return;
    if (t0.phase === "break") { t0.phase = "ready"; F.store(timerKey(), t0); showSession(); return; }
    if (!(await F.confirm("End this study session?", "Your time so far is saved.", "End session"))) return;
    tick();
    const t = F.timerState(); if (!live(t)) return;
    clearInterval(tickTimer);
    complete(t, "ended");
  };
  $("sesMoodEdit").onclick = () => F.openFeeling(async (f) => {
    const t = F.timerState(); if (!t) return;
    t.feeling = f; F.store(timerKey(), t);
    if (t.sessionId && F.sb) await F.sb.from("study_sessions").update({ feeling: f }).eq("id", t.sessionId);
    F.go("study");
  });
  /* ---------- one session on all your devices ---------- */
  function adopt(r) {
    const now = Date.now(), focusMin = r.planned_minutes || 25, paused = !r.phase_ends_at;
    let focusSec = (+r.focus_seconds || 0) + (!paused && r.synced_at ? Math.max(0, (now - new Date(r.synced_at).getTime()) / 1000) : 0);
    if (!r.synced_at && !paused) focusSec = Math.max(focusSec, focusMin * 60 - Math.max(0, (new Date(r.phase_ends_at).getTime() - now) / 1000));
    focusSec = Math.min(focusSec, focusMin * 60);
    const old = F.timerState(), same = old && old.module === r.module_code && !live(old);
    F.store(timerKey(), { sessionId: r.id, module: r.module_code, activity: r.activity || "Practice questions", feeling: r.feeling || "Happy", share: r.share_with_partners !== false,
      focusMin, breakMin: r.break_minutes || 5, phase: "focus", endAt: paused ? now + (r.paused_left || 0) * 1000 : new Date(r.phase_ends_at).getTime(),
      pausedLeft: paused ? r.paused_left : null, rounds: same ? old.rounds || 0 : 0, totalSec: same ? old.totalSec || 0 : 0,
      startedAt: new Date(r.started_at).getTime(), lastTick: now, focusSec, roomId: r.room_id || null, roomRound: 0 });
  }
  function followSession(r) {
    if (!r || !F.me || r.user_id !== F.me.id) return;
    const t = F.timerState();
    if (r.is_active) {
      if (live(t) && t.sessionId === r.id) {
        // ignore the echo of what you just did on this device (it arrives a moment later)
        if (Date.now() - localAt < 6000) return;
        if (!r.phase_ends_at && r.paused_left == null) return; // can't tell from here: keep what this device shows
        // the same session: copy pause / resume from the other device
        const srvPaused = !r.phase_ends_at;
        if (srvPaused && t.pausedLeft == null) { tick(); const t2 = F.timerState(); if (!live(t2)) return; t2.pausedLeft = r.paused_left; F.store(timerKey(), t2); tick(); }
        else if (!srvPaused && (t.pausedLeft != null || Math.abs(new Date(r.phase_ends_at).getTime() - t.endAt) > 3000)) { t.endAt = new Date(r.phase_ends_at).getTime(); t.pausedLeft = null; t.lastTick = Date.now(); F.store(timerKey(), t); tick(); }
        return;
      }
      if (!r.phase_ends_at && r.paused_left == null) {
        // no end time saved (older sessions): work it out from when it started and how long it was meant to be
        if (!r.started_at || !(r.planned_minutes > 0)) return;
        r = Object.assign({}, r, { phase_ends_at: new Date(new Date(r.started_at).getTime() + r.planned_minutes * 60000).toISOString() });
      }
      if (t && t.sessionId === r.id) return; // already finished here
      if (live(t) && t.startedAt && new Date(r.started_at).getTime() < t.startedAt - 5000) return; // the one here is newer
      adopt(r); showSession(); F.emit("data");
      if (S.view !== "study") F.toast("Your study session is running here too.", { onClick: () => F.go("study") });
      return;
    }
    // ended on another device
    if (live(t) && t.sessionId === r.id) {
      tick(); const t2 = F.timerState(); if (!live(t2) || t2.sessionId !== r.id) return;
      clearInterval(tickTimer); t2.focusSec = Math.max(t2.focusSec || 0, +r.focus_seconds || 0);
      complete(t2, "ended"); F.toast("Session ended on your other device.");
    }
  }
  F.on("rt:session", (r) => { if (r && F.me && r.user_id === F.me.id) { followSession(r); clearTimeout(histT); histT = setTimeout(loadHistory, 1500); } });
  async function catchUpSession() {
    if (!F.sb || !F.me) return;
    const since = new Date(Date.now() - 12 * 3600e3).toISOString();
    const { data } = await F.sb.from("study_sessions").select("*").eq("user_id", F.me.id).eq("is_active", true).gte("started_at", since).order("started_at", { ascending: false }).limit(1);
    const act = data && data[0], t = F.timerState();
    if (live(t) && t.sessionId && (!act || act.id !== t.sessionId)) {
      const { data: mine } = await F.sb.from("study_sessions").select("*").eq("id", t.sessionId).maybeSingle();
      if (mine && mine.is_active === false) followSession(mine);
    }
    if (act) followSession(act);
  }

  /* ---------- study history ---------- */
  let hist = [], histT = null;
  const minsTxt = (sec) => { const m = Math.max(1, Math.round(sec / 60)); return m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min"; };
  async function loadHistory() {
    if (!F.sb || !F.me) return;
    const from = new Date(Date.now() - 36 * 864e5).toISOString();
    const { data, error } = await F.sb.from("study_sessions").select("id,started_at,ended_at,focus_seconds,module_code,activity,is_active").eq("user_id", F.me.id).gte("started_at", from).order("started_at", { ascending: false }).limit(300);
    if (error) return;
    hist = (data || []).filter((r) => r.started_at && r.started_at.slice(0, 10) >= yStart()).sort((a, b) => b.started_at.localeCompare(a.started_at)); drawHistory();
  }
  F.loadStudyHistory = loadHistory;
  // compact: pick a range, see one bar per day, tap a day to see its rounds
  let hRange = "week", hDay = null, hPicked = false;
  const dKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  function rangeDays() {
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const mon = new Date(today); mon.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    let start, n;
    if (hRange === "week") { start = mon; n = 7; }
    else if (hRange === "last") { start = new Date(mon); start.setDate(mon.getDate() - 7); n = 7; }
    else if (hRange === "two") { start = new Date(mon); start.setDate(mon.getDate() - 7); n = 14; }
    else { start = new Date(today); start.setDate(today.getDate() - 29); n = 30; }
    return Array.from({ length: n }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }
  function drawHistory() {
    const box = $("sesHistory"); if (!box) return;
    const rows = hist.filter((r) => r.is_active || (+r.focus_seconds || 0) >= 60);
    const byDay = {}; rows.forEach((r) => { const k = dKey(new Date(r.started_at)); (byDay[k] = byDay[k] || []).push(r); });
    const secOf = (k) => (byDay[k] || []).reduce((a, r) => a + (+r.focus_seconds || 0), 0);
    const days = rangeDays(), todayK = dKey(new Date()), keys = days.map(dKey);
    if (!hPicked || !hDay || !keys.includes(hDay)) { const withStudy = keys.filter((k) => k <= todayK && byDay[k]); hDay = keys.includes(todayK) && byDay[todayK] ? todayK : withStudy.length ? withStudy[withStudy.length - 1] : keys.includes(todayK) ? todayK : keys[keys.length - 1]; }
    const total = keys.reduce((a, k) => a + secOf(k), 0), active = keys.filter((k) => secOf(k) >= 60).length, max = Math.max(3600, ...keys.map(secOf));
    $("sesHistTotal").hidden = true;
    // per module, for the whole range
    const mods = {}; keys.forEach((k) => (byDay[k] || []).forEach((r) => { mods[r.module_code] = (mods[r.module_code] || 0) + (+r.focus_seconds || 0); }));
    const modList = Object.entries(mods).filter((m) => m[1] >= 60).sort((a, b) => b[1] - a[1]);
    const wide = days.length > 7, sel = byDay[hDay] || [], selD = days[keys.indexOf(hDay)];
    box.innerHTML =
      '<div class="seg hist-seg" role="tablist" aria-label="Show">' + [["week", "This week"], ["last", "Last week"], ["two", "2 weeks"], ["month", "Month"]].map((x) => '<button type="button" role="tab" data-hr="' + x[0] + '" aria-selected="' + (hRange === x[0]) + '">' + x[1] + "</button>").join("") + "</div>" +
      '<p class="hist-sum">' + (total >= 60 ? "<b>" + minsTxt(total) + "</b> studied · " + active + " day" + (active === 1 ? "" : "s") : "No study in this time yet") + "</p>" +
      '<div class="hist-bars' + (wide ? " wide" : "") + '" style="grid-template-columns:repeat(' + days.length + ',minmax(0,1fr))">' + days.map((d, i) => { const k = keys[i], sec = secOf(k), fut = k > todayK;
        return '<button type="button" class="hb' + (k === hDay ? " on" : "") + (k === todayK ? " today" : "") + '" data-hd="' + k + '"' + (fut ? " disabled" : "") + ' aria-pressed="' + (k === hDay) + '" aria-label="' + esc(d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })) + ": " + (sec >= 60 ? minsTxt(sec) : "no study") + '">' +
          '<span class="hb-track"><i style="height:' + (sec >= 60 ? Math.max(8, Math.round(sec / max * 100)) : 0) + '%"></i></span>' +
          '<span class="hb-d">' + (wide ? (d.getDate() === 1 || i === 0 || d.getDay() === 1 ? d.getDate() : "") : "MTWTFSS"[(d.getDay() + 6) % 7]) + "</span></button>"; }).join("") + "</div>" +
      (modList.length ? '<div class="hist-mods">' + modList.slice(0, 5).map((m) => '<span class="pill ' + (F.colorOf ? F.colorOf(m[0]).replace("c-", "") : "lav") + '">' + esc(m[0]) + " · " + minsTxt(m[1]) + "</span>").join("") + "</div>" : "") +
      '<div class="hist-day"><b>' + (hDay === todayK ? "Today" : esc(selD.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" }))) + "</b>" + (sel.length ? "<span>" + minsTxt(secOf(hDay)) + "</span>" : "") + "</div>" +
      (sel.length ? '<div class="list">' + sel.map((r) => { const d = new Date(r.started_at);
        return '<div class="item"><span class="when">' + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") + '</span><div class="txt"><b>' + esc(r.module_code) + "</b><span>" + esc(r.activity || "Study") + "</span></div>" +
          (r.is_active ? '<span class="pill lav">Now</span>' : '<span class="mins">' + minsTxt(+r.focus_seconds || 0) + "</span>") + "</div>"; }).join("") + "</div>"
        : '<p class="hint" style="margin:0">No study rounds on this day. Tap another day.</p>');
  }
  $("sesHistory").addEventListener("click", (e) => {
    const r = e.target.closest("[data-hr]"); if (r) { hRange = r.dataset.hr; hDay = null; hPicked = false; drawHistory(); return; }
    const d = e.target.closest("[data-hd]"); if (d && !d.disabled) { hDay = d.dataset.hd; hPicked = true; drawHistory(); }
  });

  async function loadMySessions() {
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - ((from.getDay() + 6) % 7) - 7); // Monday last week
    const { data, error } = await F.sb.from("study_sessions").select("id,started_at,focus_seconds,module_code").eq("user_id", F.me.id).gte("started_at", from.toISOString());
    S.sessions = error ? [] : data || [];
  }

  /* =====================================================================
     TASKS & REMINDERS
     ===================================================================== */
  const OFFSETS = [[null, "No alert"], [0, "At the time"], [10, "10 min before"], [30, "30 min before"], [60, "1 hour before"], [1440, "1 day before"]];
  F.offsetLabel = (o) => { const f = OFFSETS.find((x) => x[0] === o); return f ? f[1] : "No alert"; };
  let taskSel = 0, notifyPick = 30, repeatPick = "none", repeatDaysPick = [];
  const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const REPEATS = [["none", "Never"], ["daily", "Every day"], ["weekdays", "Weekdays"], ["weekly", "Every week"], ["days", "Pick days"]];
  const isoDow = (iso) => new Date(iso + "T12:00:00").getDay();
  function repeatDaysFor(kind, startIso) {
    if (kind === "daily") return [0, 1, 2, 3, 4, 5, 6];
    if (kind === "weekdays") return [1, 2, 3, 4, 5];
    if (kind === "weekly") return [isoDow(startIso)];
    if (kind === "days") return repeatDaysPick.slice().sort();
    return null;
  }
  // first date on or after fromIso that is one of the repeat days
  function nextRepeat(fromIso, days) {
    const d = new Date(fromIso + "T12:00:00");
    for (let i = 0; i < 8; i++) { if (days.includes(d.getDay())) return F.isoOf(d); d.setDate(d.getDate() + 1); }
    return fromIso;
  }
  function repeatPhrase(days) {
    const l = F.repeatLabel(days);
    if (l === "Every day") return "every day";
    if (l === "Weekdays") return "every weekday";
    if (l === "Weekends") return "every weekend";
    if (/^Every /.test(l)) return "every " + l.slice(6);
    return "on " + l;
  }
  F.repeatLabel = (days) => {
    if (!days || !days.length) return "";
    const k = days.slice().sort().join();
    if (k === "0,1,2,3,4,5,6") return "Every day";
    if (k === "1,2,3,4,5") return "Weekdays";
    if (k === "0,6") return "Weekends";
    if (days.length === 1) return "Every " + DAYS_LONG[days[0]];
    return days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((x) => DAYS_SHORT[x]).join(", ");
  };
  // repeating reminders move on to their next day once their day has passed
  async function rollRepeats() {
    const today = F.todayISO(), moved = [];
    S.tasks.forEach((t) => {
      if (!t.repeat_days || !t.repeat_days.length || t.due_date >= today) return;
      t.due_date = nextRepeat(today, t.repeat_days); t.done = false; t.reminded_at = null;
      const at = remindAt(t.due_date, t.due_time, t.remind_offset); t.remind_at = at ? at.toISOString() : null;
      moved.push(t);
    });
    if (!moved.length) return;
    F.store(key("tasks"), S.tasks);
    await Promise.all(moved.map((t) => F.sb.from("tasks").update({ due_date: t.due_date, done: false, reminded_at: null, remind_at: t.remind_at }).eq("id", t.id)));
  }
  const reminderTimers = [];
  async function loadTasks() {
    S.tasks = F.read(key("tasks"), []);
    const first = new Date(); first.setDate(1);
    const { data, error } = await F.sb.from("tasks").select("*").or("due_date.gte." + F.isoOf(first) + ",done.eq.false").order("due_date").order("due_time", { nullsFirst: false });
    if (error) { S.tasksMissing = /tasks/.test(error.message); return; }
    S.tasks = thisYear(data || []); F.store(key("tasks"), S.tasks);
    await rollRepeats();
  }
  const taskDate = (i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; };
  F.tasksOn = (iso) => {
    const today = F.todayISO(), dow = isoDow(iso);
    const ghosts = iso > today ? S.tasks.filter((t) => t.repeat_days && t.repeat_days.length && t.due_date < iso && t.repeat_days.includes(dow))
      .map((t) => Object.assign({}, t, { due_date: iso, done: false, ghost: true })) : [];
    return S.tasks.filter((t) => t.due_date === iso || (iso === today && t.due_date < today && !t.done)).concat(ghosts)
      .sort((a, b) => (a.done - b.done) || String(a.due_time || "99").localeCompare(String(b.due_time || "99")));
  };
  const BARS = { High: "bar-high", Medium: "bar-med", Low: "bar-low" };
  function taskRow(t) {
    const overdue = t.due_date < F.todayISO() && !t.done;
    const rep = F.repeatLabel(t.repeat_days);
    let alert = overdue ? "Overdue from " + F.niceDate(t.due_date) : t.due_time && t.remind_offset != null ? F.offsetLabel(t.remind_offset) : t.module || (t.priority || "Medium") + " priority";
    if (rep) alert = "Repeats: " + rep + " · " + alert;
    return '<div class="tl-row"><span class="tl-time">' + (t.due_time ? F.niceTime(t.due_time) : "Any") + "</span>" +
      '<div class="task ' + BARS[t.priority || "Medium"] + (t.done ? " done" : "") + '"><div class="txt"><b>' + esc(t.title) + '</b><span class="alert">' + (t.remind_offset != null && t.due_time && !overdue ? bell : "") + esc(alert) + (t.module && alert !== t.module ? " · " + esc(t.module) : "") + "</span></div>" +
      (t.ghost ? '<span class="check ghost" aria-hidden="true"></span>' : '<button type="button" class="check' + (t.done ? " on" : "") + '" data-tick="' + esc(t.id) + '" aria-pressed="' + !!t.done + '" aria-label="' + (t.done ? "Mark not done" : "Mark done") + ": " + esc(t.title) + '">' + tickSvg + "</button>") +
      '<button type="button" class="x-btn" data-del-task="' + esc(t.id) + '" aria-label="Delete ' + esc(t.title) + '">×</button></div></div>';
  }
  F.taskRow = taskRow;
  function renderTasks() {
    const d0 = taskDate(taskSel);
    $("remMonth").textContent = d0.toLocaleDateString("en-ZA", { month: "long" }).toUpperCase();
    let strip = "";
    for (let i = 0; i < 7; i++) {
      const d = taskDate(i), has = F.tasksOn(F.isoOf(d)).some((t) => !t.done);
      strip += '<button type="button" class="day' + (i === taskSel ? " sel" : "") + '" data-ti="' + i + '"><small>' + DAY[d.getDay()] + "</small><b>" + d.getDate() + "</b>" + (has ? '<span class="pip"></span>' : "") + "</button>";
    }
    $("taskDays").innerHTML = strip;
    $("remDayTitle").textContent = taskSel === 0 ? "TODAY" : taskSel === 1 ? "TOMORROW" : DAY[d0.getDay()].toUpperCase() + " " + d0.getDate();
    const list = F.tasksOn(F.isoOf(d0));
    $("taskList").innerHTML = S.tasksMissing ? '<div class="empty"><b>Reminders need one more setup step</b><span>Run funi-v2-setup.sql in Supabase.</span></div>'
      : list.length ? list.map(taskRow).join("") : '<div class="empty"><b>Nothing here yet</b><span>Tap + to add a reminder. Tick it when it\'s done.</span></div>';
  }
  F.renderTasks = renderTasks;
  $("taskDays").addEventListener("click", (e) => { const b = e.target.closest("[data-ti]"); if (!b) return; taskSel = +b.dataset.ti; renderTasks(); });

  function drawRepeat() {
    $("repeatChips").innerHTML = REPEATS.map((r) => '<button type="button" class="chip' + (r[0] === repeatPick ? " on" : "") + '" data-rep="' + r[0] + '" aria-pressed="' + (r[0] === repeatPick) + '">' + r[1] + "</button>").join("");
    $("repeatDays").hidden = repeatPick !== "days";
    $("repeatDays").innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => '<button type="button" class="chip day-chip' + (repeatDaysPick.includes(d) ? " on" : "") + '" data-rday="' + d + '" aria-pressed="' + repeatDaysPick.includes(d) + '" aria-label="' + DAYS_LONG[d] + '">' + DAYS_SHORT[d].slice(0, 2) + "</button>").join("");
    $("taskDateLbl").textContent = repeatPick === "none" ? "Date" : "Starting";
    if (repeatPick !== "none" && notifyPick === 1440) notifyPick = 30;
  }
  $("repeatChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rep]"); if (!b) return; repeatPick = b.dataset.rep;
    if (repeatPick === "days" && !repeatDaysPick.length) repeatDaysPick = [isoDow($("taskDate").value || F.todayISO())];
    drawRepeat(); drawNotify();
  });
  $("repeatDays").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rday]"); if (!b) return; const d = +b.dataset.rday;
    repeatDaysPick = repeatDaysPick.includes(d) ? repeatDaysPick.filter((x) => x !== d) : repeatDaysPick.concat(d);
    drawRepeat(); drawNotify();
  });
  function drawNotify() {
    const hasTime = !!$("taskTime").value, rep = repeatPick !== "none";
    $("notifyChips").innerHTML = OFFSETS.filter((o) => !(rep && o[0] === 1440)).map((o) => '<button type="button" class="chip' + (o[0] === notifyPick ? " on" : "") + '" data-off="' + (o[0] == null ? "" : o[0]) + '"' + (!hasTime && o[0] != null ? " disabled" : "") + ">" + o[1] + "</button>").join("");
    const days = rep ? repeatDaysFor(repeatPick, $("taskDate").value || F.todayISO()) : null;
    if (rep && (!days || !days.length)) { $("notifyPreview").textContent = "Pick at least one day."; return; }
    if (!hasTime) { $("notifyPreview").textContent = rep ? "Repeats " + repeatPhrase(days) + ". Add a time to get an alert." : "Add a time to get an alert."; return; }
    if (notifyPick == null) { $("notifyPreview").textContent = rep ? "Repeats: " + F.repeatLabel(days) + ". No alert." : "No alert for this one."; return; }
    if (rep) {
      const at = remindAt("2000-01-01", $("taskTime").value, notifyPick);
      $("notifyPreview").textContent = "Funi will buzz your phone " + repeatPhrase(days) + " at " + at.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" }) + ".";
      return;
    }
    const at = remindAt($("taskDate").value, $("taskTime").value, notifyPick);
    $("notifyPreview").textContent = "Funi will buzz your phone " + (at ? at.toLocaleString("en-ZA", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "") + ".";
  }
  function remindAt(date, time, off) {
    if (!date || !time || off == null) return null;
    return new Date(new Date(date + "T" + time.slice(0, 5) + ":00").getTime() - off * 60000);
  }
  F.openReminderSheet = (dateISO) => {
    $("taskForm").reset();
    $("taskDate").value = dateISO || F.isoOf(taskDate(taskSel)); $("taskDate").min = F.todayISO();
    $("taskPriority").value = "Medium"; notifyPick = 30; repeatPick = "none"; repeatDaysPick = [];
    F.fillModuleSelects(); F.showError("taskError", ""); drawRepeat(); drawNotify(); $("remSheet").showModal();
  };
  $("remAddBtn").onclick = () => F.openReminderSheet();
  $("taskTime").addEventListener("input", drawNotify);
  $("taskDate").addEventListener("input", drawNotify);
  $("notifyChips").addEventListener("click", (e) => { const b = e.target.closest("[data-off]"); if (!b || b.disabled) return; notifyPick = b.dataset.off === "" ? null : +b.dataset.off; drawNotify(); });
  $("taskForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = $("taskTitle").value.trim();
    if (!title) return F.showError("taskError", "Write what you need to remember.");
    if (!$("taskDate").value) return F.showError("taskError", "Choose a date.");
    F.showError("taskError", "");
    const days = repeatDaysFor(repeatPick, $("taskDate").value);
    if (repeatPick !== "none" && (!days || !days.length)) return F.showError("taskError", "Pick at least one day for it to repeat.");
    let due = days ? nextRepeat($("taskDate").value, days) : $("taskDate").value;
    const time = $("taskTime").value || null, off = time ? notifyPick : null;
    if (days && time && due === F.todayISO() && new Date(due + "T" + time.slice(0, 5) + ":00") < new Date()) {
      const tm = new Date(due + "T12:00:00"); tm.setDate(tm.getDate() + 1); due = nextRepeat(F.isoOf(tm), days); // today's time has passed: start next time
    }
    const at = remindAt(due, time, off);
    const row = { title, due_date: due, due_time: time, module: $("taskModule").value || null, priority: $("taskPriority").value,
      remind_offset: off, remind_at: at ? at.toISOString() : null };
    if (days) row.repeat_days = days;
    let { data, error } = await F.sb.from("tasks").insert(row).select().single();
    if (error && /repeat_days/.test(error.message)) return F.showError("taskError", "Repeating reminders need one setup step: run funi-v9-setup.sql in Supabase.");
    if (error && /priority|remind/.test(error.message)) { // v3 setup not run yet: save without the new fields
      ({ data, error } = await F.sb.from("tasks").insert({ title: row.title, due_date: row.due_date, due_time: row.due_time, module: row.module }).select().single());
      if (!error) F.toast("Saved. Run funi-v3-setup.sql in Supabase to get alerts before reminders.", { long: true });
    }
    if (error) return F.showError("taskError", /tasks/.test(error.message) ? "Run funi-v2-setup.sql in Supabase first." : "Couldn't save: " + error.message);
    S.tasks.push(data); F.store(key("tasks"), S.tasks);
    $("remSheet").close(); renderTasks(); scheduleReminders(); F.emit("data");
    if (at && days) F.toast("Saved. It repeats: " + F.repeatLabel(days) + ".", { long: true });
    else if (at) F.toast("Saved. Funi will buzz you " + F.offsetLabel(off).toLowerCase() + (F.pushOn ? "." : ", while Funi is open. Turn on notifications to get it when Funi is closed."), { long: true });
    else F.toast("Saved.");
  });
  async function toggleTask(id) {
    const t = S.tasks.find((x) => x.id === id); if (!t) return;
    t.done = !t.done; t.done_at = t.done ? new Date().toISOString() : null;
    F.store(key("tasks"), S.tasks); renderTasks(); scheduleReminders(); F.emit("data");
    const { error } = await F.sb.from("tasks").update({ done: t.done, done_at: t.done_at }).eq("id", id);
    if (error) F.toast("Couldn't save: " + error.message);
  }
  async function deleteTask(id) {
    const t = S.tasks.find((x) => x.id === id);
    if (t && t.repeat_days && t.repeat_days.length && !(await F.confirm("Delete \"" + t.title + "\"?", "It repeats (" + F.repeatLabel(t.repeat_days) + "). Deleting stops it on all days.", "Delete"))) return;
    const { error } = await F.sb.from("tasks").delete().eq("id", id);
    if (error) return F.toast("Couldn't delete: " + error.message);
    S.tasks = S.tasks.filter((x) => x.id !== id); F.store(key("tasks"), S.tasks); renderTasks(); scheduleReminders(); F.emit("data");
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tick]"); if (t) { toggleTask(t.dataset.tick); return; }
    const d = e.target.closest("[data-del-task]"); if (d) deleteTask(d.dataset.delTask);
  });
  // while Funi is open, also pop the reminder on screen
  function scheduleReminders() {
    reminderTimers.splice(0).forEach(clearTimeout);
    const now = Date.now();
    S.tasks.filter((t) => !t.done && t.remind_at && !t.reminded_at).forEach((t) => {
      const ms = new Date(t.remind_at).getTime() - now;
      if (ms > 0 && ms < 24 * 3600 * 1000) reminderTimers.push(setTimeout(() => {
        if (!F.pushOn) F.systemNotify("Reminder: " + t.title, F.offsetLabel(t.remind_offset) + (t.due_time ? " · " + F.niceTime(t.due_time) : ""), "task-" + t.id);
        F.toast("Reminder: " + t.title + (t.due_time ? " at " + F.niceTime(t.due_time) : ""), { long: true, onClick: () => F.go("reminders") });
      }, ms));
    });
  }

  /* =====================================================================
     VIEW HOOKS + LOADING
     ===================================================================== */
  F.on("view:exams", renderExams);
  F.on("view:priorities", renderPriorities);
  F.on("view:marks", fillMarks);
  F.on("view:plan", renderPlan);
  F.on("view:reminders", () => { F.fillModuleSelects(); renderTasks(); });
  F.on("view:study", () => { F.fillModuleSelects(); drawSesFeelings(); showSession(); drawHistory(); loadHistory(); });

  F.loadStudy = async () => {
    await Promise.all([loadItems(), loadModules(), loadTasks(), loadMySessions()]);
    await addMissingModules();
    F.fillModuleSelects(); scheduleReminders();
    F.emit("data");
    syncMatchModules();
    await catchUpSession(); // a session started (or ended) on your other device
    if (F.timerState()) {
      showSession(); // catch up on time that passed while Funi was closed
      let t = F.timerState();
      const idle = t ? Date.now() - (t.lastTick || t.startedAt || 0) : 0;
      // a session left paused (or finished and never closed) for over 12 hours is saved and tidied away quietly
      if (t && idle > 12 * 3600e3 && (t.pausedLeft != null || !live(t))) {
        if (live(t) && t.sessionId && F.sb) await F.sb.from("study_sessions").update({ is_active: false, ended_at: new Date(t.lastTick || Date.now()).toISOString(), focus_seconds: Math.round(t.focusSec || 0), phase_ends_at: null }).eq("id", t.sessionId).then(() => {}, () => {});
        F.store(timerKey(), null); showSession(); t = null;
      }
      // remind once per visit, and only when a timer is actually running
      let shown = false; try { shown = !!sessionStorage.getItem("funi.sessNote"); sessionStorage.setItem("funi.sessNote", "1"); } catch (e) {}
      if (t && !shown) {
        if (t.phase === "done" && idle < 3600e3) F.go("study");
        else if (live(t) && t.pausedLeft == null) F.toast("Your study session is still running.", { onClick: () => F.go("study") });
      }
    }
  };
  F.on("resume", () => { if (F.timerState()) tick(); F.loadStudy(); });
})();
