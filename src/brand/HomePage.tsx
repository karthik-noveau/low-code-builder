import { useEffect, useState, type FormEvent } from "react";
import { Arrow } from "./Brand";
import { Icon } from "../studio/Icon";
import { collections } from "./content";
import { Shell } from "./Shell";
import {
  BUSINESS_TYPES,
  businessPhoto as photo,
  businessThumb as thumb,
} from "./business-types";
import { useSession } from "./useSession";
import type { TemplateId } from "../studio/model";
import "./home.css";

const LINKS: [string, string, string, string, string][] = [
  [
    "chart",
    "Pricing",
    "Free to start. No card needed.",
    "/pricing",
    "See pricing",
  ],
  [
    "store",
    "Moving over",
    "Bring your store from Shopify or Wix.",
    "/migrate",
    "Import your store",
  ],
  ["globe", "Help", "Guides for every step.", "/help", "Open the guides"],
];

/**
 * The front door for visitors: name the business, pick what it does, and start
 * from a template that already works. Signed-in people go to their workspace.
 */
export function HomePage() {
  const session = useSession();
  const [picked, setPicked] = useState<TemplateId>("botanical");
  const [name, setName] = useState("");
  // Only photos someone has picked are downloaded; the rest are ~700 KB each.
  const [shown, setShown] = useState<TemplateId[]>(["botanical"]);
  const warm = (id: TemplateId) =>
    setShown((list) => (list.includes(id) ? list : [...list, id]));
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
      <section className="hm-hero">
        {BUSINESS_TYPES.filter(
          (item) => item.id === picked || shown.includes(item.id),
        ).map((item) => (
          <img
            key={item.id}
            className="hm-hero-photo"
            data-on={item.id === picked}
            src={photo(item.id)}
            alt=""
          />
        ))}
        <form className="pub-container hm-hero-inner" onSubmit={start}>
          <p className="hm-eyebrow">Name it. Pick it. Publish it.</p>
          <h1>
            What's your <span>business called?</span>
          </h1>
          <div className="hm-bar">
            <label className="hm-sr" htmlFor="home-name">
              Business name
            </label>
            <input
              id="home-name"
              name="business"
              autoComplete="organization"
              maxLength={80}
              placeholder="Type your business name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <label className="hm-sr" htmlFor="home-type">
              Kind of business
            </label>
            <select
              id="home-type"
              value={picked}
              onChange={(event) => setPicked(event.target.value as TemplateId)}
            >
              {BUSINESS_TYPES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label.toLowerCase()}
                </option>
              ))}
            </select>
            <button className="hm-build">
              Build it <Arrow />
            </button>
          </div>
          <div className="hm-gets" aria-live="polite">
            <p>
              Your <b>{type.label.toLowerCase()}</b> comes with
            </p>
            <ul>
              {template.works.map((work) => (
                <li key={work}>
                  <span>
                    <Icon name="check" size={10} />
                  </span>
                  {work}
                </li>
              ))}
            </ul>
          </div>
          <p className="hm-meta">
            <span>
              Your site: <b>{address}.skynoveau.site</b>
            </span>
            <span>Template · {template.name}</span>
            <a href={`/templates/${picked}`}>
              Preview this template <Arrow />
            </a>
          </p>
          <fieldset className="hm-strip">
            <legend className="hm-sr">What kind of business is it?</legend>
            {BUSINESS_TYPES.map((item) => (
              <label
                key={item.id}
                className="hm-type"
                onPointerEnter={() => warm(item.id)}
                onFocus={() => warm(item.id)}
              >
                <input
                  type="radio"
                  name="business-type"
                  value={item.id}
                  checked={picked === item.id}
                  onChange={() => setPicked(item.id)}
                />
                <img src={thumb(item.id)} alt="" loading="lazy" />
                <span>{item.label}</span>
              </label>
            ))}
          </fieldset>
        </form>
      </section>

      <section className="pub-container hm-tools">
        <div className="hm-head">
          <p className="hm-pill">
            <span>
              <Icon name="check" size={10} />
            </span>
            Included with every site
          </p>
          <h2>
            Every website comes with <span>the tools to run it.</span>
          </h2>
          <p>
            No plugins to find and nothing to wire up. They work the moment you
            publish.
          </p>
        </div>
        <div className="hm-bento">
          <article className="hm-tile hm-tile-store">
            <div className="hm-vis" aria-hidden="true">
              <div className="hm-product">
                <img src="/images/plant-1.jpg" alt="" loading="lazy" />
                <div>
                  <p>
                    <b>Fern basket</b>₹1,200 · 8 left
                  </p>
                  <span>Add to cart</span>
                </div>
              </div>
            </div>
            <div className="hm-tile-text">
              <h3>
                <Icon name="store" size={16} />
                Store
              </h3>
              <p>Products, stock, cart, checkout and orders.</p>
            </div>
          </article>
          <article className="hm-tile">
            <div className="hm-vis" aria-hidden="true">
              <div className="hm-slots">
                <span>10:00</span>
                <span data-on>11:00</span>
                <span data-off>12:30</span>
                <span>14:00</span>
                <span>15:30</span>
                <span data-off>17:00</span>
              </div>
            </div>
            <div className="hm-tile-text">
              <h3>
                <Icon name="calendar" size={16} />
                Bookings
              </h3>
              <p>Time slots, seats and tables that fill up.</p>
            </div>
          </article>
          <article className="hm-tile">
            <div className="hm-vis" aria-hidden="true">
              <div className="hm-rows">
                <p>
                  Order #1042<em>Approved</em>
                </p>
                <p>
                  Order #1043<em data-wait>Waiting</em>
                </p>
                <p>
                  Order #1044<em>Approved</em>
                </p>
              </div>
            </div>
            <div className="hm-tile-text">
              <h3>
                <Icon name="layers" size={16} />
                Business app
              </h3>
              <p>Forms, records, approvals and totals.</p>
            </div>
          </article>
          <article className="hm-tile">
            <div className="hm-vis" aria-hidden="true">
              <div className="hm-bars">
                {[35, 52, 44, 70, 60, 92].map((h, i) => (
                  <span key={i} style={{ height: `${h}%` }} data-on={i === 5} />
                ))}
              </div>
            </div>
            <div className="hm-tile-text">
              <h3>
                <Icon name="chart" size={16} />
                Insights
              </h3>
              <p>Visitors, sources and sales in one view.</p>
            </div>
          </article>
          <article className="hm-tile">
            <div className="hm-vis" aria-hidden="true">
              <div className="hm-domain">
                <Icon name="lock" size={13} />
                fernandco.com
              </div>
            </div>
            <div className="hm-tile-text">
              <h3>
                <Icon name="globe" size={16} />
                Your own domain
              </h3>
              <p>Connect it and HTTPS is set up for you.</p>
            </div>
          </article>
          <article className="hm-tile hm-tile-wide">
            <div className="hm-tile-text">
              <h3>
                <Icon name="undo" size={16} />
                Safe publishing
              </h3>
              <p>Every release kept. Roll back in one click.</p>
            </div>
            <div className="hm-vis" aria-hidden="true">
              <div className="hm-publish">
                <span>Publish</span>
                <em>Live</em>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="pub-container hm-close">
        <div className="hm-close-main">
          <h2>
            Your website could be live <span>by tonight.</span>
          </h2>
          <p>Free to start. No card needed.</p>
          <a className="hm-close-btn" href="/signup">
            Start building <Arrow />
          </a>
        </div>
        <nav className="hm-close-links" aria-label="More about Skynoveau">
          {LINKS.map(([icon, label, title, href, action]) => (
            <a key={href} href={href}>
              <span className="hm-close-icon">
                <Icon name={icon} size={16} />
              </span>
              <span>
                <small>{label}</small>
                <b>{title}</b>
              </span>
              <span className="hm-sr">{action}</span>
              <Arrow />
            </a>
          ))}
        </nav>
      </section>
    </Shell>
  );
}
