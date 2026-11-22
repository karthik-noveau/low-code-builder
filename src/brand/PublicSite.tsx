import { useState } from "react";
import { Icon } from "../studio/Icon";
import { Arrow } from "./Brand";
import { Shell, FinalCTA } from "./Shell";
import { TemplateArt } from "./TemplateArt";
import { Enterprise, Migrate } from "./EnterprisePages";
import { collections, faqs, guides } from "./content";
import { BRAND_SITE } from "./navigation";

function TemplateCard({ item }: { item: (typeof collections)[number] }) {
  return (
    <article className="pub-template" data-reveal>
      <a
        className="pub-template-visual"
        href={`/templates/${item.id}`}
        aria-label={`Preview ${item.name}`}
      >
        <span className="pub-art">
          <TemplateArt template={item.id} />
        </span>
        <span className="pub-template-cta">
          Preview <Arrow diagonal />
        </span>
      </a>
      <div className="pub-template-caption">
        <div>
          <span className="pub-template-kicker">{item.category}</span>
          <h3>
            <a href={`/templates/${item.id}`}>{item.name}</a>
          </h3>
          <p>{item.subtitle}</p>
          <ul className="pub-template-works" aria-label="Works out of the box">
            {item.works.map((work) => (
              <li key={work}>{work}</li>
            ))}
          </ul>
        </div>
        <div className="pub-palette" aria-hidden="true">
          {item.palette.map((color) => (
            <i key={color} style={{ backgroundColor: color }} />
          ))}
        </div>
      </div>
    </article>
  );
}
function Faq({ items }: { items: readonly (readonly string[])[] }) {
  return (
    <div className="pub-faq">
      {items.map(([question, answer]) => (
        <details key={question}>
          <summary>
            {question}
            <Icon name="plus" size={18} />
          </summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  );
}
function Templates() {
  const [category, setCategory] = useState("All templates");
  const [search, setSearch] = useState("");
  const shown = collections.filter(
    (item) =>
      (category === "All templates" || item.category === category) &&
      `${item.name} ${item.category} ${item.subtitle} ${item.works.join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <section className="pub-intro">
        <div className="pub-container">
          <span className="pub-eyebrow">
            <i /> The template collection
          </span>
          <h1>
            A head start.
            <br />
            <span className="pub-gradient-text">Your own style.</span>
          </h1>
          <p className="pub-intro-lead">
            Eleven working businesses, not mock-ups: a shop with checkout, a
            restaurant that takes orders, bookings for salons and home services,
            admissions, event tickets, gym plans and project enquiries. Choose
            one and make every part your own.
          </p>
        </div>
      </section>
      <section className="pub-container" style={{ paddingBottom: 40 }}>
        <div className="pub-toolbar">
          <div className="pub-segmented" aria-label="Template categories">
            {[
              "All templates",
              ...new Set(collections.map((item) => item.category)),
            ].map((item) => (
              <button
                aria-pressed={category === item}
                key={item}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <label className="pub-search">
            <Icon name="search" size={16} />
            <input
              aria-label="Search templates"
              placeholder="Find your starting point"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <div className="pub-count" aria-live="polite">
          {shown.length} template{shown.length === 1 ? "" : "s"}
        </div>
        <div className="pub-template-grid">
          {shown.map((item) => (
            <TemplateCard item={item} key={item.id} />
          ))}
        </div>
        {!shown.length && (
          <div className="pub-empty">
            <h2>Let's try another direction.</h2>
            <p>No templates match that search.</p>
            <button
              className="pub-btn pub-btn-primary"
              onClick={() => {
                setSearch("");
                setCategory("All templates");
              }}
            >
              See all templates <Arrow />
            </button>
          </div>
        )}
        <div className="pub-banner">
          <span className="pub-banner-icon">
            <Icon name="plus" size={22} />
          </span>
          <div>
            <h2>Or start with nothing but an idea.</h2>
            <p>A blank canvas. A full set of tools. All yours.</p>
          </div>
          <a className="pub-btn pub-btn-ghost" href="/new?template=blank">
            Start from scratch <Arrow />
          </a>
        </div>
      </section>
      <FinalCTA />
    </>
  );
}
function Pricing() {
  return (
    <>
      <section className="pub-intro">
        <div className="pub-container">
          <span className="pub-eyebrow">
            <i /> Simple by design
          </span>
          <h1>
            Room to build.
            <br />
            <span className="pub-gradient-text">Freedom to grow.</span>
          </h1>
          <p className="pub-intro-lead">
            Start making something without a subscription. Choose your hosting
            when you're ready to share it.
          </p>
        </div>
      </section>
      <section className="pub-container pub-pricing">
        <article className="pub-price is-featured" data-reveal>
          <span className="pub-label">Build & explore</span>
          <h2>The local workspace</h2>
          <div className="pub-price-amount">
            $0<span>to use on your computer</span>
          </div>
          <p>
            The complete editing and local publishing flow. No card. No trial
            countdown.
          </p>
          <a className="pub-btn pub-btn-primary" href="/signup">
            Create your workspace <Arrow />
          </a>
          <ul className="pub-checks">
            {[
              `All ${collections.length} business templates and a blank canvas`,
              "Visual editing and responsive previews",
              "Saved sites, drafts, and release history",
              "Publishing, earlier versions you can restore, and export",
            ].map((item) => (
              <li key={item}>
                <Icon name="check" size={15} />
                {item}
              </li>
            ))}
          </ul>
          <small>Local previews stay on this computer.</small>
        </article>
        <article className="pub-price" data-reveal>
          <span className="pub-label">Publish & grow</span>
          <h2>Hosting that fits</h2>
          <div className="pub-price-amount">Your choice.</div>
          <p>
            Take an export to your preferred static host, or configure the
            included AWS deployment.
          </p>
          <a className="pub-btn pub-btn-ghost" href="/help/hosting">
            Explore the options <Arrow />
          </a>
          <ul className="pub-checks">
            {[
              "Portable website files",
              "Your own infrastructure account",
              "Usage-based AWS services",
              "No required Skynoveau hosting subscription",
            ].map((item) => (
              <li key={item}>
                <Icon name="check" size={15} />
                {item}
              </li>
            ))}
          </ul>
          <small>
            Provider usage and stored data may incur charges. Cloud hosting is
            not enabled in the local workspace.
          </small>
        </article>
      </section>
      <section className="pub-section">
        <div className="pub-container">
          <div className="pub-section-head">
            <div>
              <span className="pub-label">The details, up front</span>
              <h2>A clear place to start.</h2>
            </div>
          </div>
          <div className="pub-qa">
            {[
              [
                "What is available today?",
                "Skynoveau is a website builder with a connected workspace and a store that uses test payments. There is no paid Skynoveau plan or managed hosting service in this version.",
              ],
              [
                "What does usage-based mean?",
                "The optional AWS setup uses services billed for requests, processing, stored data, and delivery. It has no always-running application server or provisioned database capacity. Your provider’s rates and usage determine your bill.",
              ],
              [
                "Can I build a store?",
                "Manage products, inventory and orders in the local store workspace. Checkout uses an explicit payment simulator; live payments still require a provider integration.",
              ],
              [
                "What are the workspace limits?",
                "The current workspace supports ten sites per account, fifty pages per site, and your last three published versions. Image and draft size limits help keep storage and publishing manageable.",
              ],
            ].map(([title, body]) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <FinalCTA />
    </>
  );
}
function Help() {
  const [search, setSearch] = useState("");
  const shown = guides.filter((guide) =>
    `${guide.title} ${guide.category} ${guide.steps.flat().join(" ")}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <>
      <section className="pub-intro">
        <div className="pub-container">
          <span className="pub-eyebrow">
            <i /> Help center
          </span>
          <h1>
            A little guidance.
            <br />
            <span className="pub-gradient-text">A lot of possibility.</span>
          </h1>
          <p className="pub-intro-lead">
            From your first page to your next big update.
          </p>
          <label className="pub-help-search">
            <Icon name="search" size={18} />
            <input
              className="pub-input"
              aria-label="Search guides"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Try “publish”, “images”, or “save”…"
            />
          </label>
        </div>
      </section>
      <section className="pub-container">
        <div className="pub-section-head" style={{ marginBottom: 24 }}>
          <div>
            <h2 style={{ fontSize: 28 }}>Explore the guides</h2>
          </div>
          <span className="pub-muted" aria-live="polite">
            {shown.length} guides
          </span>
        </div>
        <div className="pub-guides">
          {shown.map((guide, index) => (
            <a className="pub-guide" key={guide.id} href={`/help/${guide.id}`}>
              <span className="pub-guide-top">
                {String(index + 1).padStart(2, "0")} <Arrow diagonal />
              </span>
              <span className="pub-label">{guide.category}</span>
              <h3>{guide.title}</h3>
              <span className="pub-guide-time">{guide.time}</span>
            </a>
          ))}
        </div>
        {!shown.length && (
          <div className="pub-empty">
            <h3>No matching guides yet.</h3>
            <p>Try a shorter search, or browse all the guides.</p>
            <button
              className="pub-btn pub-btn-primary"
              onClick={() => setSearch("")}
            >
              Show all guides
            </button>
          </div>
        )}
      </section>
      <section className="pub-section">
        <div className="pub-container pub-split">
          <div className="pub-split-copy">
            <span className="pub-label">Quick answers</span>
            <h2>Good to know.</h2>
          </div>
          <Faq items={faqs} />
        </div>
      </section>
      <div className="pub-container" style={{ paddingBottom: 120 }}>
        <section className="pub-note">
          <span className="pub-banner-icon">
            <Icon name="folder" size={22} />
          </span>
          <div>
            <h2>Looking for your work?</h2>
            <p>
              Your saved sites are in your workspace. Your latest browser draft
              is still in the editor.
            </p>
          </div>
          <a className="pub-btn pub-btn-ghost" href="/workspace">
            Go to your workspace <Arrow />
          </a>
        </section>
      </div>
    </>
  );
}
function Guide({ id }: { id: string }) {
  const guide = guides.find((guide) => guide.id === id);
  if (!guide) return <NotFound />;
  return (
    <div className="pub-container pub-guide-layout">
      <aside className="pub-toc">
        <a className="pub-link" href="/help">
          ← All guides
        </a>
        <span className="pub-label">In this guide</span>
        <nav aria-label="Guide contents">
          {guide.steps.map(([title], index) => (
            <a key={title} href={`#step-${index + 1}`}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              {title}
            </a>
          ))}
        </nav>
        <a className="pub-btn pub-btn-ghost pub-btn-small" href="/editor">
          Open the editor <Arrow />
        </a>
      </aside>
      <article className="pub-article">
        <header>
          <span className="pub-label">
            {guide.category} · {guide.time}
          </span>
          <h1>{guide.title}</h1>
          <p>Follow the steps. Make it your own.</p>
        </header>
        {guide.steps.map(([title, text], index) => (
          <section
            className="pub-article-step"
            key={title}
            id={`step-${index + 1}`}
          >
            <span>{String(index + 1).padStart(2, "0")}</span>
            <div>
              <h2>{title}</h2>
              <p>{text}</p>
            </div>
          </section>
        ))}
        <div className="pub-article-cta">
          <h2>Ready to give it a try?</h2>
          <a className="pub-btn pub-btn-primary" href="/editor">
            Open the editor <Arrow />
          </a>
        </div>
      </article>
    </div>
  );
}

function Privacy() {
  return (
    <>
      <section className="pub-intro">
        <div className="pub-container">
          <span className="pub-eyebrow">
            <i /> Clear by design
          </span>
          <h1>
            Your work.
            <br />
            <span className="pub-gradient-text">Your data.</span>
          </h1>
          <p className="pub-intro-lead">
            A practical guide to how this version of Skynoveau handles your
            information.
          </p>
        </div>
      </section>
      <div className="pub-container" style={{ paddingBottom: 120 }}>
        <div className="pub-privacy-sections">
          {[
            [
              "Your drafts",
              "The editor saves your current draft in this browser. When you sign in to a workspace, saved drafts are associated with your account. The local workspace stores them on this computer. An AWS deployment stores them in the infrastructure account configured by its operator.",
            ],
            [
              "Your account",
              "Local passwords are stored as salted hashes. Session tokens are held in browser session storage and expire; signing out revokes the local session. The optional AWS setup uses Cognito for sign-in.",
            ],
            [
              "What publishing shares",
              "Publishing makes the pages and images in that release available at its website address. Editable project backups and your private draft library are not included. Local publishing creates a preview address on this computer.",
            ],
            [
              "Images and connected services",
              "Bundled and uploaded images are included in the published release. Remote image URLs are loaded from their providers. Website-editor forms and external checkout links use the services you choose. The local storefront stores carts, order details, customer addresses and form submissions in the local database. Its payment simulator does not collect card details, and its email previews are not sent.",
            ],
            [
              "Storage and recovery",
              "Clearing browser storage can remove your local draft. Keep an exported project backup for important work. Unpublishing removes the live route, but does not delete the saved draft or recall files visitors have already downloaded.",
            ],
            [
              "About this notice",
              "This describes the current local application and optional deployment architecture. A public operator must publish its own privacy policy, contact details, retention policy, and user-request process before offering the service to others.",
            ],
          ].map(([title, body]) => (
            <section key={title}>
              <h2>{title}</h2>
              <p>{body}</p>
            </section>
          ))}
        </div>
        <a className="pub-link" href="/help/save">
          Learn about saving and backups <Arrow />
        </a>
      </div>
    </>
  );
}
export function NotFound() {
  return (
    <section className="pub-container pub-404">
      <div className="pub-404-mark pub-gradient-text" aria-hidden="true">
        404
      </div>
      <h1>This page hasn't taken shape.</h1>
      <p>The address may have changed. Let's get you somewhere good.</p>
      <div className="pub-hero-actions">
        <a className="pub-btn pub-btn-primary" href={BRAND_SITE}>
          Back to Skynoveau <Arrow />
        </a>
        <a className="pub-btn pub-btn-ghost" href="/workspace">
          Your workspace
        </a>
      </div>
    </section>
  );
}
export function PublicSite({ path }: { path: string }) {
  const page =
    path === "/templates" ? (
      <Templates />
    ) : path === "/enterprise" ? (
      <Enterprise />
    ) : path === "/migrate" ? (
      <Migrate />
    ) : path === "/pricing" ? (
      <Pricing />
    ) : path === "/help" ? (
      <Help />
    ) : path.startsWith("/help/") ? (
      <Guide id={path.slice(6)} />
    ) : path === "/privacy" ? (
      <Privacy />
    ) : (
      <NotFound />
    );
  return <Shell path={path}>{page}</Shell>;
}
