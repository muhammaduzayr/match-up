// Match-Up admin website. Uses the same Firebase project and logins as the phone app;
// the database rules decide what each account may do, not this page.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";
import {
  getAuth, connectAuthEmulator, setPersistence, browserSessionPersistence,
  signInWithEmailAndPassword, onAuthStateChanged, signOut,
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js";
import {
  getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, push, onValue,
  query, orderByKey, orderByChild, limitToLast,
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-database.js";
import { SURVEY_QUESTIONS } from "./survey-questions.js";

// ?emulator on localhost points at the local test emulators instead of the real project
const emulator = location.hostname === "localhost" && location.search.includes("emulator");

const app = initializeApp(
  emulator
    ? {
        apiKey: "test",
        projectId: "demo-matchup",
        databaseURL: "http://127.0.0.1:9000?ns=demo-matchup-default-rtdb",
      }
    : {
        apiKey: "AIzaSyBmIZptXLBnV9Bz0yqinvbFJNvbOppkCHI",
        authDomain: "match-up-467bd.firebaseapp.com",
        databaseURL: "https://match-up-467bd-default-rtdb.asia-southeast1.firebasedatabase.app",
        projectId: "match-up-467bd",
      }
);
const auth = getAuth(app);
const db = getDatabase(app);
if (emulator) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectDatabaseEmulator(db, "127.0.0.1", 9000);
}

// ---------- small helpers ----------
const $ = (id) => document.getElementById(id);

// Builds elements. Everything users typed goes in as text, never as HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "onClick") node.addEventListener("click", v);
    else if (v !== undefined && v !== null && v !== false) node[k] = v;
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

let toastTimer;
function toast(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 4000);
}

// runs a change, keeping the button disabled and reporting the result
async function act(button, done, change) {
  button.disabled = true;
  try {
    await change();
    toast(done);
  } catch (e) {
    console.error(e);
    toast(
      /permission/i.test(e.message)
        ? "Not allowed. Check that the latest database rules are published."
        : `Something went wrong: ${e.message}`
    );
  } finally {
    button.disabled = false;
  }
}

const button = (label, cls, onClick) => {
  const b = el("button", { type: "button", className: cls, textContent: label });
  b.addEventListener("click", () => onClick(b));
  return b;
};

const row = (title, lines, actions = [], extra) =>
  el("div", { className: "row" },
    extra,
    el("div", { className: "info" },
      el("div", { className: "title" }, ...[].concat(title)),
      ...lines.filter(Boolean).map((t) => el("p", { className: "meta", textContent: t }))
    ),
    el("div", { className: "actions" }, ...actions)
  );

const fill = (box, rows, emptyText) =>
  box.replaceChildren(...(rows.length ? rows : [el("p", { className: "empty", textContent: emptyText })]));

const card = (title, hint, ...children) =>
  el("section", { className: "card" },
    el("h2", { textContent: title }),
    hint && el("p", { className: "hint", textContent: hint }),
    ...children
  );

const when = (t) => (t ? new Date(t).toLocaleString() : "");
const entries = (obj) => Object.entries(obj || {});

// sends the same kind of alert the app shows on its Alerts screen
const notify = (uid, title, body) =>
  uid &&
  set(push(ref(db, `notifications/${uid}`)), {
    type: "system", title, body, createdAt: Date.now(), isRead: false,
  }).catch((e) => console.warn("notify failed", e));

// ---------- live data ----------
let me = null;
let role = null;
let data = {};
let unsubscribers = [];
let currentTab = null;
let refreshView = () => {};

function watch(key, source) {
  unsubscribers.push(
    onValue(
      source,
      (snap) => {
        data[key] = snap.val() || {};
        refreshView();
        drawTabs();
      },
      (e) => {
        console.warn(key, e.message);
        toast(`Can't load ${key}. Check that the latest database rules are published.`);
      }
    )
  );
}

function startWatching() {
  const latest = (path) => query(ref(db, path), orderByKey(), limitToLast(50));
  watch("news", latest("mplUpdates"));
  watch("meta", ref(db, "metaHeroes/current"));
  if (role !== "creator") return;
  watch("orgs", ref(db, "orgDirectory"));
  watch("ownerRequests", ref(db, "ownerRequests"));
  watch("profiles", ref(db, "profiles"));
  watch("banned", ref(db, "bannedUsers"));
  watch("admins", ref(db, "adminRoles"));
  watch("contact", ref(db, "appConfig"));
  watch("feedback", ref(db, "feedback"));
  watch("survey", ref(db, "surveyResponses"));
  watch("screens", query(ref(db, "mlScreenshots"), orderByChild("at"), limitToLast(50)));
  watch("posts", latest("activityPosts"));
  watch("lobbies", ref(db, "matchmaking/posts"));
  watch("scrims", ref(db, "scrims"));
  watch("tournaments", ref(db, "tournaments"));
}

const pendingOrgs = () => entries(data.orgs).filter(([, o]) => o.approved !== true);
const ownerRequests = () => entries(data.ownerRequests);
const nameOf = (uid) => data.profiles?.[uid]?.displayName || "Unnamed user";

// ---------- page: approvals ----------
function approvalsPage(view) {
  const orgBox = el("div");
  const ownerBox = el("div");
  const contact = el("input", { placeholder: "Your in-game name and ID" });
  const saveContact = button("Save", "", (b) =>
    act(b, "Saved. Players will see this.", () => set(ref(db, "appConfig/ownerContact"), contact.value.trim()))
  );

  view.append(
    card("Organisations waiting",
      "Approve only if this person really represents the team. Approved teams can create tournaments.",
      orgBox),
    card("Owner checks",
      "Approve only if the code arrived in-game from the exact ML ID shown.",
      el("div", { className: "form" }, el("label", {}, "Players send their code to", contact), saveContact),
      ownerBox)
  );

  const approveOrg = (b, key, org) =>
    act(b, `${org.name} approved.`, async () => {
      await update(ref(db, `orgDirectory/${key}`), { approved: true });
      await notify(org.ownerUid, "Organisation approved", `${org.name} is now approved.`);
    });

  const removeOrg = (b, key, org) => {
    if (!confirm(`Remove "${org.name}"? This deletes the organisation.`)) return;
    act(b, `${org.name} removed.`, async () => {
      await remove(ref(db, `orgDirectory/${key}`));
      await notify(org.ownerUid, "Organisation not approved", `${org.name} was removed.`);
    });
  };

  const approveOwner = (b, uid, r) =>
    act(b, "Owner approved.", async () => {
      const key = `${r.mlId}_${r.serverId}`;
      const holder = (await get(ref(db, `mlClaims/${key}`))).val();
      const changes = {
        [`mlClaims/${key}`]: { uid, level: "owner", at: Date.now() },
        [`profiles/${uid}/ownerVerified`]: key,
        [`ownerRequests/${uid}`]: null,
      };
      // proof of ownership beats an earlier claim on the same ID
      const loser = holder?.uid && holder.uid !== uid ? holder.uid : null;
      if (loser) {
        for (const f of ["mlVerified", "verifiedMlId", "verifiedServerId", "ownerVerified"]) {
          changes[`profiles/${loser}/${f}`] = null;
        }
      }
      await update(ref(db), changes);
      await notify(uid, "Owner verified", `ML ID ${r.mlId} is now confirmed as yours.`);
      if (loser) await notify(loser, "ML ID badge removed", `Another player proved they own ML ID ${r.mlId}.`);
    });

  const rejectOwner = (b, uid, r) =>
    act(b, "Request rejected.", async () => {
      await remove(ref(db, `ownerRequests/${uid}`));
      await notify(uid, "Owner check not passed", `The code for ML ID ${r.mlId} was not confirmed.`);
    });

  return () => {
    if (document.activeElement !== contact) contact.value = data.contact?.ownerContact || "";
    fill(orgBox,
      pendingOrgs().map(([key, org]) =>
        row(org.name || key,
          [`${org.tag || "No tag"} · ${org.tier || "No tier"}`, `Registered by ${nameOf(org.ownerUid)} ${when(org.createdAt)}`],
          [button("Approve", "primary", (b) => approveOrg(b, key, org)),
           button("Remove", "danger", (b) => removeOrg(b, key, org))])),
      "No organisations waiting.");
    fill(ownerBox,
      ownerRequests().map(([uid, r]) =>
        row([r.name || nameOf(uid), " ", el("span", { className: "code", textContent: r.code })],
          [`ML ID ${r.mlId} (${r.serverId}) · asked ${when(r.createdAt)}`,
           data.screens?.[uid] ? "Their last screenshot is under Verifications." : "No screenshot uploaded yet."],
          [button("Approve", "primary", (b) => approveOwner(b, uid, r)),
           button("Reject", "danger", (b) => rejectOwner(b, uid, r))])),
      "No owner checks waiting.");
  };
}

// ---------- page: users ----------
function usersPage(view) {
  const search = el("input", { type: "search", placeholder: "Search by name, team or ML ID" });
  const box = el("div");
  view.append(card("Users", "Banned users are signed out and can't post or change anything.", search, box));

  const ban = (b, user) => {
    const reason = prompt(`Ban ${user.name}? Type the reason (the user will see it):`);
    if (reason === null) return;
    const text = reason.trim() || "No reason specified";
    act(b, `${user.name} banned.`, async () => {
      await set(ref(db, `bannedUsers/${user.uid}`), { bannedAt: Date.now(), reason: text, bannedBy: me.uid });
      await notify(user.uid, "Account banned", text);
    });
  };

  const unban = (b, user) =>
    act(b, `${user.name} unbanned.`, async () => {
      await remove(ref(db, `bannedUsers/${user.uid}`));
      await notify(user.uid, "Account unbanned", "Your account ban has been removed.");
    });

  function users() {
    const list = new Map();
    for (const [uid, p] of entries(data.profiles)) {
      list.set(uid, { uid, name: p.displayName || "Unnamed user", mlId: p.mlId || "", org: "" });
    }
    // organisation accounts may have no player profile
    for (const [, o] of entries(data.orgs)) {
      if (!o.ownerUid) continue;
      const u = list.get(o.ownerUid) || { uid: o.ownerUid, name: o.name, mlId: "", org: "" };
      u.org = o.name;
      list.set(o.ownerUid, u);
    }
    return [...list.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }

  function draw() {
    const term = search.value.trim().toLowerCase();
    const found = users().filter((u) => !term || `${u.name} ${u.mlId} ${u.org}`.toLowerCase().includes(term));
    fill(box,
      found.slice(0, 100).map((u) => {
        const banned = data.banned?.[u.uid];
        const adminRole = data.admins?.[u.uid]?.role;
        return row(
          [u.name,
           u.org && el("span", { className: "tag", textContent: "ORGANISATION" }),
           adminRole && el("span", { className: "tag", textContent: adminRole === "creator" ? "ADMIN" : "MPL ADMIN" }),
           banned && el("span", { className: "tag bad", textContent: "BANNED" })],
          [u.org ? `Team: ${u.org}` : u.mlId ? `ML ID ${u.mlId}` : "No ML ID yet",
           banned && `Reason: ${banned.reason}`],
          // admins can't be banned from here
          adminRole ? [] : [banned
            ? button("Unban", "", (b) => unban(b, u))
            : button("Ban", "danger", (b) => ban(b, u))]);
      }),
      term ? "Nobody matches that search." : "No users yet.");
  }

  search.addEventListener("input", draw);
  return draw;
}

// ---------- page: content ----------
function contentPage(view) {
  const boxes = { posts: el("div"), lobbies: el("div"), scrims: el("div"), tournaments: el("div") };
  view.append(
    card("Activity posts", "Newest first.", boxes.posts),
    card("Matchmaking lobbies", "", boxes.lobbies),
    card("Scrims", "", boxes.scrims),
    card("Tournaments", "", boxes.tournaments)
  );

  const del = (what, changes) => (b) => {
    if (!confirm(`Delete this ${what}? This can't be undone.`)) return;
    act(b, `The ${what} was deleted.`, async () => {
      for (const path of changes) await remove(ref(db, path));
    });
  };

  const list = (key, title, lines, what, paths, picture) =>
    fill(boxes[key],
      entries(data[key]).reverse().map(([id, item]) =>
        row(title(item), lines(item), [button("Delete", "danger", del(what, paths(id)))], picture?.(item))),
      "Nothing here.");

  return () => {
    list("posts",
      (p) => p.authorName || "Unknown",
      (p) => [p.text || "(picture only)", when(p.createdAt)],
      "post",
      // comments first: the rules check the post still exists
      (id) => [`activityComments/${id}`, `activityPosts/${id}`],
      (p) => /^(data:image\/|https:\/\/)/.test(p.imageUrl || "") && el("img", { src: p.imageUrl, alt: "Post picture" }));
    list("lobbies",
      (l) => l.ownerName || "Unknown",
      (l) => [l.notes || "(no notes)", `${Object.keys(l.members || {}).length}/5 players`],
      "lobby", (id) => [`matchmaking/posts/${id}`]);
    list("scrims",
      (s) => s.ownerSquadName || "Squad",
      (s) => [`${s.matchFormat || ""} · ${s.timeText || ""}`, s.status || "open"],
      "scrim", (id) => [`scrims/${id}`]);
    list("tournaments",
      (t) => t.title || "Tournament",
      (t) => [`${t.tier || ""} · ${Object.keys(t.teams || {}).length} teams`, t.status || ""],
      "tournament", (id) => [`tournaments/${id}`]);
  };
}

// ---------- page: news ----------
function newsPage(view) {
  const title = el("input", { required: true, maxLength: 200 });
  const body = el("textarea", { required: true, rows: 4, maxLength: 2000 });
  const url = el("input", { type: "url", placeholder: "https://… (optional)" });
  const publish = el("button", { type: "submit", className: "primary", textContent: "Publish" });
  const form = el("form", { className: "form" },
    el("label", {}, "Title", title),
    el("label", {}, "Text", body),
    el("label", {}, "Link", url),
    publish);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const link = url.value.trim();
    if (link && !/^https?:\/\//i.test(link)) return toast("The link must start with https://");
    if (!title.value.trim() || !body.value.trim()) return toast("Fill in the title and the text.");
    act(publish, "Published.", async () => {
      await set(push(ref(db, "mplUpdates")), {
        title: title.value.trim(),
        body: body.value.trim(),
        url: link || null,
        createdAt: Date.now(),
        source: "Match-Up admin",
        createdBy: me.uid,
        createdByRole: role,
      });
      form.reset();
    });
  });

  const box = el("div");
  view.append(
    card("Publish news", "Appears in the app under MLBB News.", form),
    card("Latest news", "", box)
  );

  return () =>
    fill(box,
      entries(data.news)
        .sort(([, a], [, b]) => (b.createdAt || 0) - (a.createdAt || 0))
        .map(([id, n]) =>
          row(n.title || "Untitled", [n.body, when(n.createdAt)], [
            button("Delete", "danger", (b) => {
              if (confirm(`Delete "${n.title}"?`)) act(b, "News deleted.", () => remove(ref(db, `mplUpdates/${id}`)));
            }),
          ])),
      "No news yet.");
}

// ---------- page: meta heroes ----------
const ROLES = [["jungler", "Jungle"], ["roamer", "Roam"], ["midlaner", "Mid"], ["explaner", "Exp lane"], ["goldlaner", "Gold lane"]];

function metaPage(view) {
  const inputs = Object.fromEntries(ROLES.map(([key]) => [key, el("input", { placeholder: "Hero names, separated by commas" })]));
  const save = el("button", { type: "submit", className: "primary", textContent: "Save" });
  const form = el("form", { className: "form" }, ...ROLES.map(([key, label]) => el("label", {}, label, inputs[key])), save);
  view.append(card("Today's meta heroes", "Shown on the app's Home screen.", form));

  let edited = false;
  form.addEventListener("input", () => (edited = true));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const roles = Object.fromEntries(
      ROLES.map(([key]) => [key, inputs[key].value.split(",").map((h) => h.trim()).filter(Boolean)]));
    if (!Object.values(roles).some((list) => list.length)) return toast("Enter at least one hero.");
    act(save, "Meta heroes saved.", async () => {
      await set(ref(db, "metaHeroes/current"), { roles, updatedAt: Date.now(), updatedBy: me.uid });
      edited = false;
    });
  });

  return () => {
    if (edited) return; // don't overwrite what is being typed
    for (const [key] of ROLES) inputs[key].value = (data.meta?.roles?.[key] || []).join(", ");
  };
}

// ---------- page: verifications ----------
const RESULTS = { checked: "Screenshot checked", "no-match": "Not matched", claimed: "ID used by another account" };
const safeImage = (src) => (/^data:image\/jpeg;base64,/.test(src || "") ? src : null);

function verificationsPage(view) {
  const filter = el("div", { className: "actions" });
  const box = el("div");
  let showing = "all";
  view.append(card("ML ID checks",
    "The latest screenshot each player uploaded. Compare the close-up with the ID they typed; remove the badge if it doesn't match or the screenshot looks edited.",
    filter, box));

  const removeBadge = (b, uid, s) => {
    if (!confirm(`Remove the ML ID badge from ${nameOf(uid)}?`)) return;
    act(b, "Badge removed.", async () => {
      const key = `${s.mlId}_${s.serverId}`;
      const holder = (await get(ref(db, `mlClaims/${key}`))).val();
      const changes = {
        [`profiles/${uid}/mlVerified`]: null,
        [`profiles/${uid}/verifiedMlId`]: null,
        [`profiles/${uid}/verifiedServerId`]: null,
        [`profiles/${uid}/ownerVerified`]: null,
      };
      // free the ID so its real owner can claim it
      if (holder?.uid === uid) changes[`mlClaims/${key}`] = null;
      await update(ref(db), changes);
      await notify(uid, "ML ID badge removed", "An admin couldn't confirm your screenshot. Upload a full, unedited screenshot of your profile page.");
    });
  };

  return function draw() {
    filter.replaceChildren(
      ...[["all", "All"], ["checked", "Checked"], ["problem", "Not matched"]].map(([value, label]) => {
        const b = el("button", { type: "button", textContent: label, className: showing === value ? "primary" : "" });
        b.addEventListener("click", () => { showing = value; draw(); });
        return b;
      })
    );
    const list = entries(data.screens)
      .filter(([, s]) => showing === "all" || (showing === "checked") === (s.result === "checked"))
      .sort(([, a], [, b]) => (b.at || 0) - (a.at || 0));
    fill(box,
      list.map(([uid, s]) => {
        const full = safeImage(s.image);
        const crop = safeImage(s.idCrop);
        const pictures = el("div", { className: "shots" },
          crop && el("img", { src: crop, alt: "Close-up of the ID line", className: "crop" }),
          full && el("img", { src: full, alt: "Uploaded screenshot", className: "full",
            title: "Click to enlarge", onClick: (e) => e.currentTarget.classList.toggle("big") }));
        const read = s.detectedId ? `${s.detectedId} (${s.detectedServer || "?"})` : "nothing";
        const badgeOn = s.result === "checked" && data.profiles?.[uid]?.mlVerified === true;
        const r = row(
          [nameOf(uid), el("span", { className: s.result === "checked" ? "tag" : "tag bad", textContent: (RESULTS[s.result] || s.result).toUpperCase() })],
          [`Typed ID ${s.mlId} (${s.serverId}) · read ${read}`, when(s.at)],
          [badgeOn && button("Remove badge", "danger", (b) => removeBadge(b, uid, s)),
           button("Delete screenshot", "", (b) => {
             if (confirm("Delete this screenshot? The player's badge stays as it is.")) act(b, "Screenshot deleted.", () => remove(ref(db, `mlScreenshots/${uid}`)));
           })].filter(Boolean));
        r.append(pictures);
        return r;
      }),
      "No screenshots yet.");
  };
}

// ---------- page: feedback ----------
const FEEDBACK_TYPES = { bug: "Something broke", confusing: "Confusing", idea: "Idea", other: "Other" };
const newFeedback = () => entries(data.feedback).filter(([, f]) => f.status !== "done");

function feedbackPage(view) {
  const filter = el("div", { className: "actions" });
  const box = el("div");
  let showing = "new";
  view.append(card("Feedback from testers", "Sent from the app's Send feedback screen. Mark each one done once handled.", filter, box));

  const setStatus = (b, id, status) =>
    act(b, status === "done" ? "Marked as done." : "Moved back to new.", () =>
      update(ref(db, `feedback/${id}`), { status }));

  return function draw() {
    filter.replaceChildren(
      ...[["new", "New"], ["done", "Done"], ["all", "All"]].map(([value, label]) => {
        const b = el("button", { type: "button", textContent: label, className: showing === value ? "primary" : "" });
        b.addEventListener("click", () => { showing = value; draw(); });
        return b;
      })
    );
    const list = entries(data.feedback)
      .filter(([, f]) => showing === "all" || (showing === "done") === (f.status === "done"))
      .sort(([, a], [, b]) => (b.createdAt || 0) - (a.createdAt || 0));
    fill(box,
      list.map(([id, f]) =>
        row(
          [FEEDBACK_TYPES[f.type] || "Feedback", el("span", { className: f.type === "bug" ? "tag bad" : "tag", textContent: (f.name || "Unnamed").toUpperCase() })],
          [f.text, [when(f.createdAt), f.screen && `from ${f.screen}`, f.device, f.appVersion && `v${f.appVersion}`].filter(Boolean).join(" · ")],
          [f.status === "done"
            ? button("Reopen", "", (b) => setStatus(b, id, "new"))
            : button("Done", "primary", (b) => setStatus(b, id, "done")),
           button("Delete", "danger", (b) => {
             if (confirm("Delete this feedback?")) act(b, "Deleted.", () => remove(ref(db, `feedback/${id}`)));
           })])),
      showing === "new" ? "No new feedback." : "Nothing here.");
  };
}

// ---------- page: survey ----------
// "storeClient" is how Expo reports Expo Go
const runtimeLabel = (r) => (r === "storeClient" ? "Expo Go" : r ? "installed app" : "");

// one readable line per answer; grids give one line per statement
function answerLines(answers = {}) {
  const lines = [];
  for (const q of SURVEY_QUESTIONS) {
    const a = answers[q.id];
    if (a === undefined) continue;
    if (q.rows) q.rows.forEach((r, i) => a[`r${i}`] && lines.push(`${q.title} · ${r}: ${a[`r${i}`]}`));
    else lines.push(`${q.title}: ${Array.isArray(a) ? a.join("; ") : typeof a === "object" ? Object.values(a).join("; ") : a}`);
  }
  return lines;
}

function surveyCsv(list) {
  const head = ["Name", "User ID", "Sent", "Device", "App version", "Installed as", "Survey version"];
  const cols = [];
  for (const q of SURVEY_QUESTIONS) {
    if (q.rows) q.rows.forEach((r, i) => cols.push([`${q.id} ${q.title}: ${r}`, (a) => a?.[q.id]?.[`r${i}`]]));
    else cols.push([`${q.id} ${q.title}`, (a) => {
      const v = a?.[q.id];
      return Array.isArray(v) ? v.join("; ") : v && typeof v === "object" ? Object.values(v).join("; ") : v;
    }]);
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

function surveyPage(view) {
  const tools = el("div", { className: "actions" });
  const box = el("div");
  view.append(card("Tester survey", "Answers from the app's tester survey (Send feedback, then Take the tester survey). One response per tester; testers can change theirs later.", tools, box));

  return function draw() {
    const list = entries(data.survey).sort(([, a], [, b]) => (b.updatedAt || 0) - (a.updatedAt || 0));
    tools.replaceChildren(
      el("p", { className: "meta", textContent: `${list.length} ${list.length === 1 ? "response" : "responses"}` }),
      button("Download CSV", "primary", () => {
        const blob = new Blob(["\ufeff" + surveyCsv(list)], { type: "text/csv;charset=utf-8" });
        const a = el("a", { href: URL.createObjectURL(blob), download: `match-up-survey-${new Date().toISOString().slice(0, 10)}.csv` });
        a.click();
        URL.revokeObjectURL(a.href);
      })
    );
    fill(box,
      list.map(([uid, r]) => {
        const details = el("details", {},
          el("summary", { textContent: "Answers" }),
          ...answerLines(r.answers).map((t) => el("p", { className: "meta", textContent: t })));
        const item = row(
          [r.name || "Unnamed", el("span", { className: "tag", textContent: r.surveyVersion || "" })],
          [[when(r.updatedAt), r.device, r.appVersion && `v${r.appVersion}`, runtimeLabel(r.runtime)].filter(Boolean).join(" · ")],
          [button("Delete", "danger", (b) => {
            if (confirm("Delete this survey response?")) act(b, "Deleted.", () => remove(ref(db, `surveyResponses/${uid}`)));
          })]);
        item.querySelector(".info").append(details);
        return item;
      }),
      "No survey answers yet.");
  };
}

// ---------- tabs ----------
const TABS = [
  { id: "approve", label: "To approve", page: approvalsPage, creatorOnly: true, count: () => pendingOrgs().length + ownerRequests().length },
  { id: "users", label: "Users", page: usersPage, creatorOnly: true },
  { id: "content", label: "Content", page: contentPage, creatorOnly: true },
  { id: "verify", label: "Verifications", page: verificationsPage, creatorOnly: true, count: () => entries(data.screens).filter(([, s]) => s.result !== "checked").length },
  { id: "feedback", label: "Feedback", page: feedbackPage, creatorOnly: true, count: () => newFeedback().length },
  { id: "survey", label: "Survey", page: surveyPage, creatorOnly: true },
  { id: "news", label: "News", page: newsPage },
  { id: "meta", label: "Meta heroes", page: metaPage },
];
const allowedTabs = () => TABS.filter((t) => role === "creator" || !t.creatorOnly);

function drawTabs() {
  $("tabs").replaceChildren(
    ...allowedTabs().map((t) => {
      const b = el("button", { type: "button", textContent: t.label, onClick: () => openTab(t.id) });
      if (t.id === currentTab) b.setAttribute("aria-current", "page");
      const n = t.count?.();
      if (n) b.append(el("span", { className: "badge", textContent: String(n) }));
      return b;
    })
  );
}

function openTab(id) {
  currentTab = id;
  const view = $("view");
  view.replaceChildren();
  refreshView = TABS.find((t) => t.id === id).page(view);
  refreshView();
  drawTabs();
}

// ---------- sign in ----------
function showLogin(message = "") {
  unsubscribers.forEach((off) => off());
  unsubscribers = [];
  data = {};
  refreshView = () => {};
  currentTab = null;
  $("view").replaceChildren();
  $("app").hidden = true;
  $("login").hidden = false;
  $("loginError").textContent = message;
}

let refusal = "";

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    showLogin(refusal);
    refusal = "";
    return;
  }
  try {
    role = (await get(ref(db, `adminRoles/${user.uid}`))).val()?.role || null;
  } catch (e) {
    role = null;
  }
  if (role !== "creator" && role !== "mplAdmin") {
    refusal = "This account is not an admin.";
    await signOut(auth);
    return;
  }
  me = user;
  $("login").hidden = true;
  $("app").hidden = false;
  $("who").textContent = `${user.email} · ${role === "creator" ? "Admin" : "MPL admin"}`;
  startWatching();
  openTab(allowedTabs()[0].id);
});

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginError").textContent = "";
  const submit = e.submitter;
  submit.disabled = true;
  try {
    // signed out again when the browser tab closes
    await setPersistence(auth, browserSessionPersistence);
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
    $("password").value = "";
  } catch (err) {
    $("loginError").textContent =
      err.code === "auth/network-request-failed"
        ? "No internet connection."
        : "Email or password is incorrect.";
  } finally {
    submit.disabled = false;
  }
});

$("logout").addEventListener("click", () => signOut(auth));
