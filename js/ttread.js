/* "Add from a photo or text": modules, tests and exams from a timetable.
   A photo or screenshot of your exam timetable, a PDF or Word file, or text you paste (e.g. from Ulwazi
   or a WhatsApp message). Funi finds the module codes, dates, times and venues, and you check them.
   Reading happens on your phone (marksread.js does the reading). */
(() => {
  const G = typeof window !== "undefined" ? window : globalThis, F = G.Funi || (G.Funi = {});
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const NOT_CODES = new Set(["JUNE", "JULY", "YEAR", "WEEK", "TERM", "UNIT", "DATE", "TIME", "FROM", "ROOM", "PAGE", "TEST", "EXAM", "HALL", "SEMS", "TUTS", "QUIZ", "LABS", "MARK", "BEST", "SEPT", "NOVE", "TOTAL", "DUE", "PART", "WITS", "FROM", "UNTIL", "VENUE", "LEVEL", "BLOCK", "CLASS", "GROUP"]);
  const CODE = /\b([A-Za-z]{4})\s?(\d{4})([A-Za-z]?)\b/g;
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => y + "-" + pad(m) + "-" + pad(d);
  const valid = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d; };

  function codesIn(line) {
    const out = [];
    for (const m of line.matchAll(CODE)) {
      const L = m[1].toUpperCase();
      if (NOT_CODES.has(L) || MONTHS.includes(L.slice(0, 3).toLowerCase())) continue;
      if (!/[A-Z]{4}/.test(m[1]) && !/[a-z]{4}/.test(m[1])) continue; // "Room" mixed case is a word, not a code
      out.push({ code: L + m[2] + m[3].toUpperCase(), at: m.index, end: m.index + m[0].length });
    }
    return out;
  }
  // first date in a line, as yyyy-mm-dd. Dates without a year get the next one coming (or the year you're planning)
  function dateIn(line, opts) {
    const today = opts.today || new Date().toLocaleDateString("en-CA"), baseY = opts.year || +today.slice(0, 4);
    const fix = (y, m, d) => {
      if (y == null) { y = baseY; if (!opts.year && iso(y, m, d) < today) y++; }
      if (y < 100) y += 2000;
      return valid(y, m, d) ? iso(y, m, d) : null;
    };
    let m = line.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (m) return { date: fix(+m[1], +m[2], +m[3]), at: m.index, end: m.index + m[0].length };
    m = line.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/); // South Africa: day/month/year
    if (m) return { date: fix(+m[3], +m[2], +m[1]), at: m.index, end: m.index + m[0].length };
    const mon = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
    m = line.match(new RegExp("\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?" + mon + "(?:,?\\s+(20\\d{2}))?\\b", "i"));
    if (m) return { date: fix(m[3] ? +m[3] : null, MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]), at: m.index, end: m.index + m[0].length };
    m = line.match(new RegExp("\\b" + mon + "\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(20\\d{2}))?\\b", "i"));
    if (m) return { date: fix(m[3] ? +m[3] : null, MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]), at: m.index, end: m.index + m[0].length };
    return null;
  }
  function timesIn(line) {
    const out = [];
    for (const m of line.matchAll(/\b([01]?\d|2[0-3])\s?[:hH]\s?([0-5]\d)\b(?:\s*(am|pm))?/g)) {
      let h = +m[1]; if (m[3] && /pm/i.test(m[3]) && h < 12) h += 12; if (m[3] && /am/i.test(m[3]) && h === 12) h = 0;
      out.push(pad(h) + ":" + m[2]);
    }
    if (!out.length) for (const m of line.matchAll(/\b(1[0-2]|[1-9])\s?(am|pm)\b/gi)) { let h = +m[1]; if (/pm/i.test(m[2]) && h < 12) h += 12; out.push(pad(h) + ":00"); }
    return out.slice(0, 2);
  }
  function venueIn(line) {
    let m = line.match(/\b(?:venue|room|location|where)\s*[:\-]\s*([^,;|\t]{2,50})/i);
    if (m) return m[1].trim();
    m = line.match(/\b((?:[A-Z][\w']*\s){0,3}(?:Hall|Stadium|Theatre|Auditorium|Centre|Center|Building|Lab|LT|WSS|FNB|OLS|Chamber of Mines)(?:\s?\d{1,3}[A-Z]?)?)(?![\w:])/);
    return m ? m[1].trim().replace(/^(?:in|at)\s+/i, "") : null;
  }
  function parse(text, opts) {
    opts = opts || {};
    const raw = String(text || "").replace(/\r/g, "").replace(/[–—]/g, "-").replace(/\u00a0/g, " ");
    const lines = raw.split(/\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const examDoc = /exam(?:ination)?s?\s+(?:timetable|schedule)|final exam/i.test(raw);
    const mods = new Map(), items = [];
    let pend = null; // a module code waiting for its date on the next line(s)
    lines.forEach((line, i) => {
      // "tut test 3 march 18": the 3 belongs to the tut test, not the date
      const cs = codesIn(line), dt = dateIn(line.replace(/\b(?:tut(?:orial)?s?\s*tests?|tests?|quiz(?:zes)?|assignments?|labs?|tut(?:orial)?s?)\s*(?:no\.?\s*|#\s*)?\d{1,2}(?!\s*(?:st|nd|rd|th)\b)(?![\d:/.h])/gi, " "), opts), k = F.marksKindOf ? F.marksKindOf(line) : null;
      // a name on its own line under the code (tables read from photos)
      if (!cs.length && !dt && pend && i - pend.i === 1 && !k && /^[A-Za-z][A-Za-z &,'-]{3,40}$/.test(line) && !mods.get(pend.code).name) mods.get(pend.code).name = line;
      if (!cs.length && !dt && pend && k && !pend.kind) pend.kind = k;
      cs.forEach((c) => {
        if (!mods.has(c.code)) mods.set(c.code, { code: c.code, name: null });
        // the module's name usually follows its code: "COMS3005A Advanced Analysis of Algorithms 12 June"
        const rest = line.slice(c.end).replace(/^[\s:\-–|]+/, "");
        const stop = rest.search(/\b(?:\d|mon|tue|wed|thu|fri|sat|sun|exam|test|tut|quiz|assignment|venue|room|lab\b)/i);
        const nm = (stop < 0 ? rest : rest.slice(0, stop)).replace(/[\s,;:\-–|(]+$/, "").trim();
        if (nm.length >= 4 && /[a-z]{3}/i.test(nm) && !codesIn(nm).length && !mods.get(c.code).name) mods.get(c.code).name = nm.slice(0, 40);
      });
      const code = cs.length ? cs[0].code : pend && i - pend.i <= 3 ? pend.code : null;
      if (cs.length && !dt) { pend = { code: cs[0].code, i, kind: k }; return; }
      if (!dt || !dt.date || !code) return;
      let times = timesIn(line);
      if (!times.length && lines[i + 1] && !codesIn(lines[i + 1]).length && !dateIn(lines[i + 1], opts)) times = timesIn(lines[i + 1]);
      const kind = (k && k.kind) || (pend && pend.code === code && pend.kind && pend.kind.kind) || (examDoc ? "Exam" : "Test");
      items.push({ module: code, kind, due_date: dt.date, start_time: times[0] || null, end_time: times[1] || null, venue: venueIn(line) || [1, 2].map((j) => lines[i + j]).filter((l) => l && !codesIn(l).length && !dateIn(l, opts)).map(venueIn).find(Boolean) || null });
      pend = null;
    });
    // the same test twice (e.g. once in a heading): keep one
    const seen = new Set(), out = items.filter((x) => { const k = x.module + x.kind + x.due_date; if (seen.has(k)) return false; seen.add(k); return true; });
    return { modules: [...mods.values()], items: out };
  }
  F.parseSchedule = parse;
  if (typeof module !== "undefined") module.exports = { parse };
  if (!F.$) return;

  /* =====================================================================
     The sheet
     ===================================================================== */
  const $ = F.$, esc = F.esc, S = F.s;
  const KINDS = ["Exam", "Test", "Tutorial test", "Assignment", "Quiz", "Tutorial", "Lab / practical", "Project"];
  const SEMS = [["", "Semester?"], ["S1", "Semester 1"], ["S2", "Semester 2"], ["Year", "Whole year"]];
  let found = null, mode = null; // mode: { year, onDone(selection) } when used from "Start 2027"
  F.openTimetableRead = (opts) => {
    mode = opts || null;
    $("ttTitle").textContent = mode && mode.year ? "Your " + mode.year + " modules and tests" : "Add from a photo or text";
    $("ttStart").hidden = false; $("ttReview").hidden = true; $("ttAdd").hidden = true; $("ttStatus").textContent = ""; $("ttPaste").value = ""; $("ttFile").value = "";
    F.showError("ttError", ""); $("ttSheet").showModal();
  };
  async function run(getText) {
    F.showError("ttError", ""); $("ttStatus").textContent = "Reading…"; $("ttStart").classList.add("busy");
    let text = "";
    try { text = await getText((s) => { $("ttStatus").textContent = s; }); }
    catch (e) { $("ttStart").classList.remove("busy"); $("ttStatus").textContent = ""; return F.showError("ttError", e.message || String(e)); }
    $("ttStart").classList.remove("busy"); $("ttStatus").textContent = "";
    found = parse(text, { year: mode && mode.year });
    if (!found.modules.length && !found.items.length) return F.showError("ttError", "Funi couldn't find module codes (like COMS3005A) or dates in this. Try a clearer photo of just the timetable, or paste the text.");
    review();
  }
  $("ttFile").addEventListener("change", () => { const f = $("ttFile").files[0]; if (f) run((p) => F.readAnyFile(f, p)); });
  $("ttPasteGo").onclick = () => { const t = $("ttPaste").value; if (!t.trim()) return F.showError("ttError", "Paste the text first."); run(async () => t); };
  F.timetableReadFile = (f) => run((p) => F.readAnyFile(f, p));

  const haveMod = (c) => (mode && mode.have ? mode.have(c) : (S.modules || []).some((m) => F.sameCode(m.code, c)));
  const haveItem = (x) => (S.items || []).some((y) => F.sameCode(y.module, x.module) && y.kind === x.kind && y.due_date === x.due_date);
  function review() {
    const semOpt = (v) => SEMS.map(([k, t]) => '<option value="' + k + '"' + (k === (v || "") ? " selected" : "") + ">" + t + "</option>").join("");
    const kindOpt = (v) => KINDS.map((t) => "<option" + (t === v ? " selected" : "") + ">" + esc(t) + "</option>").join("");
    const mh = found.modules.map((m, i) => {
      const have = haveMod(m.code);
      return '<div class="mr-row' + (have ? " dup" : "") + '" data-tm="' + i + '"><label class="mr-top"><input type="checkbox" data-tt-on' + (have ? " disabled" : " checked") + "> <b>" + esc(m.code) + "</b>" + (have ? ' <span class="hint">already in your modules</span>' : "") + "</label>" +
        (have ? "" : '<div class="mr-grid"><label>Name (optional)<input data-tt-name maxlength="40" value="' + esc(m.name || "") + '"></label>' + (F.hasYears ? "<label>Semester<select data-tt-sem>" + semOpt("") + "</select></label>" : "") + "</div>") + "</div>";
    }).join("");
    const ih = found.items.map((x, i) => {
      const dup = haveItem(x);
      return '<div class="mr-row' + (dup ? " dup" : "") + '" data-ti="' + i + '"><label class="mr-top"><input type="checkbox" data-tt-on' + (dup ? " disabled" : " checked") + "> <b>" + esc(x.module) + " · " + esc(x.kind) + "</b>" + (dup ? ' <span class="hint">already added</span>' : "") + "</label>" +
        (dup ? "" : '<div class="mr-grid"><label>Module<input data-tt-mod maxlength="20" value="' + esc(x.module) + '"></label><label>What is it?<select data-tt-kind>' + kindOpt(x.kind) + "</select></label>" +
          '<label>Date<input data-tt-date type="date" value="' + esc(x.due_date) + '"></label><label>Venue<input data-tt-venue maxlength="80" value="' + esc(x.venue || "") + '" placeholder="Optional"></label>' +
          '<label>Starts<input data-tt-start type="time" value="' + esc(x.start_time || "") + '"></label><label>Ends<input data-tt-end type="time" value="' + esc(x.end_time || "") + '"></label></div>') + "</div>";
    }).join("");
    $("ttList").innerHTML = (found.modules.length ? "<h3>Modules</h3>" + mh : "") + (found.items.length ? "<h3>Tests &amp; exams</h3>" + ih : '<p class="hint">No dates found, so no tests or exams. You can add them later.</p>');
    const nm = found.modules.filter((m) => !haveMod(m.code)).length, ni = found.items.filter((x) => !haveItem(x)).length;
    $("ttFound").textContent = "Funi found " + nm + " new module" + (nm === 1 ? "" : "s") + " and " + ni + " test" + (ni === 1 ? "" : "s") + " or exam" + (ni === 1 ? "" : "s") + ". Check them (photos can be misread), untick anything wrong, then tap Add.";
    $("ttStart").hidden = true; $("ttReview").hidden = false; $("ttAdd").hidden = false; $("ttAdd").disabled = false;
  }
  $("ttAgain").onclick = () => { $("ttStart").hidden = false; $("ttReview").hidden = true; $("ttAdd").hidden = true; $("ttFile").value = ""; F.showError("ttError", ""); };
  $("ttAdd").onclick = async () => {
    F.showError("ttError", "");
    const v = (el, s) => { const x = el.querySelector(s); return x ? x.value.trim() : ""; };
    const mods = [], items = [];
    $("ttList").querySelectorAll("[data-tm]").forEach((el) => { const on = el.querySelector("[data-tt-on]"); if (!on.checked || on.disabled) return; mods.push({ code: found.modules[+el.dataset.tm].code, name: v(el, "[data-tt-name]") || null, semester: v(el, "[data-tt-sem]") || null }); });
    for (const el of $("ttList").querySelectorAll("[data-ti]")) {
      const on = el.querySelector("[data-tt-on]"); if (!on.checked || on.disabled) continue;
      const x = { module: v(el, "[data-tt-mod]").toUpperCase(), kind: v(el, "[data-tt-kind]"), due_date: v(el, "[data-tt-date]"), start_time: v(el, "[data-tt-start]") || null, end_time: v(el, "[data-tt-end]") || null, venue: v(el, "[data-tt-venue]") || null };
      if (!x.module || !x.due_date) return F.showError("ttError", "Each test needs a module and a date (or untick it).");
      if (x.start_time && x.end_time && x.end_time <= x.start_time) return F.showError("ttError", x.module + ": it must end after it starts.");
      items.push(x);
    }
    if (!mods.length && !items.length) return F.showError("ttError", "Tick at least one thing to add.");
    if (mode && mode.onDone) { mode.onDone({ modules: mods, items }); $("ttSheet").close(); return; }
    $("ttAdd").disabled = true;
    const r = await F.addFromTimetable(mods, items);
    $("ttAdd").disabled = false;
    if (r.error) return F.showError("ttError", "Couldn't add: " + r.error);
    $("ttSheet").close();
    F.toast("Added " + [r.mods ? r.mods + " module" + (r.mods === 1 ? "" : "s") : "", r.items ? r.items + " test" + (r.items === 1 ? "" : "s") + "/exam" + (r.items === 1 ? "" : "s") : ""].filter(Boolean).join(" and ") + ". Funi is counting down ⏳", { long: true });
  };
  document.addEventListener("click", (e) => { if (e.target.closest("[data-tt-open]")) F.openTimetableRead(); });
})();
