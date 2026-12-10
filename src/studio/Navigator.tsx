import { Fragment, useState, type DragEvent, type ReactNode } from "react";
import { useStudio } from "./store";
import { Icon } from "./Icon";
import { IconButton } from "./ui";
import { ActionMenu } from "./ActionMenu";
import { sectionIcon, type Section } from "./model";
import { lockNotice } from "../blocks/lock";
import {
  placeSectionAt,
  type Notify,
  type SectionList,
} from "../blocks/editor/actions";

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export function Navigator({
  view = "pages",
  onView,
  layers,
  onNavigate,
  hovered,
  onHover,
  onSelect,
  onPageSettings,
  onAddPage,
  onAdd,
  onAddBlock,
  onStyles,
  onMedia,
  onHelp,
  onTemplates,
  onSaved,
  onData,
  onInbox,
  onApp,
  onReview,
  issueCount,
  onClose,
  notify,
  onSettings,
  activeTool = null,
  onCommands,
}: {
  /** The site map (pages and sections) or the open page's layers. */
  view?: "pages" | "layers";
  onView?: (view: "pages" | "layers") => void;
  layers?: ReactNode;
  /** Opens the Add panel on its Blocks tab. */
  onAddBlock?: () => void;
  onNavigate: (id: string, keepNavigator?: boolean) => void;
  hovered?: string | null;
  onHover?: (id: string | null) => void;
  onSelect: (id: string) => void;
  onPageSettings: () => void;
  onAddPage: () => void;
  onAdd: () => void;
  onStyles: () => void;
  onMedia: () => void;
  onHelp: () => void;
  onTemplates: () => void;
  onSaved: () => void;
  onData: () => void;
  onInbox: () => void;
  /** Opens the business app builder. */
  onApp?: () => void;
  onReview: () => void;
  issueCount: number;
  onClose: () => void;
  notify: Notify;
  /** Opens site settings (the rail's last item). */
  onSettings?: () => void;
  /** The open utility panel, so its rail item shows as active. */
  activeTool?: "theme" | "assets" | "settings" | null;
  /** Opens the command menu (⌘K). */
  onCommands?: () => void;
}) {
  const store = useStudio();
  const { project } = store;
  const [query, setQuery] = useState("");
  /** The section being dragged, and where it would land. */
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<{
    row: string;
    zone: "before" | "after";
  } | null>(null);
  const search = query.trim().toLowerCase();
  const matches = (section: Section) =>
    `${section.name} ${section.title} ${section.body}`
      .toLowerCase()
      .includes(search);
  const pages = project.pages.filter(
    (page) =>
      !search ||
      `${page.name} /${page.slug}`.toLowerCase().includes(search) ||
      page.sections.some(matches),
  );
  const navigate = (id: string, keepNavigator = false) => {
    onNavigate(id, keepNavigator);
  };
  const select = (id: string, pageId?: string) => {
    if (pageId && pageId !== store.activePage) navigate(pageId);
    onSelect(id);
  };
  const endDrag = () => {
    setDragging(null);
    setOver(null);
  };
  /** Drops the dragged section into a list (see placeSectionAt) and selects it. */
  const place = (
    list: SectionList,
    target?: string,
    zone?: "before" | "after",
  ) => {
    const moved = dragging;
    endDrag();
    if (moved && placeSectionAt(moved, list, notify, target, zone))
      onSelect(moved);
  };
  /** The end of a list (or an empty one) while a section is dragged. */
  const listEnd = (list: SectionList, label: string) => {
    const id = `end:${list}`;
    return (
      <div
        className={`layers-list-end outline-drop-end ${over?.row === id ? "is-over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (over?.row !== id) setOver({ row: id, zone: "after" });
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setOver((o) => (o?.row === id ? null : o));
        }}
        onDrop={(event) => {
          event.preventDefault();
          place(list);
        }}
      >
        {label}
      </div>
    );
  };
  const row = (
    s: Section,
    index: number,
    sections: Section[],
    pageId?: string,
    /** The list it can be dragged within and out of (the open page's or a shared one). */
    list?: SectionList,
  ) => (
    <div
      key={s.id}
      className={`outline-row ${store.selected === s.id ? "selected" : ""} ${hovered === s.id ? "is-hovered" : ""} ${s.hidden ? "is-hidden" : ""} ${dragging === s.id ? "is-dragging" : ""} ${over?.row === s.id ? `drop-${over.zone}` : ""}`}
      onPointerEnter={() => onHover?.(s.id)}
      onPointerLeave={() => onHover?.(null)}
      draggable={!!list && !search}
      onDragStart={(event) => {
        if (s.root?.locked) {
          event.preventDefault();
          notify("Locked. Unlock it in Layers to move it.");
          return;
        }
        event.dataTransfer.setData("text/forma-section", s.id);
        event.dataTransfer.effectAllowed = "move";
        // After the browser has taken the drag image: drop targets appear.
        setTimeout(() => setDragging(s.id));
      }}
      onDragEnd={endDrag}
      onDragOver={(event: DragEvent) => {
        if (!list || !dragging) return;
        event.preventDefault();
        const r = event.currentTarget.getBoundingClientRect();
        const zone =
          r.height && event.clientY - r.top < r.height / 2 ? "before" : "after";
        if (over?.row !== s.id || over.zone !== zone)
          setOver({ row: s.id, zone });
      }}
      onDrop={(event) => {
        if (!list || !dragging) return;
        event.preventDefault();
        place(list, s.id, over?.row === s.id ? over.zone : "after");
      }}
    >
      <button
        className="outline-select"
        aria-label={`Select ${s.name}`}
        aria-pressed={store.selected === s.id}
        title={s.title ? `${s.name} · ${s.title}` : s.name}
        onClick={() => select(s.id, pageId)}
      >
        <Icon name={sectionIcon(s)} size={14} />
        <span>{s.name}</span>
        {s.root?.locked && <Icon name="lock" size={12} />}
        {s.hidden && <Icon name="eyeOff" size={12} />}
      </button>
      <ActionMenu
        label={`Actions for ${s.name}`}
        actions={[
          {
            label: s.hidden ? "Show section" : "Hide section",
            icon: s.hidden ? "eye" : "eyeOff",
            run: () => store.updateSection(s.id, { hidden: !s.hidden }),
          },
          {
            label: "Duplicate section",
            icon: "copy",
            run: () => {
              if (pageId) navigate(pageId);
              const id = store.duplicateSection(s.id);
              if (!id) return;
              onSelect(id);
              notify("Section duplicated");
            },
          },
          {
            label: "Save to library",
            icon: "folder",
            run: () => {
              store.saveSection(s.id);
              notify(`${s.name} saved. Find it in Saved sections.`);
            },
          },
          {
            label: "Move up",
            icon: "up",
            disabled: index === 0 || !!s.root?.locked,
            run: () => store.moveSection(s.id, -1),
          },
          {
            label: "Move down",
            icon: "down",
            disabled: index === sections.length - 1 || !!s.root?.locked,
            run: () => store.moveSection(s.id, 1),
          },
          {
            label: "Delete section",
            icon: "trash",
            danger: true,
            run: () => {
              const locked =
                s.root && lockNotice(s.root, s.root.id, "delete", s.name);
              if (locked) return notify(locked);
              if (store.removeSection(s.id))
                notify("Section deleted. Use Undo to restore it.");
            },
          },
        ]}
      />
    </div>
  );
  const shared = [...project.header, ...project.footer].filter(
    (s) => !search || matches(s),
  );
  const page =
    project.pages.find((p) => p.id === store.activePage) ?? project.pages[0];
  const pageIndex = project.pages.indexOf(page);
  const hiddenCount = page.sections.filter((s) => s.hidden).length;
  /** The site map shows while searching, even from Layers. */
  const showMap = view === "pages" || !!search;
  const railItem = (
    label: string,
    icon: Parameters<typeof Icon>[0]["name"],
    run: () => void,
    active = false,
    extra?: ReactNode,
  ) => (
    <button
      type="button"
      className={`rail-item ${active ? "is-active" : ""}`}
      aria-pressed={active}
      onClick={run}
      title={label}
    >
      <Icon name={icon} size={18} />
      <span>{label}</span>
      {extra}
    </button>
  );
  return (
    <aside className="site-navigator has-rail" aria-label="Website navigator">
      <nav className="editor-rail" aria-label="Editor tools">
        <div className="rail-views" role="tablist" aria-label="Show">
          {(["layers", "pages"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              className={`rail-item ${view === v && !activeTool ? "is-active" : ""}`}
              onClick={() => onView?.(v)}
            >
              <Icon name={v === "pages" ? "pages" : "layers"} size={18} />
              <span>{v === "pages" ? "Pages" : "Layers"}</span>
            </button>
          ))}
        </div>
        <hr />
        {railItem("Styles", "palette", onStyles, activeTool === "theme")}
        {railItem("Media", "image", onMedia, activeTool === "assets")}
        <button
          type="button"
          className="rail-item"
          onClick={onSaved}
          title="Saved sections"
        >
          <Icon name="folder" size={18} />
          <span>
            Saved<span className="sr-only"> sections</span>
          </span>
          <small
            className={`rail-count${project.savedSections?.length ? "" : " is-zero"}`}
          >
            {project.savedSections?.length || 0}
          </small>
        </button>
        <hr />
        <button
          type="button"
          className="rail-item"
          onClick={onData}
          title="Data"
        >
          <Icon name="columns" size={18} />
          <span>Data</span>
          <small
            className={`rail-count${project.collections?.length ? "" : " is-zero"}`}
          >
            {project.collections?.length || 0}
          </small>
        </button>
        {railItem("Inbox", "mail", onInbox)}
        {onApp && railItem("App", "activity", onApp)}
        <span className="rail-grow" />
        <button
          type="button"
          className="rail-item"
          onClick={onReview}
          aria-label={
            issueCount > 0
              ? `Review site, ${issueCount} ${issueCount === 1 ? "issue" : "issues"}`
              : "Review site"
          }
          title="Review site"
        >
          <Icon name={issueCount ? "checklist" : "check"} size={18} />
          <span aria-hidden="true">Review</span>
          {issueCount > 0 && (
            <b className="rail-badge" aria-hidden="true">
              {issueCount}
            </b>
          )}
        </button>
        {onSettings &&
          railItem(
            "Settings",
            "settings",
            onSettings,
            activeTool === "settings",
          )}
        <div className="rail-mini">
          <IconButton icon="grid" label="Templates" onClick={onTemplates} />
          <IconButton icon="help" label="Help" onClick={onHelp} />
          <IconButton icon="panel" label="Hide site map" onClick={onClose} />
        </div>
      </nav>
      <div className="navigator-panel">
        <div className="navigator-head">
          <div className="navigator-page-picker">
            <label className="page-dropdown">
              <Icon name={pageIndex === 0 ? "home" : "pages"} size={15} />
              <span className="page-dropdown-text">
                <strong>{page.name}</strong>
                <small>{pageIndex === 0 ? "/" : `/${page.slug}`}</small>
              </span>
              <Icon name="down" size={13} />
              <select
                aria-label="Current page"
                value={page.id}
                onChange={(e) => navigate(e.target.value)}
              >
                {project.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="navigator-add"
              onClick={onAdd}
              aria-label="Insert a section"
              title="Add a section"
            >
              <Icon name="plus" size={17} />
            </button>
          </div>
          <div className="navigator-search">
            <Icon name="search" size={15} />
            <input
              aria-label="Find pages or sections"
              placeholder="Search or jump to…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.stopPropagation();
                if (query) setQuery("");
                else event.currentTarget.blur();
              }}
            />
            {query ? (
              <IconButton
                icon="x"
                label="Clear navigator search"
                onClick={() => setQuery("")}
              />
            ) : (
              <button
                type="button"
                className="navigator-kbd"
                onClick={onCommands}
                title="Find anything, do anything"
                aria-label="Open the command menu"
                tabIndex={-1}
              >
                {isMac ? "⌘K" : "Ctrl K"}
              </button>
            )}
          </div>
        </div>
        {view === "layers" && (
          // Hidden, not removed, while searching: open rows stay open.
          <div className="navigator-scroll" hidden={showMap}>
            {layers}
          </div>
        )}
        <div
          className="navigator-scroll navigator-pages-view"
          hidden={!showMap}
        >
          {search ? (
            <>
              <div className="navigator-group-label">
                <span>Search results</span>
              </div>
              <div className="navigator-pages">
                {pages.map((p) => {
                  const sections = p.sections.filter(matches);
                  return (
                    <div className="navigator-page-group" key={p.id}>
                      <div className="navigator-page-row">
                        <button
                          className="navigator-page-select"
                          title={`${p.name} · /${p.slug}`}
                          onClick={() => navigate(p.id)}
                        >
                          <Icon
                            name={
                              project.pages.indexOf(p) === 0 ? "home" : "pages"
                            }
                            size={15}
                          />
                          <strong>{p.name}</strong>
                        </button>
                      </div>
                      <div className="page-outline">
                        {sections.map((s) =>
                          row(s, p.sections.indexOf(s), p.sections, p.id),
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {shared.length > 0 && (
                <div className="navigator-shared">
                  <div className="navigator-group-label">
                    <span>On every page</span>
                  </div>
                  {shared.map((s) => {
                    const list = project.header.includes(s)
                      ? "header"
                      : "footer";
                    const all = project[list];
                    return row(s, all.indexOf(s), all, undefined, list);
                  })}
                </div>
              )}
              {!pages.length && !shared.length && (
                <div className="navigator-empty">
                  <strong>No matches</strong>
                  <p>Try a page name, section, or a word from your content.</p>
                  <button onClick={() => setQuery("")}>Clear search</button>
                </div>
              )}
            </>
          ) : (
            <>
              {(project.header.length + project.footer.length > 0 ||
                dragging) && (
                <div className="navigator-shared">
                  <div className="navigator-group-label">
                    <span>On every page</span>
                    <Icon name="globe" size={13} />
                  </div>
                  {(["header", "footer"] as const).map((list) => {
                    const all = project[list];
                    return [
                      ...all.map((s) =>
                        row(s, all.indexOf(s), all, undefined, list),
                      ),
                      dragging && (
                        <Fragment key={`end:${list}`}>
                          {listEnd(
                            list,
                            `Drop here: ${list === "header" ? "top" : "bottom"} of every page`,
                          )}
                        </Fragment>
                      ),
                    ];
                  })}
                </div>
              )}
              <div className="navigator-page-group current">
                <div className="navigator-group-label">
                  <span>This page · {page.sections.length}</span>
                  <ActionMenu
                    label={`Actions for ${page.name}`}
                    actions={[
                      {
                        label: "Page settings & SEO",
                        icon: "settings",
                        run: () => onPageSettings(),
                      },
                      {
                        label: "Add page",
                        icon: "plus",
                        run: onAddPage,
                      },
                      {
                        label: "Duplicate page",
                        icon: "copy",
                        run: () => {
                          const id = store.duplicatePage(page.id);
                          if (id) navigate(id);
                          notify("Page duplicated with all its sections");
                        },
                      },
                      {
                        label: "Move page up",
                        icon: "up",
                        disabled: pageIndex <= 1,
                        run: () => store.movePage(page.id, -1),
                      },
                      {
                        label: "Move page down",
                        icon: "down",
                        disabled:
                          pageIndex === 0 ||
                          pageIndex === project.pages.length - 1,
                        run: () => store.movePage(page.id, 1),
                      },
                      {
                        label: "Delete page",
                        icon: "trash",
                        danger: true,
                        disabled: pageIndex === 0,
                        run: () => {
                          store.removePage(page.id);
                          notify("Page deleted. Use Undo to restore it.");
                        },
                      },
                    ]}
                  />
                </div>
                <div className="page-outline">
                  {page.sections.map((s, i) =>
                    row(s, i, page.sections, page.id, "page"),
                  )}
                  {dragging &&
                    listEnd("page", `Drop here: only on ${page.name}`)}
                  {!page.sections.length && !dragging && (
                    <p className="outline-empty">
                      Your page is a blank canvas.
                    </p>
                  )}
                </div>
              </div>
              <div className="navigator-other-pages">
                <div className="navigator-group-label">
                  <span>Other pages</span>
                  <button
                    className="navigator-new-page"
                    onClick={onAddPage}
                    aria-label="Add page"
                  >
                    <Icon name="plus" size={14} />
                  </button>
                </div>
                {project.pages
                  .filter((p) => p.id !== page.id)
                  .map((p) => {
                    const at = project.pages.indexOf(p);
                    return (
                      <div className="navigator-page-row" key={p.id}>
                        <button
                          className="navigator-page-select"
                          title={`${p.name} · /${p.slug}`}
                          onClick={() => navigate(p.id)}
                        >
                          <Icon name={at === 0 ? "home" : "pages"} size={15} />
                          <strong>{p.name}</strong>
                          <small>{at === 0 ? "/" : `/${p.slug}`}</small>
                        </button>
                        <ActionMenu
                          label={`Actions for ${p.name}`}
                          actions={[
                            {
                              label: "Page settings & SEO",
                              icon: "settings",
                              run: () => {
                                navigate(p.id);
                                onPageSettings();
                              },
                            },
                            {
                              label: "Duplicate page",
                              icon: "copy",
                              run: () => {
                                const id = store.duplicatePage(p.id);
                                if (id) navigate(id);
                                notify("Page duplicated with all its sections");
                              },
                            },
                            {
                              label: "Move page up",
                              icon: "up",
                              disabled: at <= 1,
                              run: () => store.movePage(p.id, -1),
                            },
                            {
                              label: "Move page down",
                              icon: "down",
                              disabled:
                                at === 0 || at === project.pages.length - 1,
                              run: () => store.movePage(p.id, 1),
                            },
                            {
                              label: "Delete page",
                              icon: "trash",
                              danger: true,
                              disabled: at === 0,
                              run: () => {
                                store.removePage(p.id);
                                notify("Page deleted. Use Undo to restore it.");
                              },
                            },
                          ]}
                        />
                      </div>
                    );
                  })}
                {project.pages.length === 1 && (
                  <p className="outline-empty">
                    No other pages yet. Use + to add one.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
        <div className="navigator-foot">
          <div className="navigator-foot-actions">
            <button className="outline-add" onClick={onAdd}>
              <Icon name="plus" size={14} />
              Add section
            </button>
            {view === "layers" && onAddBlock && (
              <button className="outline-add" onClick={onAddBlock}>
                <Icon name="plus" size={14} />
                Add block
              </button>
            )}
          </div>
          <p className="navigator-count-line">
            {page.sections.length}{" "}
            {page.sections.length === 1 ? "section" : "sections"}
            {hiddenCount > 0 && ` · ${hiddenCount} hidden`}
          </p>
        </div>
      </div>
    </aside>
  );
}
