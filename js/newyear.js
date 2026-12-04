/* School years: start a new year and keep the old one as history.
   "Start 2027" packs 2026 away (modules, final marks, marks books, tests written), brings along modules
   you're still doing (with a fresh marks book) and adds your new ones, typed or read from a photo.
   The year button opens any finished year, read-only. Needs funi-v22-setup.sql. */
(() => {
  const F = window.Funi, $ = F.$, esc = F.esc, S = F.s;
  const SEM = { S1: "Semester 1", S2: "Semester 2", Year: "Whole year" };
  const r1 = (n) => Math.round(n * 10) / 10;
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const calYear = () => +F.todayISO().slice(0, 4);
  // the year you're in: what you chose, else the newest year of your modules, else this calendar year
  F.activeYear = () => {
    const p = S.profile || {};
    if (p.study_year) return +p.study_year;
    const ys = (S.modules || []).map((m) => +m.year).filter(Boolean);
    return ys.length ? Math.max(...ys) : calYear();
  };
  // things dated before the year you're in belong to an older year
  F.yearStart = () => { const p = S.profile || {}; return p.study_year ? p.study_year + "-01-01" : "0000"; };
  F.isOldYear = (m) => { const p = S.profile || {}; return !!(p.study_year && m.year && +m.year < +p.study_year); };
  // once your profile has loaded: hide older years' modules, tests and tasks, and put back any old
  // module that a leftover test brought back into the new year by mistake
  F.applyYear = async () => {
    const p = S.profile || {}; if (!p.study_year || !F.sb) return;
    const N = +p.study_year, start = N + "-01-01";
    const keep = (x) => !x.due_date || x.due_date >= start;
    S.items = (S.items || []).filter(keep); S.pastItems = (S.pastItems || []).filter(keep); S.tasks = (S.tasks || []).filter(keep);
    const old = S.modules.filter(F.isOldYear); if (old.length) { S.oldModules = (S.oldModules || []).concat(old); S.modules = S.modules.filter((m) => !F.isOldYear(m)); }
    const fixKey = "funi.yrFix." + (F.me ? F.me.id : "") + "." + N;
    if (read(fixKey, "") === "1") return;
    const { data, error: e1 } = await F.sb.from("module_years").select("code,carried").eq("year", N - 1);
    if (e1) return;
    const packed = (data || []).filter((r) => !r.carried).map((r) => r.code);
    const strays = S.modules.filter((m) => packed.some((c) => F.sameCode(c, m.code)) && !S.items.some((x) => F.sameCode(x.module, m.code)) && !(S.tasks || []).some((t) => t.module && F.sameCode(t.module, m.code)));
    for (const m of strays) {
      const { error } = await F.sb.from("modules").update({ archived: true, year: N - 1 }).eq("id", m.id);
      if (!error) { m.archived = true; m.year = N - 1; S.modules = S.modules.filter((x) => x !== m); S.oldModules = (S.oldModules || []).concat(m); }
    }
    write(fixKey, "1");
  };
  const setupMsg = "School years need one setup step: run funi-v22-setup.sql in Supabase.";
  const isMissing = (err) => !!err && /module_years|study_year|year|archived|schema cache|column|relation/i.test(err.message || "");

  /* ---------- the dashboard: "2026 is done" ---------- */
  function render() {
    const box = $("yearBox"); if (!box || !F.me) return;
    const Y = F.activeYear(), month = +F.todayISO().slice(5, 7), snooze = read("funi.nyLater", "");
    // the year you're in is over (on break, the warm-up card offers this instead)
    const due = (S.modules || []).length && (calYear() > Y || (calYear() === Y && month >= 11 && !F.upcoming().length)) && !(F.onBreak && F.onBreak());
    $("yrPill").textContent = Y + " ▾"; $("yrPill").hidden = !F.hasYears && !(S.oldModules || []).length;
    if (due && (!snooze || snooze < F.todayISO())) {
      box.innerHTML = '<div class="card ny-card"><span class="ny-box" aria-hidden="true">📦</span><span class="grow"><b>' + Y + " is done 🎓</b><span>Your " + Y + " exams are written. Pack " + Y + " into history and start " + (Y + 1) + ' fresh. Nothing gets deleted.</span>' +
        '<span class="brk-btns"><button type="button" class="btn primary small" data-ny-start>Start ' + (Y + 1) + '</button><button type="button" class="btn ghost small" data-ny-later>Later</button></span></span></div>';
      box.hidden = false;
    } else { box.hidden = true; box.innerHTML = ""; }
  }
  F.on("view:dash", render);
  F.on("data", () => { if (S.view === "dash") render(); });

  /* ---------- Start a new year ---------- */
  let wz = null;
  async function openWizard() {
    if (F.hasYears === false || (S.modules.length && !("year" in S.modules[0]))) return F.toast(setupMsg, { long: true });
    if (!S.modules.length) return F.toast("Add this year's modules first. Funi can start a new year once you have some.", { long: true });
    const Y = F.activeYear();
    wz = { Y, step: 0, finals: {}, keep: {}, sems: {}, add: [], items: [], written: 0 };
    $("nySheet").showModal(); $("nyBody").innerHTML = '<p class="hint">Getting ' + Y + " ready to pack…</p>"; $("nyBtns").hidden = true;
    // final marks from each marks book
    const codes = S.modules.map((m) => m.code);
    const { data } = await F.sb.from("grade_items").select("*").in("module_code", codes);
    S.modules.forEach((m) => {
      const its = (data || []).filter((g) => F.sameCode(g.module_code, m.code) && (!g.year || +g.year === Y));
      let fin = null, soFar = false;
      if (its.length && F.gradeCalc) { const r = F.gradeCalc(its, +m.target || 50); if (r.left <= 0.01) fin = r1(r.final); else if (r.avg != null) { fin = r1(r.avg); soFar = true; } }
      else if (m.class_mark != null) { fin = +m.class_mark; soFar = true; }
      wz.finals[m.id] = { v: fin, soFar }; wz.sems[m.id] = m.semester || "";
    });
    const ex = await F.sb.from("assessments").select("id").gte("due_date", Y + "-01-01").lte("due_date", Y + "-12-31");
    wz.written = (ex.data || []).length;
    $("nyBtns").hidden = false; draw();
  }
  F.openNewYear = openWizard;
  function avgOf(vals) { const v = vals.filter((x) => x != null && x !== ""); return v.length ? r1(v.reduce((a, b) => a + +b, 0) / v.length) : null; }
  function draw() {
    const Y = wz.Y, N = Y + 1, steps = '<div class="ny-steps">' + [0, 1, 2].map((i) => '<i class="' + (i <= wz.step ? "on" : "") + '"></i>').join("") + "</div>";
    $("nyTitle").textContent = "Start " + N;
    $("nyBack").hidden = wz.step === 0;
    $("nyNext").textContent = wz.step === 2 ? "Start " + N + " 🎉" : "Next";
    if (wz.step === 0) {
      const avg = avgOf(Object.values(wz.finals).map((f) => f.v));
      $("nyBody").innerHTML = steps + '<h3 class="ny-h">📦 Pack up ' + Y + "</h3><p class=\"hint\">This all moves into history. Open it any time with the year button on your dashboard.</p>" +
        '<div class="ny-stats"><div><b>' + S.modules.length + "</b><span>modules</span></div><div><b>" + wz.written + "</b><span>tests &amp; exams</span></div><div><b>" + (avg == null ? "–" : avg + "%") + "</b><span>average</span></div></div>" +
        '<p class="hint">Moves to history: modules, final marks, marks books, tests and exams, study hours and your year in review.<br>Stays the same: files, notes, flashcards, reminders, partners and houses.</p>';
      return;
    }
    if (wz.step === 1) {
      $("nyBody").innerHTML = steps + '<h3 class="ny-h">🔁 Final marks, and anything you\'re still doing</h3><p class="hint">Check your final marks (change them when results come out). Tick a module you\'re repeating or that carries on into ' + N + ": it comes along with a fresh marks book.</p>" +
        S.modules.map((m) => {
          const f = wz.finals[m.id];
          return '<div class="ny-mod"><div class="between"><b>' + esc(m.code) + (m.name ? ' <span class="hint">' + esc(m.name) + "</span>" : "") + "</b>" + (f.v == null ? "" : f.v >= 50 ? '<span class="pill mint">Passed</span>' : '<span class="pill peach">Not passed</span>') + "</div>" +
            '<div class="mr-grid"><label>Final mark (%)<input type="number" inputmode="decimal" min="0" max="100" data-ny-final="' + esc(m.id) + '" value="' + (f.v == null ? "" : f.v) + '" placeholder="Not in yet"></label>' +
            '<label>Semester<select data-ny-sem="' + esc(m.id) + '">' + [["", "–"], ["S1", "Semester 1"], ["S2", "Semester 2"], ["Year", "Whole year"]].map(([k, t]) => '<option value="' + k + '"' + (wz.sems[m.id] === k ? " selected" : "") + ">" + t + "</option>").join("") + "</select></label></div>" +
            (f.soFar ? '<span class="hint">Worked out from the marks so far.</span>' : "") +
            '<label class="toggle-row"><input type="checkbox" data-ny-keep="' + esc(m.id) + '"' + (wz.keep[m.id] ? " checked" : "") + "> Still doing it in " + N + "</label></div>";
        }).join("");
      return;
    }
    const kept = S.modules.filter((m) => wz.keep[m.id]);
    $("nyBody").innerHTML = steps + '<h3 class="ny-h">✨ Your ' + N + " modules</h3><p class=\"hint\">Type the codes, or let Funi read them (and your tests and exams) from a photo, screenshot or text.</p>" +
      '<button type="button" class="btn primary block" data-ny-read>📷 Add from a photo or text</button>' +
      '<form class="ny-add" id="nyAdd"><input id="nyCode" maxlength="20" placeholder="e.g. COMS3005A" aria-label="Module code" autocomplete="off"><select id="nySem" aria-label="Semester"><option value="S1">Semester 1</option><option value="S2">Semester 2</option><option value="Year">Whole year</option></select><button class="btn ghost small">Add</button></form>' +
      '<div class="ny-chips">' + wz.add.map((m, i) => '<span class="ny-chip">' + esc(m.code) + (m.semester ? " <small>" + (m.semester === "Year" ? "Year" : m.semester) + "</small>" : "") + '<button type="button" data-ny-rm="' + i + '" aria-label="Remove ' + esc(m.code) + '">×</button></span>').join("") +
        kept.map((m) => '<span class="ny-chip old">' + esc(m.code) + " <small>from " + wz.Y + "</small></span>").join("") + "</div>" +
      (wz.items.length ? '<p class="hint">✓ ' + wz.items.length + " test" + (wz.items.length === 1 ? "" : "s") + " and exam" + (wz.items.length === 1 ? "" : "s") + " will be added too.</p>" : "") +
      (!wz.add.length && !kept.length ? '<p class="hint">You can also skip this and add modules later.</p>' : "");
  }
  $("nyBody").addEventListener("input", (e) => {
    const f = e.target.closest("[data-ny-final]"); if (f) { const v = f.value === "" ? null : Math.max(0, Math.min(100, parseFloat(f.value))); wz.finals[f.dataset.nyFinal] = { v: isFinite(v) ? v : null, soFar: false }; }
  });
  $("nyBody").addEventListener("change", (e) => {
    const k = e.target.closest("[data-ny-keep]"); if (k) wz.keep[k.dataset.nyKeep] = k.checked;
    const s = e.target.closest("[data-ny-sem]"); if (s) wz.sems[s.dataset.nySem] = s.value;
  });
  $("nyBody").addEventListener("submit", (e) => {
    e.preventDefault(); const c = $("nyCode").value.trim().toUpperCase(); if (!c) return;
    if (!wz.add.some((m) => m.code === c) && !S.modules.some((m) => wz.keep[m.id] && F.sameCode(m.code, c))) wz.add.push({ code: c, name: null, semester: $("nySem").value });
    draw(); const i = $("nyCode"); if (i) i.focus();
  });
  $("nyBody").addEventListener("click", (e) => {
    const r = e.target.closest("[data-ny-rm]"); if (r) { wz.add.splice(+r.dataset.nyRm, 1); draw(); return; }
    if (e.target.closest("[data-ny-read]")) {
      F.openTimetableRead({ year: wz.Y + 1, have: (c) => wz.add.some((m) => m.code === c) || S.modules.some((m) => wz.keep[m.id] && F.sameCode(m.code, c)),
        onDone: (sel) => { sel.modules.forEach((m) => { if (!wz.add.some((x) => x.code === m.code)) wz.add.push(m); }); sel.items.forEach((x) => { if (!wz.add.some((m) => m.code === x.module) && !S.modules.some((m) => wz.keep[m.id] && F.sameCode(m.code, x.module))) wz.add.push({ code: x.module, name: null, semester: null }); }); wz.items.push(...sel.items); draw(); } });
    }
  });
  $("nyBack").onclick = () => { if (wz.step > 0) { wz.step--; draw(); } };
  $("nyNext").onclick = async () => {
    if (wz.step < 2) { wz.step++; draw(); return; }
    $("nyNext").disabled = true;
    try { await finish(); } catch (e) { F.toast(isMissing(e) ? setupMsg : "Couldn't start the new year: " + (e.message || e), { long: true }); }
    $("nyNext").disabled = false;
  };
  async function finish() {
    const Y = wz.Y, N = Y + 1, mods = S.modules.slice(), codes = mods.map((m) => m.code);
    const chk = (r) => { if (r.error) throw r.error; return r; };
    // 1. history: every module of the year with its final mark
    chk(await F.sb.from("module_years").upsert(mods.map((m) => ({ user_id: F.me.id, year: Y, code: m.code.trim().toUpperCase(), name: m.name || null, semester: wz.sems[m.id] || null, final_mark: wz.finals[m.id].v, so_far: !!wz.finals[m.id].soFar, carried: !!wz.keep[m.id] })), { onConflict: "user_id,year,code" }));
    // 2. this year's marks books stay with this year
    await F.sb.from("grade_items").update({ year: Y }).in("module_code", codes).is("year", null);
    // 3. pack away what you're done with; bring along what you're still doing (fresh marks)
    for (const m of mods) {
      const patch = wz.keep[m.id] ? { year: N, class_mark: null, final_mark: null, semester: null } : { archived: true, year: Y, final_mark: wz.finals[m.id].v, semester: wz.sems[m.id] || null };
      chk(await F.sb.from("modules").update(patch).eq("id", m.id)); Object.assign(m, patch);
    }
    // 4. you're in the new year now
    const pp = { study_year: N, study_year_at: new Date().toISOString() };
    chk(await F.sb.from("study_profiles").update(pp).eq("id", F.me.id)); Object.assign(S.profile || (S.profile = {}), pp);
    S.oldModules = (S.oldModules || []).concat(mods.filter((m) => m.archived)); S.modules = mods.filter((m) => !m.archived);
    const keep = (x) => !x.due_date || x.due_date >= N + "-01-01";
    S.items = (S.items || []).filter(keep); S.pastItems = (S.pastItems || []).filter(keep); S.tasks = (S.tasks || []).filter(keep);
    // 5. the new modules, tests and exams
    for (const m of wz.add) await F.addModuleRow(m.code, m.name || "", true, m.semester);
    if (wz.items.length) await F.addFromTimetable([], wz.items);
    if (F.loadModules) await F.loadModules();
    $("nySheet").close(); write("funi.nyLater", "");
    F.emit("data"); render(); renderProfile();
    F.toast("Welcome to " + N + "! ✨ " + Y + " is safe in history. Tap the year button to look back.", { long: true });
    wz = null;
  }
  // changed your mind? (within two weeks)
  async function undo() {
    const N = F.activeYear(), Y = N - 1;
    if (!(await F.confirm("Go back to " + Y + "?", "Your " + Y + " modules come back as this year's. Modules you added for " + N + " stay.", "Go back"))) return;
    const { data, error } = await F.sb.from("module_years").select("*").eq("year", Y);
    if (error) return F.toast(setupMsg, { long: true });
    for (const h of data || []) {
      if (h.carried) { const m = S.modules.find((x) => F.sameCode(x.code, h.code)); if (m) await F.sb.from("modules").update({ year: Y }).eq("id", m.id); }
      else { const m = (S.oldModules || []).find((x) => F.sameCode(x.code, h.code) && +x.year === Y); if (m) await F.sb.from("modules").update({ archived: false }).eq("id", m.id); }
    }
    await F.sb.from("module_years").delete().eq("year", Y).eq("user_id", F.me.id);
    const pp = { study_year: Y, study_year_at: null };
    await F.sb.from("study_profiles").update(pp).eq("id", F.me.id); Object.assign(S.profile, pp);
    if (F.loadModules) await F.loadModules();
    F.emit("data"); render(); renderProfile(); F.toast("You're back in " + Y + ".");
  }

  /* ---------- history: open a finished year ---------- */
  let hist = null;
  async function openYears(year) {
    $("yrSheet").showModal(); $("yrBody").innerHTML = '<p class="hint">Opening your history…</p>';
    const { data, error } = await F.sb.from("module_years").select("*").order("year", { ascending: false });
    if (error) { $("yrBody").innerHTML = '<div class="empty"><b>One setup step first</b><span>' + esc(setupMsg) + "</span></div>"; return; }
    const years = [...new Set((data || []).map((r) => +r.year))];
    hist = { rows: data || [], years, year: +year || years[0] || null, tab: "mods", open: null };
    drawYears();
  }
  F.openYears = openYears;
  async function drawYears() {
    const Y = F.activeYear(), h = hist;
    const chips = '<div class="chips ny-years"><button type="button" class="chip" data-yr-now>' + Y + " · this year</button>" + h.years.map((y) => '<button type="button" class="chip' + (y === h.year ? " on" : "") + '" data-yr="' + y + '" aria-pressed="' + (y === h.year) + '">' + y + "</button>").join("") + "</div>";
    if (!h.year) { $("yrTitle").textContent = "Your years"; $("yrBody").innerHTML = chips + '<div class="empty"><b>No history yet</b><span>When ' + Y + " is done, tap Start " + (Y + 1) + ". Funi keeps " + Y + " here, read-only.</span>" + (S.modules.length ? '<button type="button" class="btn primary small" data-ny-start>Start ' + (Y + 1) + "</button>" : "") + "</div>"; return; }
    $("yrTitle").textContent = "📦 " + h.year + " · history";
    const rows = h.rows.filter((r) => +r.year === h.year), fin = rows.map((r) => r.final_mark).filter((v) => v != null).map(Number);
    const avg = fin.length ? r1(fin.reduce((a, b) => a + b, 0) / fin.length) : null, passed = fin.filter((v) => v >= 50).length;
    const stats = '<div class="ny-stats"><div><b>' + (avg == null ? "–" : avg + "%") + "</b><span>average</span></div><div><b>" + passed + "/" + rows.length + "</b><span>passed</span></div><div><b id=\"yrWritten\">…</b><span>written</span></div></div>";
    const tabs = '<div class="seg" role="tablist">' + [["mods", "Modules"], ["ex", "Tests & exams"], ["yr", "My year"]].map(([k, t]) => '<button type="button" role="tab" data-yr-tab="' + k + '" aria-selected="' + (h.tab === k) + '">' + t + "</button>").join("") + "</div>";
    const note = '<p class="hint ny-ro">Read-only, so old marks can\'t change by mistake. You can update a final mark when results come out.</p>';
    if (h.open) return drawModule(chips);
    let body = "";
    if (h.tab === "mods") {
      const groups = [["S1", "Semester 1"], ["S2", "Semester 2"], ["Year", "Whole year"], ["", "Other modules"]];
      groups.forEach(([k, t]) => {
        const list = rows.filter((r) => (r.semester || "") === k); if (!list.length) return;
        body += '<div class="card flat"><p class="ny-sem">' + esc(String(t)) + "</p>" + list.map((r) => '<button type="button" class="ny-hrow" data-yr-open="' + esc(r.id) + '"><span class="grow"><b>' + esc(r.code) + "</b><span>" + esc(r.name || "") + (r.carried ? (r.name ? " · " : "") + "still doing it in " + (h.year + 1) : "") + '</span></span><span class="ny-fin">' + (r.final_mark == null ? "–" : +r.final_mark + "%") + "</span>" + (r.final_mark == null ? "" : +r.final_mark >= 50 ? '<span class="pill mint">Passed</span>' : '<span class="pill peach">Not passed</span>') + "</button>").join("") + "</div>";
      });
    } else if (h.tab === "ex") body = '<div class="card flat" id="yrEx"><p class="hint">Loading…</p></div>';
    else body = '<button type="button" class="card ny-recap" data-yr-recap><span aria-hidden="true">🎁</span><span class="grow"><b>Your ' + h.year + ' with Funi</b><span class="hint">Hours studied, top module, longest streak</span></span></button>';
    $("yrBody").innerHTML = chips + stats + tabs + body + note;
    const { data } = await F.sb.from("assessments").select("*").gte("due_date", h.year + "-01-01").lte("due_date", h.year + "-12-31").order("due_date");
    const w = $("yrWritten"); if (w) w.textContent = (data || []).length;
    const ex = $("yrEx"); if (ex) ex.innerHTML = (data || []).length ? (data || []).map((x) => '<div class="ny-ex"><span><b>' + esc(x.module) + "</b> · " + esc(x.kind) + '</span><span class="hint">' + esc(F.niceDate(x.due_date)) + "</span></div>").join("") : '<p class="hint">No tests or exams saved for ' + h.year + ".</p>";
  }
  async function drawModule(chips) {
    const r = hist.rows.find((x) => x.id === hist.open); if (!r) { hist.open = null; return drawYears(); }
    $("yrBody").innerHTML = chips + '<button type="button" class="link" data-yr-back>← All of ' + hist.year + "</button>" +
      '<div class="card flat"><div class="between"><span><b class="ny-code">' + esc(r.code) + '</b><br><span class="hint">' + esc([r.name, SEM[r.semester]].filter(Boolean).join(" · ")) + "</span></span>" +
      '<label class="ny-finbox">Final mark<input type="number" inputmode="decimal" min="0" max="100" id="yrFinal" value="' + (r.final_mark == null ? "" : +r.final_mark) + '" placeholder="–"><span>%</span></label></div>' + (r.so_far ? '<span class="hint">Worked out from the marks you had then. Change it when your results come out.</span>' : "") + "</div>" +
      '<div class="card flat"><h3>Marks book</h3><div id="yrMarks"><p class="hint">Loading…</p></div></div><div class="card flat"><h3>Tests &amp; exams</h3><div id="yrTests"><p class="hint">Loading…</p></div></div>';
    const [g, a] = await Promise.all([
      F.sb.from("grade_items").select("*").eq("module_code", r.code).eq("year", hist.year).order("position"),
      F.sb.from("assessments").select("*").eq("module", r.code).gte("due_date", hist.year + "-01-01").lte("due_date", hist.year + "-12-31").order("due_date")
    ]);
    const items = g.data || [], top = items.filter((x) => !x.group_id);
    if ($("yrMarks")) $("yrMarks").innerHTML = top.length ? top.map((x) => {
      let m = x.mark;
      if (x.is_group) { const ks = items.filter((k) => k.group_id === x.id && k.mark != null).map((k) => +k.mark).sort((p, q) => q - p).slice(0, x.best_n || 99); m = ks.length ? r1(ks.reduce((p, q) => p + q, 0) / ks.length) : null; }
      return '<div class="ny-ex"><span>' + esc(x.name) + ' <span class="hint">· ' + (x.weight == null ? "–" : +x.weight) + '%</span></span><b>' + (m == null ? "–" : +m + "%") + "</b></div>";
    }).join("") : '<p class="hint">No marks book for ' + esc(r.code) + " in " + hist.year + ".</p>";
    if ($("yrTests")) $("yrTests").innerHTML = (a.data || []).length ? a.data.map((x) => '<div class="ny-ex"><span>' + esc(x.kind) + '</span><span class="hint">' + esc(F.niceDate(x.due_date)) + "</span></div>").join("") : '<p class="hint">None saved.</p>';
  }
  $("yrBody").addEventListener("click", (e) => {
    const y = e.target.closest("[data-yr]"); if (y) { hist.year = +y.dataset.yr; hist.open = null; drawYears(); return; }
    if (e.target.closest("[data-yr-now]")) { $("yrSheet").close(); F.go("dash"); return; }
    const t = e.target.closest("[data-yr-tab]"); if (t) { hist.tab = t.dataset.yrTab; drawYears(); return; }
    const o = e.target.closest("[data-yr-open]"); if (o) { hist.open = o.dataset.yrOpen; drawYears(); return; }
    if (e.target.closest("[data-yr-back]")) { hist.open = null; drawYears(); return; }
    if (e.target.closest("[data-yr-recap]")) { $("yrSheet").close(); if (F.openRecap) F.openRecap(hist.year); }
  });
  $("yrBody").addEventListener("change", async (e) => {
    if (e.target.id !== "yrFinal") return;
    const r = hist.rows.find((x) => x.id === hist.open), v = e.target.value === "" ? null : Math.max(0, Math.min(100, parseFloat(e.target.value)));
    if (!r || (v != null && !isFinite(v))) return;
    const { error } = await F.sb.from("module_years").update({ final_mark: v, so_far: false }).eq("id", r.id);
    if (error) return F.toast("Couldn't save: " + error.message);
    r.final_mark = v; r.so_far = false;
    const m = (S.oldModules || []).find((x) => F.sameCode(x.code, r.code) && +x.year === hist.year); if (m) F.sb.from("modules").update({ final_mark: v }).eq("id", m.id).then(() => {}, () => {});
    F.toast("Final mark saved ✓");
  });

  /* ---------- Profile › School years ---------- */
  function renderProfile() {
    if (!$("nyStatus")) return;
    const Y = F.activeYear(), p = S.profile || {}, recent = p.study_year_at && Date.now() - new Date(p.study_year_at).getTime() < 14 * 864e5;
    $("nyStatus").textContent = "This year: " + Y + ". Finished years are kept as history.";
    $("nyStartBtn").textContent = "Start " + (Y + 1);
    $("nyUndo").hidden = !recent; $("nyUndo").textContent = "Undo: go back to " + (Y - 1);
  }
  F.on("view:profile", renderProfile);
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-ny-start]")) { if ($("yrSheet").open) $("yrSheet").close(); openWizard(); return; }
    if (e.target.closest("[data-ny-later]")) { const d = new Date(); d.setDate(d.getDate() + 7); write("funi.nyLater", F.isoOf(d)); render(); return; }
    if (e.target.closest("[data-yr-open-sheet]")) openYears();
  });
  $("nyUndo").onclick = undo;
})();
