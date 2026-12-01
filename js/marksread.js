/* Marks book › "Fill in from a photo or file".
   Too lazy to type your weightings or marks? Give Funi a photo, screenshot, PDF or Word file of your
   course outline or marks page (or paste the text). Funi reads it on your phone (nothing is uploaded),
   finds tests, tuts, assignments and the exam with their weights and marks, and shows you what it found.
   Nothing is saved until you check it and tap Save. */
(() => {
  const G = typeof window !== "undefined" ? window : globalThis, F = G.Funi || (G.Funi = {});
  const TYPES = ["Test", "Exam", "Tutorial test", "Assignment", "Quiz", "Tutorial", "Lab / practical", "Project"];
  const SETS = ["Tutorial", "Tutorial test", "Quiz", "Assignment", "Lab / practical"];
  const PLURAL = { "Tutorial": "Tuts", "Tutorial test": "Tut tests", "Quiz": "Quizzes", "Assignment": "Assignments", "Lab / practical": "Labs" };

  /* =====================================================================
     1. Understanding the text (no internet, no AI: patterns a course outline or marks page uses)
     ===================================================================== */
  const KINDS = [
    [/\b(?:final\s+)?exam(?:ination)?s?\b/i, "Exam", "Exam"],
    [/\btut(?:orial)?s?[\s-]*tests?(?=\b|\d)/i, "Tutorial test", "Tut test"],
    [/\b(?:class|semester|sem|term|mid-?term|main|block)?\s*tests?(?=\b|\d)/i, "Test", "Test"],
    [/\bquiz(?:zes)?\b/i, "Quiz", "Quiz"],
    [/\b(?:assignments?|homeworks?|hw)(?=\b|\d)/i, "Assignment", "Assignment"],
    [/\b(?:labs?|practicals?|pracs?)(?=\b|\d)/i, "Lab / practical", "Lab"],
    [/\b(?:projects?|presentations?|orals?)\b/i, "Project", "Project"],
    [/\btut(?:orial)?s?(?=\b|\d)/i, "Tutorial", "Tut"]
  ];
  const num = (s) => parseFloat(String(s).replace(",", "."));
  const r1 = (n) => Math.round(n * 10) / 10;
  // "Tut 3", "tutorial3", "Test 1" all become the same key
  function norm(name) {
    return String(name || "").toLowerCase()
      .replace(/tutorials?|tuts?\b/g, "tut").replace(/examinations?|exams?/g, "exam").replace(/assignments?/g, "assignment")
      .replace(/practicals?|pracs?|labs?/g, "lab").replace(/quizzes|quiz/g, "quiz").replace(/tests?/g, "test")
      .replace(/\b(final|class|semester|sem|term|main|block)\b/g, "").replace(/[^a-z0-9]/g, "");
  }
  F.marksNorm = norm;

  function kindOf(line) {
    for (const [re, kind, short] of KINDS) {
      const m = line.match(re);
      if (!m) continue;
      // "exam entry", "exam subminimum" and "test dates" are rules or noise, not something that counts
      const after = line.slice(m.index + m[0].length);
      const n = after.match(/^\s*(?:no\.?\s*|#\s*)?(\d{1,2}(?![\d.,]*\s*%)|(?:iv|v|i{1,3})\b|[a-d]\b(?!\s*\d))/i);
      let name = short + (n ? " " + n[1].toUpperCase() : "");
      if (kind === "Exam") name = /final/i.test(m[0]) ? "Final exam" : "Exam";
      if (kind === "Test" && /mid-?term/i.test(m[0])) name = "Midterm test";
      return { kind, name, numbered: !!n, at: m.index };
    }
    return null;
  }

  function parse(text) {
    const raw = String(text || "").replace(/\r/g, "").replace(/[–—]/g, "-").replace(/ /g, " ");
    const lines = raw.split(/\n|;|•|·/).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 1);
    const outlineDoc = /weight|contribut|assessment\s+(?:breakdown|structure|plan|criteria)|of (?:the )?final|course outline|final mark is made|mark composition/i.test(raw);
    const fracCount = (raw.match(/\d\s*(?:\/|out of)\s*\d/gi) || []).length;
    const marksDoc = !outlineDoc && (fracCount >= 2 || /\b(?:grade|your mark|results?|score|percentage)\b/i.test(raw));
    // a table with "Test 1  10%  34/50" rows: there the % column is the weight, so a lone % is a weight too
    const mixedDoc = lines.some((l) => /\d\s*%/.test(l) && /\d\s*(?:\/|out of)\s*\d/i.test(l));
    const rows = [], rules = {};
    lines.forEach((line) => {
      const pcts = [...line.matchAll(/(\d{1,3}(?:[.,]\d+)?)\s*%/g)].map((m) => num(m[1])).filter((v) => v >= 0 && v <= 100);
      const fracs = [...line.matchAll(/(\d{1,3}(?:[.,]\d+)?)\s*(?:\/|out of)\s*(\d{1,4}(?:[.,]\d+)?)(?!\s*\/\s*\d)/gi)]
        .filter((m) => !/\d\s*\/\s*$/.test(line.slice(0, m.index))) // not a date like 12/03/2026
        .map((m) => [num(m[1]), num(m[2])]).filter(([a, b]) => b > 0 && a <= b);
      // the rules
      if (/\b(?:dp|duly perform|class mark (?:required|needed|of at least)|exam entry|entry requirement)/i.test(line) && pcts.length) { rules.dp = pcts[0]; return; }
      if (/sub-?\s?min/i.test(line) && pcts.length) { rules.sub = pcts[pcts.length - 1]; return; }
      if (/^\s*(?:total|overall|course total|final mark)\b/i.test(line)) return;
      const k = kindOf(line); if (!k) return;
      if (!pcts.length && !fracs.length && !/best\s+\d/i.test(line)) return;
      const row = { kind: k.kind, name: k.name, weight: null, mark: null, numbered: k.numbered, line };
      const weightWord = /weight|worth|contribut|count|of (?:the )?final|towards|\bx\s*\d|×/i.test(line);
      const markWord = /\b(?:got|get|scored?|obtained|my mark|result|achieved)\b/i.test(line);
      const fracPct = fracs.length ? 100 * fracs[0][0] / fracs[0][1] : null;
      if (fracPct != null) {
        row.mark = r1(fracPct);
        const w = pcts.find((v) => Math.abs(v - fracPct) > 0.6); // "34/50 (68%)" is the mark again, not a weight
        if (w != null) row.weight = w;
      } else if (pcts.length >= 2) {
        // "Test 2  15 %  -  0–50  -  0.00 %": no mark yet, the last % is what it adds to your total
        row.weight = pcts[0]; row.mark = pcts.length === 2 && /\s-\s/.test(line) ? null : pcts[1];
      } else if (pcts.length === 1) {
        if (weightWord) row.weight = pcts[0];
        else if (markWord) row.mark = pcts[0];
        else if (outlineDoc || mixedDoc || !marksDoc) row.weight = pcts[0]; else row.mark = pcts[0];
      }
      // sets: "best 4 of 10", "10 tutorials", "tuts x 8"
      const best = line.match(/best\s+(\d{1,2})\s*(?:of|out of|from)?\s*(?:the\s*)?(\d{1,2})?/i);
      const cnt = line.match(/(?:[x×]\s*(\d{1,2})\b)|(?:\b(\d{1,2})\s+(?:tut|tutorial|quiz|quizzes|lab|practical|assignment|homework)s?\b)/i);
      if (SETS.includes(k.kind) && !k.numbered && (best || cnt || (row.weight != null && row.mark == null))) {
        row.set = true; row.name = PLURAL[k.kind];
        row.count = cnt ? +(cnt[1] || cnt[2]) : best && best[2] ? +best[2] : null;
        row.best = best ? +best[1] : null;
        row.mark = null;
      }
      rows.push(row);
    });
    // the same thing twice (e.g. weight on one line, mark on another): join them
    const out = [];
    rows.forEach((r) => {
      const same = out.find((o) => norm(o.name) === norm(r.name) && !!o.set === !!r.set);
      if (!same) { out.push(r); return; }
      if (same.weight == null) same.weight = r.weight;
      if (same.mark == null) same.mark = r.mark;
      ["count", "best"].forEach((k) => { if (same[k] == null) same[k] = r[k]; });
    });
    // numbered tuts / quizzes with marks belong in a set: "Tut 1 7/10, Tut 2 8/10 ..."
    SETS.forEach((kind) => {
      const kids = out.filter((r) => r.kind === kind && !r.set && r.numbered && r.weight == null);
      if (kids.length < 2) return;
      let set = out.find((r) => r.kind === kind && r.set);
      if (!set) { set = { kind, name: PLURAL[kind], set: true, weight: null, count: null, best: null, implicit: true }; out.splice(out.indexOf(kids[0]), 0, set); }
      set.kids = kids.map((k) => ({ name: k.name, mark: k.mark }));
      if (set.count == null || set.count < kids.length) set.count = kids.length;
      kids.forEach((k) => out.splice(out.indexOf(k), 1));
    });
    return { rows: out, rules, outlineDoc, marksDoc };
  }
  F.parseMarks = parse;
  F.marksKindOf = kindOf;
  if (typeof module !== "undefined") module.exports = { parse, norm, kindOf };
  if (!F.$) return; // tests in node stop here

  /* =====================================================================
     2. Reading the file (on the phone)
     ===================================================================== */
  const $ = F.$, esc = F.esc;
  const TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/";
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Couldn't load the reader. Check your internet and try again.")); document.head.appendChild(s); }); }
  async function readImage(file, progress) {
    if (!window.Tesseract) await loadScript(TESS + "tesseract.min.js");
    const worker = await window.Tesseract.createWorker("eng", 1, {
      workerPath: TESS + "worker.min.js",
      corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1",
      langPath: "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int",
      logger: (m) => { if (m.status === "recognizing text") progress("Reading the picture… " + Math.round(m.progress * 100) + "%"); else if (/load/i.test(m.status)) progress("Getting the reader ready (first time takes a bit longer)…"); }
    });
    try { const { data } = await worker.recognize(file); return data.text || ""; } finally { worker.terminate(); }
  }
  async function readPdf(file, progress) {
    const lib = await F.loadPdfJs();
    const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    let out = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 15); i++) {
      progress("Reading page " + i + " of " + pdf.numPages + "…");
      const tc = await (await pdf.getPage(i)).getTextContent();
      // put the words back into lines (same height on the page = same line)
      const rows = [];
      tc.items.forEach((it) => { if (!it.str || !it.str.trim()) return; const y = Math.round(it.transform[5]); let r = rows.find((q) => Math.abs(q.y - y) <= 3); if (!r) rows.push(r = { y, parts: [] }); r.parts.push([it.transform[4], it.str]); });
      rows.sort((a, b) => b.y - a.y).forEach((r) => { out += r.parts.sort((a, b) => a[0] - b[0]).map((p) => p[1]).join(" ") + "\n"; });
    }
    if (out.replace(/\s/g, "").length < 20) throw new Error("This PDF is a scan (a picture of a page). Take a screenshot or photo of it and choose that instead.");
    return out;
  }
  async function readDocx(file) {
    if (!window.fflate) await loadScript("/js/vendor/fflate.min.js");
    const files = window.fflate.unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === "word/document.xml" });
    const xml = files["word/document.xml"]; if (!xml) throw new Error("Couldn't open this Word file.");
    // table rows become one line each, so "Test 1 | 15%" stays together
    return window.fflate.strFromU8(xml).replace(/<\/w:p>(?=(?:\s|<\/w:sdtContent>|<\/w:sdt>)*<\/w:tc>)/g, " ").replace(/<\/w:tc>|<w:tab\/>/g, "  ").replace(/<\/w:tr>|<\/w:p>/g, "\n").replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  }
  async function readFile(file, progress) {
    const n = (file.name || "").toLowerCase(), t = file.type || "";
    if (t.startsWith("image/") || /\.(png|jpe?g|webp|heic|bmp|gif)$/.test(n)) return readImage(file, progress);
    if (t === "application/pdf" || n.endsWith(".pdf")) return readPdf(file, progress);
    if (n.endsWith(".docx")) return readDocx(file);
    if (t.startsWith("text/") || /\.(txt|csv|md)$/.test(n)) return file.text();
    throw new Error("Funi can read photos, screenshots, PDFs and Word (.docx) files. For other files, copy the text and paste it.");
  }

  /* =====================================================================
     3. The sheet: choose → read → check → save
     ===================================================================== */
  let found = null;
  function open() {
    const api = F.mbApi; if (!api || !api.mod()) return;
    $("mrTitle").textContent = "Fill in " + api.mod().code + " for me";
    $("mrStart").hidden = false; $("mrReview").hidden = true; $("mrSave").hidden = true; $("mrStatus").textContent = ""; $("mrPaste").value = "";
    F.showError("mrError", ""); $("mrFile").value = "";
    $("mrSheet").showModal();
  }
  F.openMarksRead = open;
  async function run(getText) {
    F.showError("mrError", ""); $("mrStatus").textContent = "Reading…"; $("mrStart").classList.add("busy");
    let text = "";
    try { text = await getText((s) => { $("mrStatus").textContent = s; }); }
    catch (e) { $("mrStart").classList.remove("busy"); $("mrStatus").textContent = ""; return F.showError("mrError", e.message || String(e)); }
    $("mrStart").classList.remove("busy"); $("mrStatus").textContent = "";
    found = parse(text);
    if (!found.rows.length && found.rules.dp == null && found.rules.sub == null) {
      return F.showError("mrError", "Funi couldn't find tests, tuts or the exam with numbers in this. Try a clearer photo of just the marks or weightings table, or type them in yourself.");
    }
    review();
  }
  $("mrFile").addEventListener("change", () => { const f = $("mrFile").files[0]; if (f) run((p) => readFile(f, p)); });
  $("mrPasteGo").onclick = () => { const t = $("mrPaste").value; if (!t.trim()) return F.showError("mrError", "Paste the text first."); run(async () => t); };
  F.readAnyFile = readFile; // the timetable reader uses it too
  F.marksReadFile = (f) => run((p) => readFile(f, p)); // for tests and drag-and-drop

  // match what was found with what's already in the marks book
  function matchOf(r) {
    const items = F.mbApi.items(), k = norm(r.name);
    if (r.set) return items.find((x) => x.is_group && (norm(x.name) === k || x.kind === r.kind)) || null;
    return items.find((x) => !x.is_group && norm(x.name) === k) || (r.kind === "Exam" ? items.find((x) => !x.is_group && x.kind === "Exam") : null) || null;
  }
  function review() {
    const items = F.mbApi.items();
    const opt = (v) => TYPES.map((t) => "<option" + (t === v ? " selected" : "") + ">" + esc(t) + "</option>").join("");
    const val = (v) => (v == null ? "" : String(v));
    let html = found.rows.map((r, i) => {
      const m = matchOf(r); r.match = m;
      // a set that's already in the marks book keeps its own "how many" and "best" unless the file says otherwise
      if (r.set && m) { const have = items.filter((k) => k.group_id === m.id).length; r.count = r.implicit ? Math.max(have, r.count || 0) : r.count || have; r.best = r.best || m.best_n || r.count; }
      const kidsTxt = r.kids ? r.kids.map((k) => esc(k.name) + (k.mark != null ? ": " + k.mark + "%" : "")).join(", ") : "";
      const kidsWithMarks = r.kids ? r.kids.filter((k) => k.mark != null).length : 0;
      return '<div class="mr-row' + (m ? " upd" : "") + '" data-mr="' + i + '">' +
        '<label class="mr-top"><input type="checkbox" data-mr-on checked> <b>' + (m ? "Update " + esc(m.name) : "Add") + "</b>" + (r.set ? ' <span class="pill lav">a set</span>' : "") + "</label>" +
        (r.set
          ? '<div class="mr-grid"><label>Name<input data-mr-name maxlength="40" value="' + esc(m ? m.name : r.name) + '"></label><label>How many<input data-mr-count type="number" min="1" max="50" value="' + val(r.count || (m ? items.filter((k) => k.group_id === m.id).length : 10)) + '"></label>' +
            '<label>Best how many count<input data-mr-best type="number" min="1" max="50" value="' + val(r.best || r.count || (m ? m.best_n : "")) + '" placeholder="All"></label><label>Together worth (%)<input data-mr-weight type="number" inputmode="decimal" min="0" max="100" value="' + val(r.weight) + '" placeholder="' + (m && m.weight != null ? +m.weight : "e.g. 10") + '"></label></div>' +
            (r.kids ? '<span class="hint">Marks found for ' + kidsWithMarks + ": " + kidsTxt + "</span>" : "")
          : '<div class="mr-grid"><label>Name<input data-mr-name maxlength="60" value="' + esc(m ? m.name : r.name) + '"></label><label>What is it?<select data-mr-kind>' + opt(m ? m.kind : r.kind) + "</select></label>" +
            '<label>Worth (% of final)<input data-mr-weight type="number" inputmode="decimal" min="0" max="100" value="' + val(r.weight) + '" placeholder="' + (m && m.weight != null ? +m.weight : "e.g. 15") + '"></label><label>My mark (%)<input data-mr-mark type="number" inputmode="decimal" min="0" max="100" value="' + val(r.mark) + '" placeholder="' + (m && m.mark != null ? +m.mark : "Not back yet") + '"></label></div>') +
        "</div>";
    }).join("");
    const mod = F.mbApi.mod();
    if (found.rules.dp != null || found.rules.sub != null) {
      html += '<div class="mr-row" data-mr-rules><label class="mr-top"><input type="checkbox" data-mr-on checked> <b>DP and subminimum</b></label><div class="mr-grid">' +
        '<label>DP: class mark needed (%)<input data-mr-dp type="number" min="0" max="100" value="' + val(found.rules.dp) + '" placeholder="' + (mod.dp_min != null ? +mod.dp_min : "–") + '"></label>' +
        '<label>Exam subminimum (%)<input data-mr-sub type="number" min="0" max="100" value="' + val(found.rules.sub) + '" placeholder="' + (mod.subminimum != null ? +mod.subminimum : "–") + '"></label></div></div>';
    }
    const n = found.rows.length;
    $("mrFound").textContent = "Funi found " + n + " thing" + (n === 1 ? "" : "s") + ". Check the numbers (photos can be misread), untick anything wrong, then tap Save.";
    $("mrList").innerHTML = html;
    $("mrStart").hidden = true; $("mrReview").hidden = false; $("mrSave").hidden = false; $("mrSave").disabled = false;
  }
  $("mrAgain").onclick = () => { $("mrStart").hidden = false; $("mrReview").hidden = true; $("mrSave").hidden = true; $("mrFile").value = ""; F.showError("mrError", ""); };

  $("mrSave").onclick = async () => {
    const api = F.mbApi, mod = api.mod(); F.showError("mrError", "");
    const get = (el, sel) => { const x = el.querySelector(sel); return x ? x.value.trim() : ""; };
    const n = (s) => (s === "" ? null : num(s));
    const jobs = [];
    // check everything first, so nothing is half-saved
    for (const el of $("mrList").querySelectorAll(".mr-row")) {
      if (!el.querySelector("[data-mr-on]").checked) continue;
      if (el.hasAttribute("data-mr-rules")) { jobs.push({ rules: { dp: n(get(el, "[data-mr-dp]")), sub: n(get(el, "[data-mr-sub]")) } }); continue; }
      const r = found.rows[+el.dataset.mr], name = get(el, "[data-mr-name]") || r.name, w = n(get(el, "[data-mr-weight]"));
      if (w != null && (w < 0 || w > 100)) return F.showError("mrError", name + ": worth must be 0 to 100%.");
      if (r.set) {
        const count = Math.round(n(get(el, "[data-mr-count]")) || 0), bestIn = n(get(el, "[data-mr-best]")), best = bestIn == null ? count : Math.round(bestIn);
        if (count < 1 || count > 50) return F.showError("mrError", name + ": how many must be 1 to 50.");
        if (best < 1 || best > count) return F.showError("mrError", name + ": best how many must be 1 to " + count + ".");
        if (!r.match && w == null) return F.showError("mrError", "Add how much " + name + " is worth together (look for it on your course outline).");
        jobs.push({ r, set: true, name, count, best, w });
      } else {
        const mk = n(get(el, "[data-mr-mark]")), kind = get(el, "[data-mr-kind]") || r.kind;
        if (mk != null && (mk < 0 || mk > 100)) return F.showError("mrError", name + ": marks are 0 to 100%.");
        if (!r.match && w == null) return F.showError("mrError", "Add how much " + name + " is worth (% of your final mark), or untick it.");
        jobs.push({ r, name, kind, w, mk });
      }
    }
    if (!jobs.length) return F.showError("mrError", "Tick at least one thing to save.");
    $("mrSave").disabled = true;
    let added = 0, updated = 0;
    try {
      for (const j of jobs) {
        if (j.rules) { const patch = {}; if (j.rules.dp != null) patch.dp_min = j.rules.dp; if (j.rules.sub != null) patch.subminimum = j.rules.sub; if (Object.keys(patch).length) { F.saveModule(mod, patch); updated++; } continue; }
        if (j.set) {
          let g = j.r.match;
          if (g) {
            const patch = { name: j.name, best_n: j.best }; if (j.w != null) patch.weight = j.w;
            await api.update(g, patch);
            const have = api.items().filter((k) => k.group_id === g.id).length;
            if (j.count > have) await api.insert(Array.from({ length: j.count - have }, (_, i) => ({ name: j.name.replace(/s$/i, "") + " " + (have + i + 1), kind: g.kind || j.r.kind, group_id: g.id, position: have + i })));
            updated++;
          } else { g = await api.addSet(j.name, j.count, j.best, j.w, api.items().length, j.r.kind); added++; }
          // the marks for each tut
          if (g && j.r.kids) {
            const kids = api.items().filter((k) => k.group_id === g.id).sort((a, b) => a.position - b.position);
            for (const k of j.r.kids) {
              if (k.mark == null) continue;
              const no = (k.name.match(/(\d+)\s*$/) || [])[1], kid = kids.find((x) => norm(x.name) === norm(k.name)) || (no ? kids[+no - 1] : null);
              if (kid) await api.update(kid, { mark: k.mark });
            }
          }
          continue;
        }
        if (j.r.match) { const patch = { name: j.name, kind: j.kind }; if (j.w != null) patch.weight = j.w; if (j.mk != null) patch.mark = j.mk; await api.update(j.r.match, patch); updated++; }
        else { await api.insert([{ kind: j.kind, name: j.name, weight: j.w, mark: j.mk, position: api.items().length }]); added++; }
      }
    } catch (e) { $("mrSave").disabled = false; return F.showError("mrError", "Couldn't save: " + (e.message || e)); }
    $("mrSheet").close(); api.done();
    F.toast((added ? "Added " + added : "") + (added && updated ? ", " : "") + (updated ? "updated " + updated : "") + ". Check the totals look right. 👀", { long: true });
  };
})();
