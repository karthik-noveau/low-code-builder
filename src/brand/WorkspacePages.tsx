import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Icon } from "../studio/Icon";
import { useMotionSurface } from "./useMotionSurface";
import { MotionTabs } from "./MotionTabs";
import { Brand, Arrow } from "./Brand";
import { AppShell, PageHeading } from "./AppShell";
import { ago, loadNotices, type Notice } from "./activity";
import { TemplateArt } from "./TemplateArt";
import { BriefComposer } from "./BriefComposer";
import { buildBriefDraft, reviewSiteBrief, type SiteBrief } from "./site-brief";
import { SiteThumbnail } from "./SiteThumbnail";
import { collections } from "./content";
import { useSession } from "./useSession";
import { StartFrame } from "./StartPage";
import * as cloud from "../cloud/client";
import { createProject, storeSeed } from "../studio/templates";
import { createStore, type CatalogSetup } from "./create-store";
import { Website } from "../studio/Website";
import { slugify, type TemplateId, type Project } from "../studio/model";
import "./brand.css";
import "./public.css";

import { safeDestination } from "./navigation";

export function AuthPage({
  signup = false,
  callback = false,
}: {
  signup?: boolean;
  callback?: boolean;
}) {
  const session = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const params = new URLSearchParams(location.search);
  const next = safeDestination(params.get("next"));
  // Pages that sign you out on purpose say why, so it doesn't look like a crash.
  const notice =
    {
      "password-changed": "Password updated. Log in with your new password.",
      "signed-out": "You’ve been signed out everywhere. Log in to continue.",
      "account-deleted": "Your account and its data were deleted.",
    }[params.get("notice") || ""] || "";
  useEffect(() => {
    if (session.account) location.replace(next);
  }, [session.account, next]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const account = await cloud.signIn(
        signup ? "register" : "login",
        email,
        password,
      );
      if (account) location.assign(next);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please try again.");
      setBusy(false);
    }
  };
  const local = session.config.mode === "local";
  return (
    <StartFrame
      mirror
      ask={
        signup ? (
          <>
            <span className="start-ask">Have an account?</span>{" "}
            <a href={`/login?next=${encodeURIComponent(next)}`}>Log in</a>
          </>
        ) : (
          <>
            <span className="start-ask">New to Skynoveau Builder?</span>{" "}
            <a href="/signup">Create an account</a>
          </>
        )
      }
    >
      <p className="start-kicker">
        {callback ? "Welcome to Skynoveau Builder" : "Your website workspace"}
      </p>
      <h1>
        {signup ? "All of this." : "Welcome back."}
        <br />
        <span>{signup ? "One sign-up." : "Pick up where you left off."}</span>
      </h1>
      <h2 className="start-sr">
        {callback
          ? "Welcome to Skynoveau Builder"
          : signup
            ? "Create your workspace"
            : "Log in to your workspace"}
      </h2>
      {session.loading || (callback && !!session.account && !session.error) ? (
        <p className="start-status" role="status">
          <i /> Opening your workspace…
        </p>
      ) : !session.config.enabled ? (
        <div className="start-offline">
          <p className="start-note">
            The account service isn't connected right now. You can still create,
            edit, and export a website in this browser.
          </p>
          {session.error && (
            <p className="start-error" role="alert">
              {session.error}
            </p>
          )}
          <div className="start-go">
            <a className="start-primary" href="/new">
              Start a browser draft <Arrow />
            </a>
            {session.error && (
              <button
                type="button"
                className="start-link"
                onClick={() => location.reload()}
              >
                Try connecting again
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          {notice && !error && (
            <p className="start-notice" role="status">
              {notice}
            </p>
          )}
          {local ? (
            <>
              <label className="start-field">
                <span>Email address</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  autoFocus
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <div className="start-field">
                <span className="start-field-row">
                  <label htmlFor="workspace-password">Password</label>
                  {!signup && !callback && (
                    <a href="/account?forgot">Forgot password?</a>
                  )}
                </span>
                <span className="start-password">
                  <input
                    id="workspace-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete={signup ? "new-password" : "current-password"}
                    minLength={10}
                    maxLength={128}
                    required
                    placeholder={
                      signup ? "At least 10 characters" : "Your password"
                    }
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </span>
              </div>
            </>
          ) : (
            <p className="start-note">
              Continue to secure sign-in. Cloud workspace access is currently by
              invitation.
            </p>
          )}
          {(error || session.error) && (
            <p className="start-error" role="alert">
              {error || session.error}
            </p>
          )}
          <div className="start-go">
            <button className="start-primary" disabled={busy}>
              {busy
                ? "One moment…"
                : session.config.mode === "aws"
                  ? "Continue to sign in"
                  : signup
                    ? "Create your workspace"
                    : "Log in"}
              <Arrow />
            </button>
            {local && <span>Your websites are saved on this computer.</span>}
          </div>
          <p className="start-small">
            Your ideas stay yours. <a href="/privacy">Privacy & data</a>
          </p>
        </form>
      )}
    </StartFrame>
  );
}
export function Dashboard() {
  const motionRef = useMotionSurface<HTMLDivElement>();
  const session = useSession();
  const [sites, setSites] = useState<cloud.Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All websites");
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    setError("");
    try {
      setSites((await cloud.listSites()).sites);
      // Recent activity follows the same refresh.
      if (session.account)
        void loadNotices()
          .then(setNotices)
          .catch(() => {});
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Your sites could not be loaded.",
      );
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  };
  useEffect(() => {
    if (!session.account) return;
    let active = true;
    cloud
      .listSites()
      .then((result) => {
        if (active) setSites(result.sites);
      })
      .catch((error) => {
        if (active)
          setError(
            error instanceof Error
              ? error.message
              : "Your sites could not be loaded.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.account]);
  const visible = sites
    .filter(
      (site) =>
        site.name.toLowerCase().includes(search.toLowerCase()) &&
        (filter === "All websites" ||
          (filter === "Published"
            ? !!site.publishedRelease
            : !site.publishedRelease)),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : b.updatedAt.localeCompare(a.updatedAt),
    );
  const published = sites.filter((site) => !!site.publishedRelease).length;
  // Only your own websites use your 10 spaces.
  const owned = sites.filter((site) => !site.shared).length;
  const [notices, setNotices] = useState<Notice[] | null>(null);
  useEffect(() => {
    if (!session.account) return;
    let active = true;
    loadNotices()
      .then((list) => active && setNotices(list))
      .catch(() => active && setNotices([]));
    return () => {
      active = false;
    };
  }, [session.account]);
  const ready = !!session.account && !loading;
  return (
    <AppShell
      area="websites"
      crumbs={[{ label: "Workspace" }, { label: "Overview" }]}
      siteCount={sites.length}
      contentRef={motionRef}
    >
      <PageHeading
        title={session.account ? greeting(session.account.email) : "Websites"}
        description={
          ready
            ? "Here’s what’s happening across your websites."
            : "A home for everything you’re building."
        }
        action={
          <a className="brand-button" href="/new">
            <Icon name="plus" size={15} /> Create website
          </a>
        }
      />
      {ready && (
        <WorkspaceStats sites={sites} published={published} notices={notices} />
      )}
      <div
        className={`dashboard-body ${session.account ? "" : "is-guest"} ${ready ? "has-side" : ""}`}
      >
        <div className="dashboard-library">
          {(error || session.error) && (
            <div className="brand-form-error" role="alert">
              {error || session.error}
              <button onClick={() => void refresh()}>Try again</button>
            </div>
          )}
          {session.loading ? (
            <div className="brand-loading">
              <span />
              Opening your workspace…
            </div>
          ) : !session.account ? (
            <section className="dashboard-welcome">
              <div className="dashboard-welcome-art">
                <TemplateArt template="studio" />
              </div>
              <div>
                <span className="brand-kicker">MAKE YOURSELF AT HOME</span>
                <h2>
                  Your websites,
                  <br />
                  all in one place.
                </h2>
                <p>
                  Sign in to pick up a saved site, or keep creating in the
                  browser. Your browser draft stays right where you left it.
                </p>
                <a className="brand-button" href="/login">
                  Log in to your workspace <Arrow />
                </a>
                <a className="brand-text-link" href="/editor">
                  Continue your browser draft <Arrow />
                </a>
              </div>
            </section>
          ) : (
            <>
              <div className="dashboard-site-toolbar">
                <MotionTabs
                  className="brand-filter-tabs"
                  label="Filter websites"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    {
                      id: "All websites",
                      label: "All websites",
                      count: sites.length,
                    },
                    {
                      id: "Published",
                      label: "Published",
                      count: sites.filter((site) => !!site.publishedRelease)
                        .length,
                    },
                    {
                      id: "Drafts",
                      label: "Drafts",
                      count: sites.filter((site) => !site.publishedRelease)
                        .length,
                    },
                  ]}
                />
                <div>
                  <label className="dashboard-search-wrap">
                    <Icon name="search" size={15} />
                    <input
                      className="dashboard-search"
                      aria-label="Search websites"
                      placeholder="Search websites"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Sort websites"
                    value={sort}
                    onChange={(event) => setSort(event.target.value)}
                  >
                    <option value="recent">Recently edited</option>
                    <option value="name">Name A–Z</option>
                  </select>
                  <button
                    className="dashboard-refresh"
                    aria-label={
                      refreshing ? "Refreshing websites" : "Refresh websites"
                    }
                    title={refreshing ? "Refreshing…" : "Refresh websites"}
                    aria-busy={refreshing}
                    disabled={refreshing}
                    onClick={() => void refresh()}
                  >
                    <Icon name="redo" size={17} />
                  </button>
                  <div
                    className="dashboard-view-toggle"
                    aria-label="Website view"
                  >
                    <button
                      aria-label="Grid view"
                      aria-pressed={view === "grid"}
                      onClick={() => setView("grid")}
                    >
                      <Icon name="grid" size={16} />
                    </button>
                    <button
                      aria-label="List view"
                      aria-pressed={view === "list"}
                      onClick={() => setView("list")}
                    >
                      <Icon name="alignLeft" size={16} />
                    </button>
                  </div>
                </div>
              </div>
              {loading ? (
                <div className="brand-loading">
                  <span />
                  Finding your websites…
                </div>
              ) : !sites.length ? (
                <section className="dashboard-zero">
                  <div className="dashboard-zero-art">
                    <Brand compact />
                    <span>+</span>
                  </div>
                  <h2>Create your first website.</h2>
                  <p>
                    Choose a template, add your content,
                    <br />
                    and make it yours.
                  </p>
                  <a className="brand-button" href="/new">
                    Create your first website <Arrow />
                  </a>
                  <a className="brand-text-link" href="/editor">
                    Already working on a browser draft? Open it here.
                  </a>
                </section>
              ) : (
                <>
                  <div
                    className={`dashboard-site-grid ${view === "list" ? "is-list" : ""}`}
                  >
                    {visible.map((site) => (
                      <article
                        className="dashboard-site-card"
                        key={site.id}
                        data-reveal
                      >
                        <div className="site-card-preview">
                          <SiteThumbnail site={site} />
                          <a
                            className="site-card-preview-link"
                            href={`/editor?site=${site.id}`}
                            aria-label={`Edit ${site.name}`}
                          >
                            <span className="site-card-preview-overlay">
                              Open editor <Arrow diagonal />
                            </span>
                          </a>
                        </div>
                        <div className="dashboard-site-card-body">
                          <div>
                            <h2>
                              <a href={`/editor?site=${site.id}`}>
                                {site.name}
                              </a>
                            </h2>
                            <span
                              className={`dashboard-site-status ${site.publishedRelease ? "is-live" : ""}`}
                            >
                              {["queued", "publishing"].includes(site.status)
                                ? "Publishing"
                                : site.publishedRelease
                                  ? "Published"
                                  : "Draft"}
                            </span>
                          </div>
                          <p>
                            Edited{" "}
                            {new Date(site.updatedAt).toLocaleDateString(
                              undefined,
                              { month: "short", day: "numeric" },
                            )}
                            {site.shared && (
                              <>
                                {" "}
                                <span>·</span> Shared with you
                              </>
                            )}
                          </p>
                          <div className="dashboard-site-actions">
                            <a
                              className="dashboard-site-primary"
                              href={`/editor?site=${site.id}`}
                            >
                              Open editor
                            </a>
                            <a
                              className="ws-icon-action"
                              href={`/domains?site=${site.id}`}
                              aria-label={`Domains for ${site.name}`}
                              title="Domains & publishing"
                            >
                              <Icon name="globe" size={15} />
                              <span>Domains</span>
                            </a>
                            <a
                              className="ws-icon-action"
                              href={`/commerce?site=${site.id}`}
                              aria-label={`Store for ${site.name}`}
                              title="Store"
                            >
                              <Icon name="store" size={15} />
                              <span>Store</span>
                            </a>
                            {site.url && (
                              <a
                                className="ws-icon-action"
                                href={site.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Visit ${site.name}`}
                                title="Visit live site"
                              >
                                <Icon name="arrowUpRight" size={15} />
                                <span>Visit</span>
                              </a>
                            )}
                            {!site.shared && (
                              <a
                                className="ws-icon-action"
                                href={`/commerce?site=${site.id}&section=usage`}
                                aria-label={`Delete ${site.name}`}
                                title="Delete website"
                              >
                                <Icon name="trash" size={15} />
                                <span>Delete</span>
                              </a>
                            )}
                          </div>
                          {site.error && (
                            <small className="dashboard-site-error">
                              The last publish didn’t finish.{" "}
                              <a href={`/domains?site=${site.id}`}>
                                See what went wrong
                              </a>
                            </small>
                          )}
                        </div>
                      </article>
                    ))}
                    {view === "grid" && owned < 10 && !search && (
                      <a className="ws-new-tile" href="/new">
                        <span className="ws-new-icon" aria-hidden="true">
                          <Icon name="plus" size={20} />
                        </span>
                        <strong>New website</strong>
                        <small>From a template or a blank page</small>
                      </a>
                    )}
                  </div>
                  {!visible.length && (
                    <p className="brand-muted">
                      No websites match this search. Try another name or filter.
                    </p>
                  )}
                </>
              )}
              <p className="dashboard-quota">
                {owned} of 10 website spaces used <span>·</span> Changes stay in
                your draft until you publish.
              </p>
            </>
          )}
        </div>
        {ready && <WorkspaceSide sites={sites} notices={notices} />}
      </div>
    </AppShell>
  );
}
const greeting = (email: string) => {
  const hour = new Date().getHours();
  const part =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  // A first name only when the address starts with one (karthik.b@… → Karthik).
  const name = /^[a-z]{3,}/i.exec(email.split("@")[0])?.[0];
  return name
    ? `${part}, ${name[0].toUpperCase()}${name.slice(1).toLowerCase()}`
    : part;
};

/** One card of headline numbers across the workspace. */
function WorkspaceStats({
  sites,
  published,
  notices,
}: {
  sites: cloud.Site[];
  published: number;
  notices: Notice[] | null;
}) {
  const [weekAgo] = useState(() =>
    new Date(Date.now() - 7 * 86400000).toISOString(),
  );
  const requests = notices?.filter((n) => n.icon === "mail" && n.at > weekAgo);
  const issues = sites.filter((site) => site.error).length;
  const stats = [
    {
      label: "Websites",
      value: sites.length,
      note: `${Math.max(0, 10 - sites.filter((site) => !site.shared).length)} of 10 spaces left`,
      icon: "grid",
    },
    {
      label: "Published",
      value: published,
      note: published ? "Live on the web" : "Nothing live yet",
      icon: "globe",
    },
    {
      label: "New requests",
      value: requests ? requests.length : "–",
      note: "Orders, bookings and messages this week",
      icon: "mail",
    },
    {
      label: "Needs attention",
      value: issues,
      note: issues ? "Publishing problems to review" : "All clear",
      icon: "help",
      tone: issues ? "warning" : "ok",
    },
  ];
  return (
    <div className="ws-stats">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className={`ws-stat ${stat.tone === "warning" ? "is-warning" : ""}`}
        >
          <span className="ws-stat-icon" aria-hidden="true">
            <Icon name={stat.icon} size={15} />
          </span>
          <span className="ws-stat-label">{stat.label}</span>
          <strong>{stat.value}</strong>
          <small>{stat.note}</small>
        </div>
      ))}
    </div>
  );
}

/** Setup progress, recent activity and shortcuts beside your websites. */
function WorkspaceSide({
  sites,
  notices,
}: {
  sites: cloud.Site[];
  notices: Notice[] | null;
}) {
  // Setup is about your own websites, not ones you were invited to.
  const yours = sites.filter((site) => !site.shared);
  const latest = [...yours].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  )[0];
  const steps = [
    {
      label: "Create your first website",
      done: yours.length > 0,
      href: "/new",
    },
    {
      label: "Make it yours in the editor",
      // Creating a site saves version 1; anything later is an edit.
      done: yours.some((site) => site.version > 1),
      href: latest ? `/editor?site=${latest.id}` : "/new",
    },
    {
      label: "Publish it",
      done: yours.some((site) => !!site.publishedRelease),
      href: latest ? `/domains?site=${latest.id}` : "/new",
    },
    {
      label: "Connect your own domain",
      done: yours.some((site) => !!site.primaryDomain),
      href: latest ? `/domains?site=${latest.id}` : "/new",
    },
  ];
  const done = steps.filter((step) => step.done).length;
  return (
    <aside className="ws-side" aria-label="Workspace overview">
      {done < steps.length && (
        <section className="ws-card">
          <div className="ws-section-head">
            <h2>Get set up</h2>
            <span className="ws-count">
              {done}/{steps.length}
            </span>
          </div>
          <span className="ws-progress" aria-hidden="true">
            <i style={{ width: `${(done / steps.length) * 100}%` }} />
          </span>
          <ol className="ws-steps">
            {steps.map((step) => (
              <li key={step.label} className={step.done ? "is-done" : ""}>
                <span className="ws-step-check" aria-hidden="true">
                  {step.done && <Icon name="check" size={11} />}
                </span>
                {step.done ? (
                  <span>{step.label}</span>
                ) : (
                  <a href={step.href}>
                    {step.label} <Arrow />
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      <section className="ws-card">
        <div className="ws-section-head">
          <h2>Recent activity</h2>
        </div>
        {!notices ? (
          <p className="ws-empty">Loading…</p>
        ) : !notices.length ? (
          <p className="ws-empty">
            New orders, bookings, payments and publishing updates will show up
            here.
          </p>
        ) : (
          <ul className="ws-activity">
            {notices.slice(0, 5).map((n) => (
              <li key={n.id}>
                <a href={n.href} className={n.tone ? `is-${n.tone}` : ""}>
                  <span className="ws-activity-icon" aria-hidden="true">
                    <Icon name={n.icon} size={13} />
                  </span>
                  <span>
                    <strong>{n.title}</strong>
                    <small>{n.detail}</small>
                  </span>
                  <time dateTime={n.at}>{ago(n.at)}</time>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="ws-card">
        <div className="ws-section-head">
          <h2>Shortcuts</h2>
        </div>
        <div className="ws-shortcuts">
          {latest && (
            <a href={`/editor?site=${latest.id}`}>
              <Icon name="edit" size={15} />
              <span>
                Continue editing
                <small>{latest.name}</small>
              </span>
            </a>
          )}
          <a href="/commerce">
            <Icon name="store" size={15} />
            <span>
              Store management
              <small>Products, orders, customers</small>
            </span>
          </a>
          <a href="/help">
            <Icon name="help" size={15} />
            <span>
              Guides & help
              <small>Domains, publishing, design</small>
            </span>
          </a>
        </div>
      </section>
    </aside>
  );
}

export function NewWebsite() {
  const session = useSession();
  const params = new URLSearchParams(location.search);
  const requested = params.get("template");
  const initial =
    collections.some((item) => item.id === requested) || requested === "blank"
      ? (requested as TemplateId)
      : "botanical";
  const [template, setTemplate] = useState<TemplateId>(initial);
  const [mode, setMode] = useState<"templates" | "brief">(
    params.get("mode") === "brief" ? "brief" : "templates",
  );
  const [briefText, setBriefText] = useState("");
  const [review, setReview] = useState<SiteBrief>();
  const [briefTemplate, setBriefTemplate] = useState<TemplateId>("blank");
  const [previewSlug, setPreviewSlug] = useState("");
  // The start page passes on the business name someone already typed.
  const [name, setName] = useState((params.get("name") || "").slice(0, 80));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [browserReady, setBrowserReady] = useState(false);
  const created = useRef<cloud.Site | undefined>(undefined);
  const activeTemplate = mode === "brief" ? briefTemplate : template;
  const [storeChoice, setStoreChoice] = useState<CatalogSetup>();
  const sampleIds = useRef(new Map<string, string>());
  const hasSamples = !!storeSeed(activeTemplate);
  const catalogSetup = storeChoice === "samples" && !hasSamples ? "empty" : storeChoice ?? (hasSamples ? "samples" : "none");
  const siteName = name.trim();
  const draft = useMemo(() => {
    if (mode === "templates")
      return { project: createProject(activeTemplate, siteName), issues: [] };
    return review
      ? buildBriefDraft(review, activeTemplate, siteName)
      : { project: undefined, issues: [] };
  }, [activeTemplate, mode, review, siteName]);
  const project = draft.project;
  const previewPage =
    project?.pages.find((p) => mode === "brief" && p.slug === previewSlug) ??
    project?.pages[0];
  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!siteName || !project || session.loading || busy) return;
    setBusy(true);
    setError("");
    try {
      const current = localStorage.getItem("forma-studio-project-v1");
      if (current && !browserReady)
        localStorage.setItem("forma-workspace-recovery", current);
      localStorage.setItem("forma-studio-project-v1", JSON.stringify(project));
      setBrowserReady(true);
      if (session.account) {
        if (!created.current)
          created.current = (await cloud.createSite(project.name)).site;
        const saved = await cloud.saveDraft(created.current, project);
        created.current = saved.site;
        await createStore(saved.site.id, activeTemplate, catalogSetup, sampleIds.current);
        location.assign(`/editor?site=${saved.site.id}`);
      } else location.assign("/editor");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Your website could not be created.",
      );
      setBusy(false);
    }
  };
  const options = [
    ...collections,
    {
      id: "blank" as const,
      name: "Blank",
      category: "Start fresh",
      subtitle: "An empty page and your own ideas.",
      palette: ["#f4f4f5", "#d4d4d8", "#71717a"],
    },
  ];
  const chosen =
    options.find((item) => item.id === activeTemplate) ?? options[0];
  const address = name.trim() ? slugify(name.trim()) : "your-website";
  return (
    <AppShell
      area="websites"
      crumbs={[
        { label: "Workspace", href: "/workspace" },
        { label: "New website" },
      ]}
    >
      <div className="ns">
        <form className="ns-panel" onSubmit={(event) => void create(event)}>
          <span className="ns-eyebrow">
            <Icon name="sparkles" size={13} /> New website
          </span>
          <h1>Create a website</h1>
          <p className="ns-lede">
            Start with a template or turn a business brief into an editable
            draft.
          </p>
          {(error || session.error) && (
            <div role="alert" className="brand-form-error ns-error">
              {error || session.error}
              {browserReady && (
                <a href="/editor">Continue with your browser draft →</a>
              )}
            </div>
          )}
          <label className="ns-name">
            <span>Website name</span>
            <input
              autoFocus
              name="site-name"
              required
              maxLength={120}
              placeholder="e.g. Acme Studio"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter")
                  event.currentTarget.form?.requestSubmit();
              }}
            />
            <small>Shown in the browser tab and your site’s footer.</small>
          </label>
          <div className="ns-method" role="group" aria-label="Creation method">
            <button
              type="button"
              aria-pressed={mode === "templates"}
              onClick={() => setMode("templates")}
            >
              <Icon name="grid" size={15} /> Templates
            </button>
            <button
              type="button"
              aria-pressed={mode === "brief"}
              onClick={() => setMode("brief")}
            >
              <Icon name="edit" size={15} /> Site brief
            </button>
          </div>
          {mode === "brief" ? (
            <BriefComposer
              text={briefText}
              review={review}
              template={briefTemplate}
              issues={draft.issues}
              project={project}
              onEdit={(text) => {
                setBriefText(text);
                setReview(undefined);
              }}
              onReview={() => {
                const result = reviewSiteBrief(briefText);
                setReview(result);
                setBriefTemplate(result.suggestedTemplate);
                setPreviewSlug("");
              }}
              onTemplate={setBriefTemplate}
            />
          ) : (
            <fieldset className="ns-list">
              <legend>Starting point</legend>
              {options.map((item) => (
                <label
                  key={item.id}
                  className={template === item.id ? "is-selected" : ""}
                >
                  <input
                    type="radio"
                    name="template"
                    value={item.id}
                    checked={template === item.id}
                    onChange={() => setTemplate(item.id)}
                  />
                  <span className="ns-list-thumb">
                    <TemplateArt template={item.id} eager />
                  </span>
                  <span className="ns-list-text">
                    <strong>{item.name}</strong>
                    <small>{item.category}</small>
                    {template === item.id && (
                      <span className="ns-list-detail">
                        {item.subtitle}
                        <span className="ns-palette" aria-hidden="true">
                          {item.palette.map((color) => (
                            <span key={color} style={{ background: color }} />
                          ))}
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="ns-list-check" aria-hidden="true">
                    <Icon name="check" size={12} />
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {session.account && (
            <label className="ns-name ns-store-setup">
              <span>Online store</span>
              <select value={catalogSetup} disabled={busy || browserReady} onChange={(event) => setStoreChoice(event.target.value as CatalogSetup)}>
                <option value="none">Website only</option>
                <option value="empty">Store with an empty catalog</option>
                {hasSamples && <option value="samples">Store with template products</option>}
              </select>
              {catalogSetup === "empty" && <small>Add your products, variants, and prices in Store management.</small>}
            </label>
          )}
          <div className="ns-actions">
            <button
              className="brand-button ns-create"
              disabled={busy || session.loading || !project}
            >
              {busy ? "Creating…" : "Create your website"}
              {!busy && (
                <kbd aria-hidden="true">
                  {navigator.platform?.includes("Mac") ? "⌘" : "Ctrl"} ↵
                </kbd>
              )}
            </button>
            <p className="ns-note">
              {session.account
                ? catalogSetup !== "none"
                  ? "Saved to your workspace with a connected online store."
                  : "Saved to your workspace."
                : storeSeed(activeTemplate)
                  ? "Starts in your browser. The online store (checkout, orders, accounts) needs a workspace: sign in to get it."
                  : "Starts in your browser. You can connect a workspace later."}{" "}
              Your current browser draft is kept as a recovery copy.
            </p>
          </div>
        </form>
        <section className="ns-stage" aria-label="Preview">
          <div className="ns-browser">
            <div className="ns-browser-bar">
              <span className="ns-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="ns-url">
                <Icon name="lock" size={11} />
                {address}.com
              </span>
              <span className="ns-tab-title">
                {name.trim() || (project ? chosen.name : "Draft preview")}
              </span>
            </div>
            {mode === "brief" && project && project.pages.length > 1 && (
              <label className="ns-preview-page">
                Preview page
                <select
                  value={previewPage?.slug}
                  onChange={(event) => setPreviewSlug(event.target.value)}
                >
                  {project.pages.map((p) => (
                    <option key={p.id} value={p.slug}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {project && previewPage ? (
              <LivePreview
                project={project}
                page={previewPage}
                blankArt={mode === "templates" && template === "blank"}
              />
            ) : (
              <div className="ns-preview-empty">
                <Icon name="pages" size={26} />
                <h2>Your draft preview</h2>
                <p>
                  {draft.issues.length
                    ? "Resolve the review items to preview your draft."
                    : "Review your brief to see its pages here."}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

/**
 * The chosen template rendered for real, scaled to fit, as a still picture:
 * it can't be focused or clicked, and screen readers skip it.
 */
function LivePreview({
  project,
  page,
  blankArt,
}: {
  project: Project;
  page: Project["pages"][number];
  blankArt: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / 1280);
    fit();
    const observer =
      typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, []);
  return (
    <div className="ns-viewport" ref={frame} aria-hidden="true" inert>
      {blankArt ? (
        <TemplateArt template="blank" eager />
      ) : (
        <div
          key={page.id}
          className="ns-canvas"
          style={{ "--ns-preview-scale": scale } as CSSProperties}
        >
          <Website project={project} page={page} preview />
        </div>
      )}
    </div>
  );
}
