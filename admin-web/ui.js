// admin-web/ui.js
// Small building blocks shared by every admin page.
export const $ = (id) => document.getElementById(id);

// Builds elements. Everything users typed goes in as text, never as HTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "onClick") node.addEventListener("click", v);
    else if (k === "role" || k.includes("-")) node.setAttribute(k, v);
    else node[k] = v;
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false && c !== ""));
  return node;
}

let toastTimer;
export function toast(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 4000);
}

// runs a change, keeping the button disabled and reporting the result
export async function act(button, done, change) {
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

export const button = (label, cls, onClick) => {
  const b = el("button", { type: "button", className: cls, textContent: label });
  b.addEventListener("click", () => onClick(b));
  return b;
};

export const tag = (text, bad) => el("span", { className: bad ? "tag bad" : "tag", textContent: text });

export const row = (title, lines, actions = [], extra) =>
  el("div", { className: "row" },
    extra,
    el("div", { className: "info" },
      el("div", { className: "title" }, ...[].concat(title).filter(Boolean)),
      ...lines.filter(Boolean).map((t) => el("p", { className: "meta", textContent: t }))
    ),
    el("div", { className: "actions" }, ...actions)
  );

export const fill = (box, rows, emptyText) =>
  box.replaceChildren(...(rows.length ? rows : [el("p", { className: "empty", textContent: emptyText })]));

// title and hint are optional: a page with one card already has its title at the top
export const card = (title, hint, ...children) =>
  el("section", { className: "card" },
    title && el("h2", { textContent: title }),
    hint && el("p", { className: "hint", textContent: hint }),
    ...children
  );

// One-of-many switch. options: [value, label, count?]
export const segmented = (label, options, current, onPick) =>
  el("div", { className: "segmented", role: "group", "aria-label": label },
    ...options.map(([value, text, count]) => {
      const b = el("button", {
        type: "button",
        "aria-pressed": String(value === current),
        onClick: () => onPick(value),
      }, text);
      if (count !== undefined) b.append(el("span", { className: "count", textContent: String(count) }));
      return b;
    }));

export const when = (t) =>
  t ? new Date(t).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "";
export const entries = (obj) => Object.entries(obj || {});

// Tooltip for anything with a data-tip, on hover and on keyboard focus
export function startTooltips() {
  const tip = el("div", { id: "tip", hidden: true, "aria-hidden": "true" });
  document.body.append(tip);
  const show = (target, x, y) => {
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    const { width, height } = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(x - width / 2, innerWidth - width - 8))}px`;
    tip.style.top = `${y - height - 12 < 8 ? y + 18 : y - height - 12}px`;
  };
  const hide = () => (tip.hidden = true);
  document.addEventListener("pointermove", (e) => {
    const target = e.target.closest?.("[data-tip]");
    if (target) show(target, e.clientX, e.clientY);
    else hide();
  });
  document.addEventListener("focusin", (e) => {
    if (!e.target.matches?.("[data-tip]:focus-visible")) return hide();
    const r = e.target.getBoundingClientRect();
    show(e.target, r.left + r.width / 2, r.top);
  });
  document.addEventListener("focusout", hide);
  document.addEventListener("scroll", hide, true);
}
