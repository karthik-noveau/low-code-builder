import "./select-menu.css";

/**
 * Every <select> keeps its own look when closed, but opens our menu instead of
 * the operating system's list. Choosing an option sets the select's value and
 * fires a real `change` event, so React handlers, forms and tests work as
 * before. Installed once for the whole document.
 */
export function installSelectMenus(doc: Document = document) {
  const win = doc.defaultView;
  if (!win || (doc as Document & { __selectMenus?: boolean }).__selectMenus)
    return;
  (doc as Document & { __selectMenus?: boolean }).__selectMenus = true;

  let select: HTMLSelectElement | null = null;
  let menu: HTMLDivElement | null = null;
  let rows: HTMLElement[] = [];
  let active = -1;
  let typed = "";
  let typedAt = 0;
  let seq = 0;
  // Watches for the open select being removed (a panel re-rendering) so its
  // menu doesn't linger on screen or keep the keyboard tied to it.
  let watcher: MutationObserver | null = null;

  const tag = (el: unknown, name: string) =>
    !!el && (el as Element).tagName === name;
  const usable = (el: EventTarget | null): el is HTMLSelectElement =>
    tag(el, "SELECT") &&
    !(el as HTMLSelectElement).multiple &&
    !((el as HTMLSelectElement).size > 1) &&
    !(el as HTMLSelectElement).disabled &&
    !(el as HTMLSelectElement).closest("[data-native-select]");

  const place = () => {
    if (!select || !menu) return;
    if (!select.isConnected) return close(false);
    const box = select.getBoundingClientRect();
    const gap = 6;
    const vw = win.innerWidth;
    const vh = win.innerHeight;
    menu.style.minWidth = `${Math.round(box.width)}px`;
    menu.style.maxHeight = "";
    const below = vh - box.bottom - gap - 8;
    const above = box.top - gap - 8;
    const want = Math.min(menu.scrollHeight, 320);
    const up = want > below && above > below;
    const room = Math.max(120, up ? above : below);
    menu.style.maxHeight = `${Math.min(320, room)}px`;
    const height = Math.min(menu.scrollHeight, Math.min(320, room));
    const top = up ? box.top - gap - height : box.bottom + gap;
    const width = menu.offsetWidth;
    const left = Math.min(Math.max(8, box.left), Math.max(8, vw - width - 8));
    menu.style.top = `${Math.round(top)}px`;
    menu.style.left = `${Math.round(left)}px`;
    menu.dataset.up = String(up);
  };

  const highlight = (index: number, scroll = true) => {
    if (!menu) return;
    rows.forEach((row, i) => row.toggleAttribute("data-active", i === index));
    active = index;
    const row = rows[index];
    if (row && select) {
      select.setAttribute("aria-activedescendant", row.id);
      if (scroll) row.scrollIntoView({ block: "nearest" });
    }
  };

  const close = (refocus = true) => {
    if (!select) return;
    const was = select;
    watcher?.disconnect();
    watcher = null;
    menu?.remove();
    menu = null;
    rows = [];
    active = -1;
    was.removeAttribute("aria-expanded");
    was.removeAttribute("aria-activedescendant");
    was.removeAttribute("aria-controls");
    was.removeAttribute("data-menu-open");
    select = null;
    if (refocus && was.isConnected) was.focus({ preventScroll: true });
  };

  const choose = (index: number) => {
    const row = rows[index];
    if (!select || !row || row.hasAttribute("aria-disabled")) return;
    const target = select;
    const value = row.dataset.value ?? "";
    close();
    if (target.value === value) return;
    target.value = value;
    target.dispatchEvent(new win.Event("input", { bubbles: true }));
    target.dispatchEvent(new win.Event("change", { bubbles: true }));
  };

  const open = (el: HTMLSelectElement) => {
    if (select === el) return close();
    close(false);
    select = el;
    const id = `select-menu-${++seq}`;
    menu = doc.createElement("div");
    menu.className = "select-menu";
    menu.id = id;
    menu.setAttribute("role", "listbox");
    const label =
      el.getAttribute("aria-label") ||
      (el.labels?.[0]?.textContent ?? "").trim();
    if (label) menu.setAttribute("aria-label", label);
    rows = [];
    let chosen = -1;
    const add = (option: HTMLOptionElement, parent: HTMLElement) => {
      if (option.hidden) return;
      const row = doc.createElement("div");
      row.className = "select-menu-option";
      row.id = `${id}-${rows.length}`;
      row.setAttribute("role", "option");
      row.dataset.value = option.value;
      const text = doc.createElement("span");
      text.textContent = option.label || option.textContent || "";
      row.append(text);
      const disabled =
        option.disabled ||
        (tag(option.parentElement, "OPTGROUP") &&
          (option.parentElement as HTMLOptGroupElement).disabled);
      if (disabled) row.setAttribute("aria-disabled", "true");
      const selected = option.selected && option.value === el.value;
      row.setAttribute("aria-selected", String(selected));
      if (selected) chosen = rows.length;
      parent.append(row);
      rows.push(row);
    };
    for (const child of Array.from(el.children)) {
      if (tag(child, "OPTGROUP")) {
        const optgroup = child as HTMLOptGroupElement;
        const group = doc.createElement("div");
        group.className = "select-menu-group";
        group.setAttribute("role", "group");
        const head = doc.createElement("div");
        head.className = "select-menu-label";
        head.textContent = optgroup.label;
        group.setAttribute("aria-label", optgroup.label);
        group.append(head);
        for (const option of Array.from(optgroup.children))
          if (tag(option, "OPTION")) add(option as HTMLOptionElement, group);
        menu.append(group);
      } else if (tag(child, "OPTION")) add(child as HTMLOptionElement, menu);
    }
    // Inherit the page's theme so dark pages get a dark menu.
    const theme = doc.documentElement.dataset.theme;
    const dark =
      theme === "dark" ||
      (!theme && !!win.matchMedia?.("(prefers-color-scheme: dark)").matches);
    if (dark) menu.dataset.theme = "dark";
    menu.addEventListener("mousedown", (event) => event.preventDefault());
    menu.addEventListener("click", (event) => {
      const row = (event.target as HTMLElement).closest<HTMLElement>(
        ".select-menu-option",
      );
      if (row) choose(rows.indexOf(row));
    });
    menu.addEventListener("mousemove", (event) => {
      const row = (event.target as HTMLElement).closest<HTMLElement>(
        ".select-menu-option",
      );
      const index = row ? rows.indexOf(row) : -1;
      if (index >= 0 && index !== active) highlight(index, false);
    });
    // A modal <dialog> sits in the top layer and makes the rest of the page
    // inert, so the menu has to live inside it to be seen and clicked.
    (el.closest("dialog[open]") ?? doc.body).append(menu);
    el.setAttribute("aria-expanded", "true");
    el.setAttribute("aria-controls", id);
    el.setAttribute("data-menu-open", "");
    if (win.MutationObserver) {
      watcher = new win.MutationObserver(() => {
        if (select && !select.isConnected) close(false);
      });
      watcher.observe(doc.body, { childList: true, subtree: true });
    }
    place();
    highlight(chosen >= 0 ? chosen : next(-1, 1));
  };

  const next = (from: number, step: number) => {
    let i = from;
    for (let n = 0; n < rows.length; n++) {
      i = (i + step + rows.length) % rows.length;
      if (!rows[i].hasAttribute("aria-disabled")) return i;
    }
    return from;
  };

  doc.addEventListener(
    "mousedown",
    (event) => {
      if (event.button !== 0) return;
      const target = event.target;
      if (usable(target)) {
        event.preventDefault();
        target.focus({ preventScroll: true });
        open(target);
        return;
      }
      if (menu && !menu.contains(target as Node)) close(false);
    },
    true,
  );

  doc.addEventListener(
    "keydown",
    (event) => {
      const target = event.target;
      if (select && !select.isConnected) close(false);
      if (!usable(target)) return;
      const key = event.key;
      if (!select) {
        const opens =
          key === " " ||
          key === "Enter" ||
          key === "F4" ||
          ((key === "ArrowDown" || key === "ArrowUp") &&
            (event.altKey || /Mac|iP/.test(win.navigator.platform)));
        if (opens) {
          event.preventDefault();
          open(target);
        }
        return;
      }
      if (target !== select) return;
      if (key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      } else if (key === "Tab") {
        close(false);
      } else if (key === "ArrowDown") {
        event.preventDefault();
        highlight(next(active, 1));
      } else if (key === "ArrowUp") {
        event.preventDefault();
        highlight(next(active, -1));
      } else if (key === "Home" || key === "PageUp") {
        event.preventDefault();
        highlight(next(-1, 1));
      } else if (key === "End" || key === "PageDown") {
        event.preventDefault();
        highlight(next(rows.length, -1));
      } else if (key === "Enter" || key === " ") {
        event.preventDefault();
        choose(active);
      } else if (key.length === 1 && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        const now = Date.now();
        typed = now - typedAt > 700 ? key : typed + key;
        typedAt = now;
        const needle = typed.toLowerCase();
        const start = typed.length === 1 ? active + 1 : active;
        for (let n = 0; n < rows.length; n++) {
          const i = (start + n) % rows.length;
          if (
            !rows[i].hasAttribute("aria-disabled") &&
            (rows[i].textContent ?? "").trim().toLowerCase().startsWith(needle)
          ) {
            highlight(i);
            break;
          }
        }
      }
    },
    true,
  );

  doc.addEventListener("focusout", (event) => {
    if (event.target === select) close(false);
  });
  win.addEventListener("resize", () => close(false));
  doc.addEventListener(
    "scroll",
    (event) => {
      if (menu && !menu.contains(event.target as Node)) place();
    },
    true,
  );
}
