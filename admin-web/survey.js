// admin-web/survey.js
// The Survey page: an analysis of every answer, each tester's own answers, and the CSV download.
import { SURVEY_SECTIONS, SURVEY_QUESTIONS } from "./survey-questions.js";
import { el, button, tag, row, fill, card, segmented, when, entries } from "./ui.js";

// ---------- numbers (no page code, so they can be tested on their own) ----------
const AGREE = ["Strongly disagree", "Disagree", "Neutral", "Agree", "Strongly agree"];
const NOT_TRIED = "Didn't try";
const OTHER_PREFIX = "Other: ";

const sum = (list) => list.reduce((a, b) => a + b, 0);
const answersTo = (list, id) =>
  list.map(([, r]) => ({ name: r.name || "Unnamed", value: r.answers?.[id] }))
    .filter((a) => a.value !== undefined && a.value !== null && a.value !== "");

// one grid statement: how many picked each level, the average from 1 to 5, and who didn't try it
export function statementStats(list, q, index) {
  const picked = answersTo(list, q.id).map((a) => a.value[`r${index}`]).filter(Boolean);
  const counts = AGREE.map((level) => picked.filter((p) => p === level).length);
  const n = sum(counts);
  return {
    title: q.rows[index],
    counts,
    n,
    notTried: picked.filter((p) => p === NOT_TRIED).length,
    average: n ? sum(counts.map((c, i) => c * (i + 1))) / n : null,
  };
}

// single and multiple choice: a count per choice, with typed "Other" answers kept as text
export function choiceStats(list, q) {
  const given = answersTo(list, q.id);
  const counts = new Map(q.choices.map((c) => [c, 0]));
  const others = [];
  for (const { name, value } of given) {
    for (const v of typeof value === "object" ? Object.values(value) : [value]) {
      if (counts.has(v)) counts.set(v, counts.get(v) + 1);
      else others.push({ name, value: String(v).startsWith(OTHER_PREFIX) ? v.slice(OTHER_PREFIX.length) : String(v) });
    }
  }
  const choices = [...counts].map(([label, count]) => ({ label, count }));
  if (q.other || others.length) choices.push({ label: "Other", count: others.length });
  return { n: given.length, choices, others };
}

export function scaleStats(list, q) {
  const values = answersTo(list, q.id).map((a) => a.value).filter((v) => typeof v === "number");
  const choices = [];
  for (let v = q.min; v <= q.max; v++) choices.push({ label: String(v), count: values.filter((x) => x === v).length });
  return { n: values.length, choices, average: values.length ? sum(values) / values.length : null };
}

const question = (id) => SURVEY_QUESTIONS.find((q) => q.id === id);
const percent = (count, n) => (n ? Math.round((count / n) * 100) : 0);
const one = (number) => (number === null ? "–" : number.toFixed(1));
const people = (n) => `${n} ${n === 1 ? "tester" : "testers"}`;

const allStatements = (list) =>
  SURVEY_QUESTIONS.filter((q) => q.type === "grid").flatMap((q) =>
    q.rows.map((_, i) => ({ ...statementStats(list, q, i), section: sectionOf(q) })));
const sectionOf = (q) => SURVEY_SECTIONS.find((s) => s.items.includes(q)).title;

// ---------- CSV ----------
// "storeClient" is how Expo reports Expo Go
const runtimeLabel = (r) => (r === "storeClient" ? "Expo Go" : r ? "installed app" : "");

const readable = (a) =>
  Array.isArray(a) ? a.join("; ") : a && typeof a === "object" ? Object.values(a).join("; ") : a;

export function surveyCsv(list) {
  const head = ["Name", "User ID", "Sent", "Device", "App version", "Installed as", "Survey version"];
  const cols = [];
  for (const q of SURVEY_QUESTIONS) {
    if (q.rows) q.rows.forEach((r, i) => cols.push([`${q.id} ${q.title}: ${r}`, (a) => a?.[q.id]?.[`r${i}`]]));
    else cols.push([`${q.id} ${q.title}`, (a) => readable(a?.[q.id])]);
  }
  const cell = (v) => {
    const t = v === undefined || v === null ? "" : String(v);
    // a leading = + - @ would run as a formula in a spreadsheet
    const safe = /^[=+\-@]/.test(t) ? `'${t}` : t;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = list.map(([uid, r]) => [
    r.name, uid, r.updatedAt ? new Date(r.updatedAt).toISOString() : "", r.device, r.appVersion,
    runtimeLabel(r.runtime), r.surveyVersion, ...cols.map(([, get]) => get(r.answers)),
  ]);
  return [[...head, ...cols.map(([h]) => h)], ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

function downloadCsv(list) {
  const blob = new Blob(["\ufeff" + surveyCsv(list)], { type: "text/csv;charset=utf-8" });
  const a = el("a", { href: URL.createObjectURL(blob), download: `match-up-survey-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------- charts ----------
const table = (head, rows) =>
  el("div", { className: "table-wrap" },
    el("table", {},
      el("thead", {}, el("tr", {}, ...head.map((h) => el("th", { scope: "col", textContent: h })))),
      el("tbody", {}, ...rows.map((cells) =>
        el("tr", {}, ...cells.map((c, i) => el(i ? "td" : "th", { textContent: String(c), scope: i ? undefined : "row" })))))));

// bars for counts; the number is always written beside the bar
function bars({ choices, n }, asTable) {
  if (asTable) return table(["Answer", "Testers", "Share"], choices.map((c) => [c.label, c.count, `${percent(c.count, n)}%`]));
  return el("div", { className: "bars" },
    ...choices.map((c) => {
      const tip = `${c.label}: ${c.count} of ${people(n)} (${percent(c.count, n)}%)`;
      return el("div", { className: "bar-row", "data-tip": tip },
        el("span", { className: "bar-label", textContent: c.label }),
        el("span", { className: "bar-track" },
          c.count > 0 && el("span", { className: "bar", style: `width:${(c.count / n) * 100}%` })),
        el("span", { className: "bar-value" }, String(c.count), el("small", { textContent: ` ${percent(c.count, n)}%` })));
    }));
}

const legend = () =>
  el("div", { className: "legend" },
    ...AGREE.map((level, i) => el("span", {}, el("i", { className: `level l${i}` }), level)));

// agree / disagree statements: disagree to the left of the middle line, agree to the right
function statements(stats, asTable) {
  if (asTable) {
    return table(["Statement", ...AGREE, NOT_TRIED, "Average"],
      stats.map((s) => [s.title, ...s.counts, s.notTried, one(s.average)]));
  }
  return el("div", { className: "statements" },
    ...stats.map((s) => {
      const share = s.counts.map((c) => (s.n ? (c / s.n) * 50 : 0));
      const start = 50 - share[0] - share[1] - share[2] / 2;
      const spoken = `${s.title}. Average ${one(s.average)} out of 5 from ${people(s.n)}. ` +
        AGREE.map((level, i) => `${level} ${s.counts[i]}`).join(", ") + `, ${NOT_TRIED} ${s.notTried}`;
      return el("div", { className: "statement" },
        el("span", { className: "statement-text", textContent: s.title }),
        s.n
          ? el("span", { className: "diverging", role: "img", tabIndex: 0, "aria-label": spoken, "data-tip": spoken.slice(s.title.length + 2) },
              el("span", { className: "diverging-bar", style: `left:${start}%;width:${sum(share)}%` },
                ...s.counts.map((c, i) => c > 0 && el("span", {
                  className: `level l${i}`,
                  style: `flex:${c}`,
                  "data-tip": `${AGREE[i]}: ${c} of ${people(s.n)} (${percent(c, s.n)}%)`,
                }))))
          : el("span", { className: "meta", textContent: s.notTried ? "Nobody tried this yet" : "No answers yet" }),
        el("span", { className: "statement-score" },
          el("b", { textContent: one(s.average) }),
          el("small", { textContent: s.notTried ? `${s.n} rated, ${s.notTried} didn't try` : `${s.n} rated` })));
    }));
}

const quotes = (list) =>
  el("ul", { className: "quotes" },
    ...list.map(({ name, value }) => el("li", {}, el("p", { textContent: String(value) }), el("span", { className: "meta", textContent: name }))));

function questionBlock(list, q, asTable) {
  const block = (n, note, ...content) =>
    el("div", { className: "question" },
      el("div", { className: "question-head" },
        el("h3", { textContent: q.title }),
        el("span", { className: "meta", textContent: [note, `${n} ${n === 1 ? "answer" : "answers"}`].filter(Boolean).join(" · ") })),
      ...(n ? content : [el("p", { className: "empty", textContent: "No answers yet." })]));

  if (q.type === "grid") {
    const stats = q.rows.map((_, i) => statementStats(list, q, i));
    return block(answersTo(list, q.id).length, "Average out of 5", !asTable && legend(), statements(stats, asTable));
  }
  if (q.type === "scale") {
    const stats = scaleStats(list, q);
    return block(stats.n, `Average ${one(stats.average)} out of ${q.max}`,
      el("p", { className: "meta", textContent: `${q.min} = ${q.low}, ${q.max} = ${q.high}` }),
      bars(stats, asTable));
  }
  if (q.type === "single" || q.type === "multi") {
    const stats = choiceStats(list, q);
    return block(stats.n, q.type === "multi" ? "Could pick several" : "",
      bars(stats, asTable),
      stats.others.length > 0 && el("p", { className: "meta", textContent: "Other answers" }),
      stats.others.length > 0 && quotes(stats.others));
  }
  const given = answersTo(list, q.id);
  return block(given.length, "", quotes(given));
}

// ---------- analysis ----------
function tiles(list) {
  const average = (id, label) => {
    const s = scaleStats(list, question(id));
    const top = sum(s.choices.slice(-2).map((c) => c.count));
    const max = question(id).max;
    return [label, one(s.average), `/ ${max}`, s.n ? `${top} of ${s.n} gave ${max - 1} or ${max}` : "No answers yet"];
  };
  const share = (id, choice, label, skip) => {
    const s = choiceStats(list, question(id));
    const n = s.n - (s.choices.find((c) => c.label === skip)?.count || 0);
    const count = s.choices.find((c) => c.label === choice).count;
    return [label, n ? `${percent(count, n)}%` : "–", "", n ? `${count} of ${people(n)}${skip ? " who tried" : ""}` : "No answers yet"];
  };
  return el("div", { className: "tiles" },
    ...[
      average("q30", "Easy to use"),
      average("q31", "Satisfied overall"),
      average("q32", "Would recommend"),
      share("q33", "Yes", "Would use after launch"),
      share("q16", "Yes", "Played a match", NOT_TRIED),
      share("q28", "Never", "Had no crashes or errors"),
    ].map(([label, value, unit, note]) =>
      el("div", { className: "tile" },
        el("span", { className: "tile-label", textContent: label }),
        el("span", { className: "tile-value" }, value, unit && el("small", { textContent: ` ${unit}` })),
        el("span", { className: "meta", textContent: note }))));
}

function highlights(list) {
  const all = allStatements(list);
  const rated = all.filter((s) => s.n).sort((a, b) => a.average - b.average || b.n - a.n);
  // with few statements rated, never show the same one as both best and worst
  const size = Math.min(5, Math.floor(rated.length / 2));
  const skipped = all.filter((s) => s.notTried).sort((a, b) => b.notTried - a.notTried).slice(0, 5);
  const ranked = (title, hint, items, value, empty) =>
    card(title, hint,
      items.length
        ? el("ol", { className: "ranked" }, ...items.map((s) =>
            el("li", {},
              el("div", {}, el("span", { textContent: s.title }), el("span", { className: "meta", textContent: s.section })),
              el("b", { textContent: value(s) }))))
        : el("p", { className: "empty", textContent: empty }));
  return el("div", { className: "columns" },
    ranked("Lowest rated", "Look at these first. Average out of 5.", rated.slice(0, size), (s) => one(s.average), "Not enough answers yet."),
    ranked("Highest rated", "What already works well. Average out of 5.", rated.slice(rated.length - size).reverse(), (s) => one(s.average), "Not enough answers yet."),
    ranked("Least tried", "Testers who picked \"Didn't try\".", skipped, (s) => `${s.notTried} of ${s.notTried + s.n}`, "Everything was tried."));
}

function analysis(list, asTable) {
  const slug = (i) => `survey-section-${i}`;
  return [
    list.length < 5 && el("p", { className: "notice", textContent: `Only ${people(list.length)} so far. Treat averages and percentages as early hints until about 5 or more have answered.` }),
    tiles(list),
    highlights(list),
    el("nav", { className: "jump", "aria-label": "Survey sections" },
      ...SURVEY_SECTIONS.map((s, i) => button(s.title, "quiet", () => document.getElementById(slug(i)).scrollIntoView({ behavior: "smooth" })))),
    ...SURVEY_SECTIONS.map((s, i) => {
      const section = card(s.title, "", ...s.items.map((q) => questionBlock(list, q, asTable)));
      section.id = slug(i);
      return section;
    }),
  ].filter(Boolean);
}

// ---------- each tester's answers ----------
function responses(list, onDelete) {
  const box = el("div");
  const answersOf = (answers = {}) =>
    SURVEY_SECTIONS.map((s) => {
      const lines = s.items.flatMap((q) => {
        const a = answers[q.id];
        if (a === undefined) return [];
        return q.rows ? q.rows.flatMap((r, i) => (a[`r${i}`] ? [[r, a[`r${i}`]]] : [])) : [[q.title, readable(a)]];
      });
      return lines.length > 0 && el("div", { className: "answers" },
        el("h3", { textContent: s.title }),
        el("dl", {}, ...lines.map(([t, a]) => el("div", {}, el("dt", { textContent: t }), el("dd", { textContent: String(a) })))));
    });
  fill(box, list.map(([uid, r]) => {
    const item = row(
      [r.name || "Unnamed", r.surveyVersion && tag(`Survey ${r.surveyVersion}`)],
      [[when(r.updatedAt), r.device, r.appVersion && `v${r.appVersion}`, runtimeLabel(r.runtime)].filter(Boolean).join(" · ")],
      [button("Delete", "danger", (b) => onDelete(b, uid))]);
    item.append(el("details", {}, el("summary", { textContent: "Show answers" }), ...answersOf(r.answers)));
    return item;
  }), "No survey answers yet.");
  return [card("", "", box)];
}

// ---------- page ----------
export function surveyPage(view, getResponses, onDelete) {
  const tools = el("div", { className: "toolbar" });
  const body = el("div");
  view.append(tools, body);
  let show = "analysis";
  let phone = "all";
  let asTable = false;
  let drawn;

  function draw() {
    drawn = getResponses();
    const all = entries(drawn).sort(([, a], [, b]) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const on = (os) => all.filter(([, r]) => String(r.device || "").startsWith(os));
    const list = phone === "all" ? all : on(phone);
    const pick = (change) => (value) => { change(value); draw(); };

    tools.replaceChildren(
      segmented("View", [["analysis", "Analysis"], ["responses", "Responses", all.length]], show, pick((v) => (show = v))),
      segmented("Phone", [["all", "All phones"], ["android", "Android", on("android").length], ["ios", "iPhone", on("ios").length]], phone, pick((v) => (phone = v))),
      ...(show === "analysis" ? [segmented("Display", [[false, "Charts"], [true, "Tables"]], asTable, pick((v) => (asTable = v)))] : []),
      el("span", { className: "spacer" }),
      button("Download CSV", "primary", () => downloadCsv(all)));

    if (!list.length) {
      body.replaceChildren(card("", "", el("p", { className: "empty", textContent: all.length ? "No answers from this type of phone yet." : "No survey answers yet. They appear here as soon as a tester sends the survey." })));
    } else body.replaceChildren(...(show === "analysis" ? analysis(list, asTable) : responses(list, onDelete)));
  }

  // other live data also refreshes the page; only redraw for survey changes, so open answers stay open
  return () => { if (getResponses() !== drawn || !tools.childElementCount) draw(); };
}
