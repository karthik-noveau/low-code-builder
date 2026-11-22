import { useEffect, useState, type FormEvent } from "react";
import { Arrow } from "./Brand";
import { Icon } from "../studio/Icon";
import { collections } from "./content";
import { Shell, FinalCTA } from "./Shell";
import { BUSINESS_TYPES } from "./business-types";
import { useSession } from "./useSession";
import type { TemplateId } from "../studio/model";
import "./home.css";

const INCLUDED: [string, string, string][] = [
  ["store", "Store", "Products, stock, cart, checkout and orders."],
  ["phone", "Bookings", "Time slots, seats and tables that fill up."],
  ["layers", "Business app", "Forms, records, approvals and totals."],
  ["chart", "Insights", "Visitors, sources and sales in one view."],
  ["globe", "Your own domain", "Connect it and HTTPS is set up for you."],
  ["undo", "Safe publishing", "Every release kept. Roll back in one click."],
];

/**
 * The front door for visitors: pick the kind of business, name it, and start
 * from a template that already works. Signed-in people go to their workspace.
 */
export function HomePage() {
  const session = useSession();
  const [picked, setPicked] = useState<TemplateId>("botanical");
  const [name, setName] = useState("");
  useEffect(() => {
    if (session.account) location.replace("/workspace");
  }, [session.account]);
  const type = BUSINESS_TYPES.find((item) => item.id === picked)!;
  const template = collections.find((item) => item.id === picked)!;
  // The address the site would get, from the name as it is typed.
  const address =
    name
      .trim()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || template.id;
  const start = (event: FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams({ template: picked });
    if (name.trim()) params.set("name", name.trim().slice(0, 80));
    location.assign(`/signup?${params}`);
  };
  return (
    <Shell path="/">
      <section className="pub-container home-hero">
        <form className="home-pick" onSubmit={start}>
          <p className="home-kicker">Skynoveau Builder</p>
          <h1>
            Pick your business.
            <span>We'll build the rest.</span>
          </h1>
          <fieldset>
            <legend>What kind of business is it?</legend>
            <div className="home-types">
              {BUSINESS_TYPES.map((item) => {
                const art = collections.find((c) => c.id === item.id);
                return (
                  <label key={item.id} className="home-type">
                    <input
                      type="radio"
                      name="business-type"
                      value={item.id}
                      checked={picked === item.id}
                      onChange={() => setPicked(item.id)}
                    />
                    {art && <img src={art.image} alt="" />}
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="home-go">
            <label className="home-name">
              <span>Business name</span>
              <input
                name="business"
                autoComplete="organization"
                maxLength={80}
                placeholder="e.g. Fern & Co."
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button className="home-start">
              Start building <Arrow />
            </button>
          </div>
          <p className="home-small">
            Free to start. No card needed. Have an account?{" "}
            <a href="/login">Log in</a>
          </p>
        </form>
        <aside className="home-preview" aria-live="polite">
          <div className="home-browser">
            <div className="home-browser-bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>{address}.skynoveau.site</span>
            </div>
            <div className="home-browser-shot">
              <img src={template.image} alt="" />
              <strong>{name.trim() || template.name}</strong>
            </div>
          </div>
          <div className="home-preview-body">
            <span className="home-preview-kicker">
              Template · {template.name}
            </span>
            <h2>{type.label}</h2>
            <p>{template.subtitle}</p>
            <ul>
              {template.works.map((work) => (
                <li key={work}>
                  <Icon name="check" size={12} />
                  {work}
                </li>
              ))}
            </ul>
            <a className="home-preview-link" href={`/templates/${picked}`}>
              Preview this template <Arrow />
            </a>
          </div>
        </aside>
      </section>

      <section className="pub-container home-section">
        <div className="home-head">
          <h2>
            Every website comes with
            <span>the tools to run it.</span>
          </h2>
          <p>
            No plugins to find and nothing to wire up. They work the moment you
            publish.
          </p>
        </div>
        <div className="home-included">
          {INCLUDED.map(([icon, title, body]) => (
            <article key={title}>
              <span className="home-icon">
                <Icon name={icon} size={18} />
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="pub-container home-section home-more">
        <a className="home-tile home-tile-dark" href="/pricing">
          <span className="home-tile-label">Pricing</span>
          <h3>Free to start. No card needed.</h3>
          <p>
            Every template, the editor and publishing. See what hosting costs.
          </p>
          <span className="home-tile-go">
            See pricing <Arrow />
          </span>
        </a>
        <a className="home-tile" href="/migrate">
          <span className="home-tile-label">Moving over</span>
          <h3>Bring your store from Shopify or Wix.</h3>
          <p>Products and customers come across in a few minutes.</p>
          <span className="home-tile-go">
            Import your store <Arrow />
          </span>
        </a>
        <a className="home-tile" href="/help">
          <span className="home-tile-label">Help</span>
          <h3>Guides for every step.</h3>
          <p>From your first draft to going live on your own domain.</p>
          <span className="home-tile-go">
            Open the guides <Arrow />
          </span>
        </a>
      </section>

      <FinalCTA />
    </Shell>
  );
}
