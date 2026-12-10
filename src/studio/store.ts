import { create } from "zustand";
import {
  blueprints,
  createCollection,
  type Blueprint,
  type Collection,
} from "./collections";
import { createProject, createSection } from "./templates";
import {
  uid,
  slugify,
  findSection,
  mapSections,
  validateProject,
  createBlock,
  copyBlocks,
  findBlock,
  findBlockParent,
  mapBlockLists,
  mapSectionLinks,
  MAX_COLUMNS,
  type Block,
  type BlockType,
  type Project,
  type Section,
  type SectionType,
  type Page,
  type TemplateId,
} from "./model";
import { validateApp, type App } from "../apps/model";
import {
  cloneNode,
  findNode,
  insertNode,
  locate,
  mapNode,
  moveNode as moveTreeNode,
  removeNode as removeTreeNode,
  type Node,
} from "../blocks/model";
import { accepts, keepsLocks, lockNotice, pinnedBy } from "../blocks/lock";
import { toBlocks, upgradeProject } from "../blocks/legacy";
import { sectionAppForms, sectionCollections } from "../blocks/project";
import { syncForms } from "../blocks/forms/sync";
import type { PageVariable } from "../blocks/logic/model";
import { collectionUsedBy } from "../apps/edit";

export const STORAGE_KEY = "forma-studio-project-v1";
/** Where a save that failed validation is kept instead of being overwritten. */
export const UNREADABLE_KEY = `${STORAGE_KEY}-unreadable`;
export const MAX_COLLECTIONS = 50;
/** Typing into one field within this window is one undo step. */
const COALESCE_MS = 1000;
let lastCommit = { key: "", at: 0 };
let initial: Project;
let loadError = "";
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  let parsed: unknown = null;
  try {
    parsed = saved ? JSON.parse(saved) : null;
  } catch {
    parsed = null;
  }
  if (saved && !validateProject(parsed)) {
    // Keep the unreadable save: the next edit would otherwise overwrite it.
    if (!localStorage.getItem(UNREADABLE_KEY))
      localStorage.setItem(UNREADABLE_KEY, saved);
    loadError =
      "Your saved project couldn’t be opened, so a copy was kept in this browser. Download it from Help, or import a project backup.";
  }
  // Classic sections open as blocks (src/blocks/legacy.ts).
  initial = validateProject(parsed) ? upgradeProject(parsed) : createProject();
} catch {
  initial = createProject();
  loadError =
    "Browser storage is unavailable. Export your project to keep a backup.";
}

interface StudioState {
  project: Project;
  past: Project[];
  future: Project[];
  activePage: string;
  selected: string | null;
  /** A block inside the selected section, when one is being edited. */
  selectedBlock: string | null;
  saveError: string;
  savedAt: number;
  /**
   * Set while a workspace site is open: its account save state ("Saving…",
   * "Saved to workspace", "Edits kept in browser") and whether it is live.
   */
  cloud?: { sync: string; live: boolean; failed: boolean };
  /**
   * Applies an edit. Edits that would make the project invalid are refused, so
   * a bad value can never be saved over a good project. Consecutive edits with
   * the same `coalesce` key (e.g. typing in one field) share one undo step.
   * Returns true when the new project was accepted.
   */
  commit: (update: (p: Project) => Project, coalesce?: string) => boolean;
  select: (id: string | null, block?: string | null) => void;
  updateBlock: (section: string, id: string, values: Partial<Block>) => void;
  /** Adds a block after `after`, or at the end of `parent` (a column) or the section. */
  addBlock: (
    section: string,
    type: BlockType,
    place?: { parent?: string; after?: string },
  ) => string | undefined;
  removeBlock: (section: string, id: string) => void;
  duplicateBlock: (section: string, id: string) => void;
  moveBlock: (section: string, id: string, offset: number) => void;
  /** Changes a block in a "blocks" section (props, style, name, hidden…). */
  updateNode: (
    section: string,
    id: string,
    update: (n: Node) => Node,
    coalesce?: string,
  ) => void;
  /**
   * Puts a block into `parent` at `index` (default: the end) and selects it.
   * Refused (undefined) where the parent can't hold it.
   */
  insertNode: (
    section: string,
    parent: string,
    node: Node,
    index?: number,
  ) => string | undefined;
  /** Moves a block, within its section or into another "blocks" section. */
  moveNode: (
    from: string,
    id: string,
    to: string,
    parent: string,
    index: number,
  ) => boolean;
  removeNode: (section: string, id: string) => boolean;
  duplicateNode: (section: string, id: string) => string | undefined;
  /**
   * Adds a "blocks" section (a prebuilt one, or empty) after `after`, or at
   * the end, with the page values it uses (added to the current page).
   */
  addBlocksSection: (
    root: Node,
    name: string,
    after?: string,
    variables?: PageVariable[],
  ) => string;
  /** Adds a collection (from a blueprint, or an imported one) and returns its id. */
  addCollection: (source: Blueprint | Collection) => string;
  updateCollection: (id: string, update: (c: Collection) => Collection) => void;
  /**
   * Deletes a collection. Refused (false) while the app's item fields choose
   * from it; `collectionUsedBy` says why.
   */
  removeCollection: (id: string) => boolean;
  /**
   * Changes the business app (creating an empty one is up to the caller).
   * Refused, returning false, if the result isn't a valid app. Sections that
   * showed a form this change deletes are removed with it.
   */
  updateApp: (update: (app: App) => App, coalesce?: string) => boolean;
  /**
   * Sets up the app from a template. With `page`, also adds a page of that
   * name holding one App form section per form; returns that page's id.
   */
  installApp: (
    app: App,
    page?: string,
    /** Collections the app's item fields choose from, added with it. */
    collections?: Collection[],
  ) => string | undefined;
  /** Deletes the app and every App form section. */
  removeApp: () => void;
  /** Adds an App form section showing `form` at the end of a page (default: the current one). */
  addAppSection: (form: string, page?: string) => string | undefined;
  goToPage: (id: string) => void;
  updateSection: (id: string, values: Partial<Section>, coalesce?: boolean) => void;
  addSection: (type: SectionType, after?: string) => string;
  removeSection: (id: string) => boolean;
  duplicateSection: (id: string) => string | undefined;
  moveSection: (id: string, offset: number) => void;
  reorderSection: (id: string, target: string) => void;
  /**
   * Puts a section into the shared header or footer, or the open page's
   * sections, at `index` (counted without it). False when it's locked.
   */
  placeSection: (
    id: string,
    list: "header" | "page" | "footer",
    index: number,
  ) => boolean;
  addPage: (name: string) => void;
  duplicatePage: (id: string) => string | undefined;
  movePage: (id: string, offset: number) => void;
  saveSection: (id: string) => string | undefined;
  insertSavedSection: (id: string, after?: string) => string | undefined;
  removeSavedSection: (id: string) => void;
  updatePage: (id: string, values: Partial<Page>) => void;
  removePage: (id: string) => void;
  applyTemplate: (id: TemplateId) => void;
  importProject: (p: Project) => void;
  /** Opens a different website: its project, with no undo back to the last one. */
  openProject: (p: Project) => void;
  undo: () => void;
  redo: () => void;
}
let storageError = "";
let pendingSave: ReturnType<typeof setTimeout> | undefined;
function persist(project: Project) {
  clearTimeout(pendingSave);
  pendingSave = undefined;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    storageError = "";
  } catch {
    storageError =
      "Couldn’t save in this browser. Export a project backup before closing.";
  }
  return storageError;
}
/** Writes the latest project now if a save is waiting (typing defers saves briefly). */
export function flushSave() {
  if (pendingSave) {
    const saveError = persist(useStudio.getState().project);
    if (saveError !== useStudio.getState().saveError)
      useStudio.setState({ saveError });
  }
}
/**
 * Serialising a large project on every keystroke makes typing lag, so the
 * rest of a typing burst is saved once it pauses.
 */
function persistSoon() {
  clearTimeout(pendingSave);
  pendingSave = setTimeout(flushSave, SAVE_DELAY_MS);
}
const SAVE_DELAY_MS = 400;
if (typeof window !== "undefined")
  window.addEventListener("pagehide", flushSave);
/** Points every link to `from` at `to`, including links inside saved sections. */
function relink(project: Project, from: string, to: string): Project {
  const fix = (s: Section) =>
    mapSectionLinks(s, (url) => (url === from ? to : url));
  const next = mapSections(project, (sections) => sections.map(fix));
  if (next.savedSections) next.savedSections = next.savedSections.map(fix);
  return next;
}
function copySection(section: Section): Section {
  const copy: Section = {
    ...structuredClone(section),
    id: uid(),
    items: section.items.map((item) => ({ ...item, id: uid() })),
  };
  if (section.blocks) copy.blocks = copyBlocks(section.blocks);
  if (section.root) copy.root = cloneNode(section.root);
  return copy;
}
/** A "blocks" section holding `root` (a section node). */
export function blocksSection(root: Node, name: string): Section {
  return createSection("blocks", { name, root });
}
/** Applies `fn` to a "blocks" section's tree. */
function updateTree(
  project: Project,
  section: string,
  fn: (root: Node) => Node,
): Project {
  return mapSections(project, (sections) =>
    sections.map((s) =>
      s.id === section && s.root ? { ...s, root: fn(s.root) } : s,
    ),
  );
}
/**
 * Sections without the app forms `gone` picks: App form sections and app form
 * blocks go, and a blocks section left empty goes with them.
 */
function withoutForms(sections: Section[], gone: (form: string) => boolean) {
  const prune = (n: Node): Node =>
    n.children
      ? {
          ...n,
          children: n.children
            .filter(
              (c) =>
                !(
                  (c.type === "appForm" || c.type === "form") &&
                  c.props.target !== "inbox" &&
                  gone(String(c.props.form))
                ),
            )
            .map(prune),
        }
      : n;
  return sections.flatMap((s) => {
    if (s.type === "app") return gone(s.appForm ?? "") ? [] : [s];
    if (!s.root || !sectionAppForms(s).some(gone)) return [s];
    const root = prune(s.root);
    return root.children?.some((c) => c.type !== "text")
      ? [{ ...s, root }]
      : [];
  });
}
/**
 * An App form section, built from blocks; its heading and intro come from the
 * form itself. `main`: its title is the page's main heading.
 */
function appSection(
  form: string | undefined,
  title: string,
  padding = 64,
  main = false,
) {
  const section = createSection("app", {
    ...(form ? { name: title } : {}),
    title,
    eyebrow: "",
    body: "",
    padding,
    ...(form ? { appForm: form } : {}),
  });
  const page = { sections: main ? [section] : [] };
  return toBlocks(section, { name: "", pages: [page] } as unknown as Project);
}
/** The blueprint that fits a template, for a first Collection list section. */
const templateBlueprint: Record<TemplateId, Blueprint> = {
  botanical: "products",
  table: "menu",
  studio: "services",
  folio: "posts",
  volt: "products",
  dhanlaxmi: "products",
  glow: "services",
  fixright: "services",
  brightminds: "custom",
  pulse: "services",
  freshbasket: "products",
  blank: "products",
};
function updateBlocks(
  project: Project,
  section: string,
  fn: (blocks: Block[]) => Block[],
) {
  return mapSections(project, (sections) =>
    sections.map((s) =>
      s.id === section ? { ...s, blocks: fn(s.blocks ?? []) } : s,
    ),
  );
}
function validSelection(
  project: Project,
  active: string,
  selected: string | null,
  selectedBlock: string | null = null,
) {
  const pg = project.pages.find((p) => p.id === active) ?? project.pages[0];
  const sections = [...project.header, ...pg.sections, ...project.footer];
  const section = sections.find((s) => s.id === selected);
  return {
    activePage: pg.id,
    selected: section ? section.id : null,
    selectedBlock:
      section &&
      selectedBlock &&
      (findBlock(section.blocks, selectedBlock) ||
        (section.root && findNode([section.root], selectedBlock)))
        ? selectedBlock
        : null,
  };
}
export const useStudio = create<StudioState>((set, get) => ({
  project: initial,
  past: [],
  future: [],
  activePage: initial.pages[0].id,
  selected: null,
  selectedBlock: null,
  saveError: loadError,
  savedAt: Date.now(),
  commit: (update, coalesce) => {
    const state = get();
    // Form blocks and their app forms stay equal (src/blocks/forms/sync.ts).
    const project = syncForms(state.project, update(state.project));
    if (project === state.project) return false;
    if (!validateProject(project)) {
      set({
        saveError:
          "That change wasn’t applied because it doesn’t fit (a value may be too long or there are too many items).",
      });
      return false;
    }
    const now = Date.now();
    const merge =
      !!coalesce &&
      lastCommit.key === coalesce &&
      now - lastCommit.at < COALESCE_MS &&
      state.past.length > 0;
    let saveError = storageError;
    if (merge) persistSoon();
    else saveError = persist(project);
    lastCommit = { key: coalesce ?? "", at: now };
    set({
      project,
      past: merge ? state.past : [...state.past.slice(-49), state.project],
      future: [],
      saveError,
      savedAt: Date.now(),
      ...validSelection(
        project,
        state.activePage,
        state.selected,
        state.selectedBlock,
      ),
    });
    return true;
  },
  select: (selected, selectedBlock = null) => set({ selected, selectedBlock }),
  goToPage: (activePage) => {
    if (get().project.pages.some((p) => p.id === activePage))
      set({ activePage, selected: null, selectedBlock: null });
  },
  updateBlock: (section, id, values) =>
    get().commit(
      (p) =>
        updateBlocks(p, section, (blocks) =>
          mapBlockLists(blocks, (list) =>
            list.map((b) => (b.id === id ? { ...b, ...values } : b)),
          ),
        ),
      `block:${id}:${Object.keys(values).sort().join()}`,
    ),
  addBlock: (section, type, place = {}) => {
    const s = findSection(get().project, section);
    if (!s) return;
    const blocks = s.blocks ?? [];
    const anchor = place.after
      ? findBlockParent(blocks, place.after)
      : undefined;
    const parentId = anchor
      ? (anchor.parent?.id ?? null)
      : (place.parent ?? null);
    const parent = parentId ? findBlock(blocks, parentId) : undefined;
    if (parentId && !parent) return;
    // Columns hold only columns; columns can't be nested; sections can't hold a bare column.
    if (parent?.type === "columns" && type !== "column") return;
    if (type === "column" && parent?.type !== "columns") return;
    if (type === "columns" && parent) return;
    if (parent?.type === "columns" && parent.children.length >= MAX_COLUMNS)
      return;
    const block = createBlock(type);
    get().commit((p) =>
      updateBlocks(p, section, (list) => {
        const insert = (siblings: Block[]) => {
          const next = [...siblings];
          const index = place.after
            ? next.findIndex((b) => b.id === place.after)
            : -1;
          next.splice(index < 0 ? next.length : index + 1, 0, block);
          return next;
        };
        if (!parentId) return insert(list);
        return mapBlockLists(list, (siblings) =>
          siblings.map((b) =>
            b.id === parentId ? { ...b, children: insert(b.children) } : b,
          ),
        );
      }),
    );
    set({ selected: section, selectedBlock: block.id });
    return block.id;
  },
  removeBlock: (section, id) => {
    const s = findSection(get().project, section);
    const found = s && findBlockParent(s.blocks ?? [], id);
    if (!found) return;
    // Removing the last column removes the whole columns block.
    const target =
      found.parent?.type === "columns" && found.list.length === 1
        ? found.parent.id
        : id;
    get().commit((p) =>
      updateBlocks(p, section, (blocks) =>
        mapBlockLists(blocks, (list) => list.filter((b) => b.id !== target)),
      ),
    );
    set({ selectedBlock: null });
  },
  duplicateBlock: (section, id) => {
    const s = findSection(get().project, section);
    const found = s && findBlockParent(s.blocks ?? [], id);
    const source = found?.list.find((b) => b.id === id);
    if (!found || !source) return;
    if (found.parent?.type === "columns" && found.list.length >= MAX_COLUMNS)
      return;
    const [copy] = copyBlocks([source]);
    get().commit((p) =>
      updateBlocks(p, section, (blocks) =>
        mapBlockLists(blocks, (list) =>
          list.flatMap((b) => (b.id === id ? [b, copy] : [b])),
        ),
      ),
    );
    set({ selectedBlock: copy.id });
  },
  updateNode: (section, id, update, coalesce) => {
    const apply = (root: Node) =>
      root.id === id ? update(root) : (mapNode([root], id, update)[0] ?? root);
    const root = findSection(get().project, section)?.root;
    if (!root) return;
    const next = apply(root);
    // Locked blocks keep their place and what they hold (lock.ts).
    if (!keepsLocks(root, next)) return;
    get().commit(
      (p) =>
        updateTree(p, section, (r) => {
          const n = r === root ? next : apply(r);
          return keepsLocks(r, n) ? n : r;
        }),
      coalesce,
    );
  },
  insertNode: (section, parent, node, index) => {
    const root = findSection(get().project, section)?.root;
    const target = root && findNode([root], parent);
    if (!target || !accepts(target, node.type)) return;
    const inserted = get().commit((p) =>
      updateTree(p, section, (r) => insertNode([r], parent, node, index)[0]),
    );
    if (!inserted) return;
    set({ selected: section, selectedBlock: node.id });
    return node.id;
  },
  moveNode: (from, id, to, parent, index) => {
    const p = get().project;
    const source = findSection(p, from)?.root;
    const node = source && findNode([source], id);
    const dest = findSection(p, to)?.root;
    const target = dest && findNode([dest], parent);
    if (!node || !target || node.id === source.id) return false;
    if (from === to && findNode([node], parent)) return false;
    // Locked blocks stay put, and locked containers keep what they hold.
    if (!accepts(target, node.type) || pinnedBy(source, id)) return false;
    const moved = get().commit((current) =>
      from === to
        ? updateTree(
            current,
            from,
            (r) => moveTreeNode([r], id, parent, index)[0],
          )
        : updateTree(
            updateTree(current, from, (r) => removeTreeNode([r], id)[0]),
            to,
            (r) => insertNode([r], parent, node, index)[0],
          ),
    );
    if (!moved) return false;
    set({ selected: to, selectedBlock: id });
    return true;
  },
  removeNode: (section, id) => {
    const root = findSection(get().project, section)?.root;
    if (!root) return false;
    // The section node itself goes with its section.
    if (root.id === id) return get().removeSection(section);
    const parent = locate([root], id)?.parent;
    if (!parent || lockNotice(root, id, "delete")) return false;
    const removed = get().commit((p) =>
      updateTree(p, section, (r) => removeTreeNode([r], id)[0]),
    );
    if (removed) set({ selected: section, selectedBlock: parent.id });
    return removed;
  },
  duplicateNode: (section, id) => {
    const root = findSection(get().project, section)?.root;
    if (!root) return;
    if (root.id === id) return get().duplicateSection(section);
    const at = locate([root], id);
    if (!at?.parent) return;
    const copy = cloneNode(at.siblings[at.index]);
    return get().insertNode(section, at.parent.id, copy, at.index + 1);
  },
  addBlocksSection: (root, name, after, variables) => {
    const section = blocksSection(cloneNode(root), name);
    const tag = root.props.tag;
    const active = get().activePage;
    const place = (p: Project): Project => {
      if (tag === "header" && !after)
        return { ...p, header: [...p.header, section] };
      if (tag === "footer" && !after)
        return { ...p, footer: [...p.footer, section] };
      const inChrome = (list: Section[]) => list.some((s) => s.id === after);
      if (after && (inChrome(p.header) || inChrome(p.footer)))
        return mapSections(p, (list) =>
          list.flatMap((s) => (s.id === after ? [s, section] : [s])),
        );
      return {
        ...p,
        pages: p.pages.map((pg) => {
          if (pg.id !== active) return pg;
          const sections = [...pg.sections];
          const index = after ? sections.findIndex((s) => s.id === after) : -1;
          sections.splice(
            after === "start" ? 0 : index < 0 ? sections.length : index + 1,
            0,
            section,
          );
          return { ...pg, sections };
        }),
      };
    };
    const added = get().commit((p) => {
      const next = place(p);
      if (!variables?.length) return next;
      return {
        ...next,
        pages: next.pages.map((pg) =>
          pg.id === active
            ? { ...pg, variables: [...(pg.variables ?? []), ...variables] }
            : pg,
        ),
      };
    });
    if (!added) return "";
    set({ selected: section.id, selectedBlock: section.root!.id });
    return section.id;
  },
  addCollection: (source) => {
    if ((get().project.collections ?? []).length >= MAX_COLLECTIONS) return "";
    const taken = (get().project.collections ?? []).map((c) => c.slug);
    const collection =
      typeof source === "string" ? createCollection(source, taken) : source;
    get().commit((p) => ({
      ...p,
      collections: [...(p.collections ?? []), collection],
    }));
    return collection.id;
  },
  updateCollection: (id, update) =>
    get().commit(
      (p) => ({
        ...p,
        collections: (p.collections ?? []).map((c) =>
          c.id === id ? update(c) : c,
        ),
      }),
      `collection:${id}`,
    ),
  removeCollection: (id) => {
    if (collectionUsedBy(get().project.app, id).length) return false;
    get().commit((p) => ({
      ...p,
      collections: (p.collections ?? []).filter((c) => c.id !== id),
    }));
    return !(get().project.collections ?? []).some((c) => c.id === id);
  },
  updateApp: (update, coalesce) => {
    const current = get().project;
    if (!current.app) return false;
    const app = update(current.app);
    if (app === current.app) return true;
    const collections = (current.collections ?? []).map((c) => c.id);
    if (!validateApp(app, collections)) {
      set({
        saveError:
          "That app change wasn’t applied because it would leave the app unable to work.",
      });
      return false;
    }
    const kept = new Set(app.forms.map((f) => f.id));
    const gone = new Set(
      current.app.forms.filter((f) => !kept.has(f.id)).map((f) => f.id),
    );
    get().commit(
      (p) => {
        const next = { ...p, app };
        return gone.size
          ? mapSections(next, (sections) =>
              withoutForms(sections, (f) => gone.has(f)),
            )
          : next;
      },
      coalesce && `app:${coalesce}`,
    );
    return get().project.app === app;
  },
  installApp: (app, pageName, collections = []) => {
    const project = get().project;
    const had = new Set((project.collections ?? []).map((c) => c.id));
    const added = collections.filter((c) => !had.has(c.id));
    if (!validateApp(app, [...had, ...added.map((c) => c.id)])) return;
    let page: Page | undefined;
    if (pageName && app.forms.length) {
      const stem = slugify(pageName);
      let slug = stem;
      let n = 2;
      while (project.pages.some((pg) => pg.slug === slug))
        slug = `${stem}-${n++}`;
      page = {
        id: uid(),
        name: pageName,
        slug,
        title: `${pageName} — ${project.name}`,
        description: app.forms[0].intro.slice(0, 160),
        sections: app.forms.map((form, n) =>
          appSection(
            form.id,
            form.title,
            form.kind === "lookup" ? 48 : 64,
            n === 0,
          ),
        ),
      };
    }
    get().commit((p) => ({
      ...p,
      app,
      ...(added.length
        ? { collections: [...(p.collections ?? []), ...added] }
        : {}),
      ...(page ? { pages: [...p.pages, page] } : {}),
    }));
    if (page && get().project.pages.some((pg) => pg.id === page.id)) {
      set({ activePage: page.id, selected: null, selectedBlock: null });
      return page.id;
    }
  },
  removeApp: () =>
    get().commit((p) => {
      const next = mapSections(p, (sections) =>
        withoutForms(sections, () => true),
      );
      delete next.app;
      if (next.savedSections)
        next.savedSections = withoutForms(next.savedSections, () => true);
      return next;
    }),
  addAppSection: (formId, pageId) => {
    const p = get().project;
    const form = p.app?.forms.find((f) => f.id === formId);
    const target = pageId ?? get().activePage;
    if (!form || !p.pages.some((pg) => pg.id === target)) return;
    const section = appSection(
      form.id,
      form.title,
      64,
      !p.pages.find((pg) => pg.id === target)?.sections.some((s) => !s.hidden),
    );
    get().commit((p) => ({
      ...p,
      pages: p.pages.map((pg) =>
        pg.id === target ? { ...pg, sections: [...pg.sections, section] } : pg,
      ),
    }));
    set({ activePage: target, selected: section.id, selectedBlock: null });
    return section.id;
  },
  moveBlock: (section, id, offset) =>
    get().commit((p) =>
      updateBlocks(p, section, (blocks) =>
        mapBlockLists(blocks, (list) => {
          const from = list.findIndex((b) => b.id === id);
          const to = from + offset;
          if (from < 0 || to < 0 || to >= list.length) return list;
          const next = [...list];
          const [b] = next.splice(from, 1);
          next.splice(to, 0, b);
          return next;
        }),
      ),
    ),
  updateSection: (id, values, coalesce = true) =>
    get().commit(
      (p) =>
        mapSections(p, (sections) =>
          sections.map((s) => (s.id === id ? { ...s, ...values } : s)),
        ),
      coalesce ? `section:${id}:${Object.keys(values).sort().join()}` : undefined,
    ),
  addSection: (type, after) => {
    const section = createSection(type);
    // Library defaults link to the Botanical pages; point them at a page this site has.
    const pages = get().project.pages;
    const internal = /^\/[a-z0-9-]+$/;
    const onSite = (url: string) =>
      !internal.test(url) || pages.some((p) => `/${p.slug}` === url);
    const fallback = `/${pages[0].slug}`;
    if (section.buttonUrl && !onSite(section.buttonUrl))
      section.buttonUrl = fallback;
    for (const i of section.items)
      if (i.url && !onSite(i.url)) i.url = fallback;
    let created: Collection | undefined;
    if (type === "app") {
      const form = get().project.app?.forms[0];
      Object.assign(section, appSection(form?.id, form?.title ?? "App form"), {
        id: section.id,
      });
    }
    if (type === "collection") {
      const p = get().project;
      const existing = p.collections?.[0];
      const collection =
        existing ?? (created = createCollection(templateBlueprint[p.template]));
      section.listing = {
        collection: collection.id,
        style: "grid",
        columns: 3,
        limit: 0,
      };
      section.title = collection.name;
      section.eyebrow = blueprints[collection.blueprint].label.toUpperCase();
      section.body = "";
    }
    const active = get().activePage;
    get().commit((current) => {
      const p = created
        ? { ...current, collections: [...(current.collections ?? []), created] }
        : current;
      if (type === "announcement" || type === "header")
        return { ...p, header: [...p.header, section] };
      if (type === "footer") return { ...p, footer: [...p.footer, section] };
      return {
        ...p,
        pages: p.pages.map((pg) => {
          if (pg.id !== active) return pg;
          const sections = [...pg.sections];
          const index = after ? sections.findIndex((s) => s.id === after) : -1;
          sections.splice(
            after === "start" ? 0 : index < 0 ? sections.length : index + 1,
            0,
            section,
          );
          return { ...pg, sections };
        }),
      };
    });
    set({ selected: section.id });
    return section.id;
  },
  removeSection: (id) => {
    const section = findSection(get().project, id);
    if (!section) return false;
    const { root } = section;
    if (root && lockNotice(root, root.id, "delete")) return false;
    return get().commit((p) =>
      mapSections(p, (sections) => sections.filter((s) => s.id !== id)),
    );
  },
  duplicateSection: (id) => {
    const source = findSection(get().project, id);
    if (!source) return;
    const copy = {
      ...copySection(source),
      name: `${source.name} copy`,
    };
    const duplicated = get().commit((p) =>
      mapSections(p, (sections) =>
        sections.flatMap((s) => (s.id === id ? [s, copy] : [s])),
      ),
    );
    if (!duplicated) return;
    set({ selected: copy.id });
    return copy.id;
  },
  moveSection: (id, offset) => {
    if (findSection(get().project, id)?.root?.locked) return;
    get().commit((p) =>
      mapSections(p, (sections) => {
        const index = sections.findIndex((s) => s.id === id);
        const target = index + offset;
        if (index < 0 || target < 0 || target >= sections.length)
          return sections;
        const next = [...sections];
        const [s] = next.splice(index, 1);
        next.splice(target, 0, s);
        return next;
      }),
    );
  },
  reorderSection: (id, target) => {
    if (findSection(get().project, id)?.root?.locked) return;
    get().commit((p) =>
      mapSections(p, (sections) => {
        const from = sections.findIndex((s) => s.id === id);
        const to = sections.findIndex((s) => s.id === target);
        if (from < 0 || to < 0 || from === to) return sections;
        const next = [...sections];
        const [s] = next.splice(from, 1);
        next.splice(to, 0, s);
        return next;
      }),
    );
  },
  placeSection: (id, list, index) => {
    const section = findSection(get().project, id);
    if (!section || section.root?.locked) return false;
    const active = get().activePage;
    const put = (sections: Section[]) => {
      const next = [...sections];
      next.splice(Math.max(0, Math.min(index, next.length)), 0, section);
      return next;
    };
    get().commit((p) => {
      const rest = mapSections(p, (sections) =>
        sections.filter((s) => s.id !== id),
      );
      if (list === "header") return { ...rest, header: put(rest.header) };
      if (list === "footer") return { ...rest, footer: put(rest.footer) };
      return {
        ...rest,
        pages: rest.pages.map((pg) =>
          pg.id === active ? { ...pg, sections: put(pg.sections) } : pg,
        ),
      };
    });
    return true;
  },
  addPage: (name) => {
    const p = get().project;
    const stem = slugify(name);
    let slug = stem;
    let n = 2;
    while (slug === "index" || p.pages.some((pg) => pg.slug === slug))
      slug = `${stem}-${n++}`;
    const pg: Page = {
      id: uid(),
      name: name.trim() || "Untitled page",
      slug,
      title: `${name} — ${p.name}`,
      description: "",
      sections: [],
    };
    get().commit((p) => ({ ...p, pages: [...p.pages, pg] }));
    set({ activePage: pg.id, selected: null });
  },
  duplicatePage: (id) => {
    const project = get().project;
    const source = project.pages.find((page) => page.id === id);
    if (!source) return;
    const stem = `${source.slug || slugify(source.name)}-copy`;
    let slug = stem;
    let n = 2;
    while (project.pages.some((page) => page.slug === slug))
      slug = `${stem}-${n++}`;
    const copy: Page = {
      ...source,
      id: uid(),
      name: `${source.name} copy`,
      slug,
      sections: source.sections.map(copySection),
    };
    get().commit((p) => ({
      ...p,
      pages: p.pages.flatMap((page) =>
        page.id === id ? [page, copy] : [page],
      ),
    }));
    set({ activePage: copy.id, selected: null });
    return copy.id;
  },
  movePage: (id, offset) =>
    get().commit((p) => {
      const from = p.pages.findIndex((page) => page.id === id);
      const to = from + offset;
      if (from <= 0 || to <= 0 || to >= p.pages.length) return p;
      const pages = [...p.pages];
      const [page] = pages.splice(from, 1);
      pages.splice(to, 0, page);
      return { ...p, pages };
    }),
  saveSection: (id) => {
    const source = findSection(get().project, id);
    if (!source) return;
    const copy = copySection(source);
    get().commit((p) => ({
      ...p,
      savedSections: [...(p.savedSections ?? []), copy],
    }));
    return copy.id;
  },
  insertSavedSection: (id, after) => {
    const source = get().project.savedSections?.find((s) => s.id === id);
    if (!source) return;
    const copy = copySection(source);
    const active = get().activePage;
    get().commit((p) => {
      if (copy.type === "header" || copy.type === "announcement")
        return { ...p, header: [...p.header, copy] };
      if (copy.type === "footer") return { ...p, footer: [...p.footer, copy] };
      return {
        ...p,
        pages: p.pages.map((page) => {
          if (page.id !== active) return page;
          const sections = [...page.sections];
          const index = after ? sections.findIndex((s) => s.id === after) : -1;
          sections.splice(
            after === "start" ? 0 : index < 0 ? sections.length : index + 1,
            0,
            copy,
          );
          return { ...page, sections };
        }),
      };
    });
    set({ selected: copy.id });
    return copy.id;
  },
  removeSavedSection: (id) =>
    get().commit((p) => ({
      ...p,
      savedSections: (p.savedSections ?? []).filter((s) => s.id !== id),
    })),
  updatePage: (id, values) =>
    get().commit(
      (p) => {
        const old = p.pages.find((pg) => pg.id === id);
        if (!old) return p;
        const slug =
          id === p.pages[0].id
            ? ""
            : values.slug === undefined
              ? old.slug
              : slugify(values.slug);
        if (
          slug === "index" ||
          p.pages.some((pg) => pg.id !== id && pg.slug === slug)
        )
          return p;
        const updated = {
          ...p,
          pages: p.pages.map((pg) =>
            pg.id === id ? { ...pg, ...values, slug } : pg,
          ),
        };
        return slug === old.slug
          ? updated
          : relink(updated, `/${old.slug}`, `/${slug}`);
      },
      `page:${id}:${Object.keys(values).sort().join()}`,
    ),
  removePage: (id) =>
    get().commit((p) => {
      const page = p.pages.find((pg) => pg.id === id);
      if (!page || p.pages.length < 2 || p.pages[0].id === id) return p;
      const app = p.app && {
        ...p.app,
        forms: p.app.forms.map((form) =>
          form.startLink?.page === id ? { ...form, startLink: undefined } : form,
        ),
        install: {
          ...p.app.install,
          shortcuts: p.app.install.shortcuts?.filter((link) => link.page !== id),
        },
      };
      return relink(
        { ...p, app, pages: p.pages.filter((pg) => pg.id !== id) },
        `/${page.slug}`,
        "/",
      );
    }),
  applyTemplate: (id) => {
    // A template replaces the layout, not the business: keep data, uploads and saved sections.
    const current = get().project;
    const p = createProject(id);
    // A business template brings its collections and app; an existing app wins,
    // and the template's form sections for an app that isn't there are dropped.
    if (current.collections?.length) {
      const slugs = new Set(current.collections.map((c) => c.slug));
      p.collections = [
        ...current.collections,
        ...(p.collections ?? []).filter((c) => !slugs.has(c.slug)),
      ];
    }
    if (current.savedSections?.length) p.savedSections = current.savedSections;
    if (current.app) p.app = current.app;
    const kept = new Set((p.collections ?? []).map((c) => c.id));
    if (
      p.app?.tables.some((t) =>
        t.fields.some((f) => f.collection && !kept.has(f.collection)),
      )
    )
      delete p.app;
    const forms = new Set((p.app?.forms ?? []).map((f) => f.id));
    const keep = (s: Section) =>
      !(s.type === "app" && !forms.has(s.appForm ?? "")) &&
      !(s.type === "collection" && !kept.has(s.listing?.collection ?? "")) &&
      sectionAppForms(s).every((f) => forms.has(f)) &&
      sectionCollections(s).every((c) => kept.has(c));
    p.pages = p.pages.map((pg) => ({
      ...pg,
      sections: pg.sections.filter(keep),
    }));
    p.assets = [
      ...current.assets,
      ...p.assets.filter((a) => !current.assets.some((x) => x.url === a.url)),
    ];
    get().importProject(p);
  },
  importProject: (imported) => {
    const before = get().project;
    get().commit(() => upgradeProject(imported));
    const project = get().project;
    // A refused import leaves the open project (and its page) as it was.
    if (project === before) return;
    set({
      activePage: project.pages[0].id,
      selected: null,
      selectedBlock: null,
    });
  },
  openProject: (opened) => {
    get().importProject(opened);
    lastCommit = { key: "", at: 0 };
    set({ past: [], future: [] });
  },
  undo: () => {
    const s = get();
    const project = s.past.at(-1);
    if (!project) return;
    // Typing straight after an undo starts a new step, not the undone one.
    lastCommit = { key: "", at: 0 };
    set({
      project,
      past: s.past.slice(0, -1),
      future: [s.project, ...s.future],
      saveError: persist(project),
      savedAt: Date.now(),
      ...validSelection(project, s.activePage, s.selected, s.selectedBlock),
    });
  },
  redo: () => {
    const s = get();
    const project = s.future[0];
    if (!project) return;
    lastCommit = { key: "", at: 0 };
    set({
      project,
      past: [...s.past, s.project],
      future: s.future.slice(1),
      saveError: persist(project),
      savedAt: Date.now(),
      ...validSelection(project, s.activePage, s.selected, s.selectedBlock),
    });
  },
}));
