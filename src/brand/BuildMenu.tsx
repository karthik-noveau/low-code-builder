import { useEffect, useRef, useState } from "react";
import { Icon } from "../studio/Icon";
import { collections } from "./content";
import { BUSINESS_TYPES as BUILD_TYPES } from "./business-types";
import "./build-menu.css";

/**
 * The header's "Build" menu: pick a kind of business on the left, and the
 * right side shows its template, what it does out of the box, and a way in.
 */
export function BuildMenu() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState(BUILD_TYPES[0].id);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const type = BUILD_TYPES.find((item) => item.id === current)!;
  const template = collections.find((item) => item.id === current)!;
  const half = Math.ceil(BUILD_TYPES.length / 2);

  const item = (entry: (typeof BUILD_TYPES)[number]) => {
    const art = collections.find((c) => c.id === entry.id);
    return (
      <a
        key={entry.id}
        className="pub-build-item"
        href={`/templates/${entry.id}`}
        aria-current={entry.id === current ? "true" : undefined}
        onMouseEnter={() => setCurrent(entry.id)}
        onFocus={() => setCurrent(entry.id)}
      >
        {art && <img src={art.image} alt="" loading="lazy" />}
        <span>
          <b>{entry.label}</b>
          <small>{entry.hint}</small>
        </span>
      </a>
    );
  };

  return (
    <div className="pub-build" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="pub-build-trigger"
        aria-expanded={open}
        aria-controls="build-menu"
        onClick={() => setOpen(!open)}
      >
        Build <Icon name="down" size={13} />
      </button>
      {open && (
        <div className="pub-build-panel" id="build-menu">
          <div className="pub-container pub-build-grid">
            <nav className="pub-build-list" aria-label="Kinds of business">
              {BUILD_TYPES.slice(0, half).map(item)}
            </nav>
            <nav className="pub-build-list" aria-label="More kinds of business">
              {BUILD_TYPES.slice(half).map(item)}
            </nav>
            <section className="pub-build-preview" aria-live="polite">
              <img src={template.image} alt="" />
              <div>
                <span className="pub-build-kicker">
                  Template · {template.name}
                </span>
                <h3>{type.label}</h3>
                <p>{template.subtitle}</p>
                <ul>
                  {template.works.map((work) => (
                    <li key={work}>
                      <Icon name="check" size={12} />
                      {work}
                    </li>
                  ))}
                </ul>
                <div className="pub-build-actions">
                  <a
                    className="pub-btn pub-btn-primary pub-btn-small"
                    href={`/new?template=${template.id}`}
                  >
                    Start with {template.name}
                  </a>
                  <a
                    className="pub-btn pub-btn-ghost pub-btn-small"
                    href={`/templates/${template.id}`}
                  >
                    Preview
                  </a>
                </div>
              </div>
            </section>
            <div className="pub-build-foot">
              <a href="/new?template=blank">
                <Icon name="plus" size={14} /> Start blank
              </a>
              <a href="/templates">See all templates</a>
              <span className="pub-build-gap" />
              <a href="/migrate">
                Moving from Shopify or Wix? <b>Import your store</b>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
