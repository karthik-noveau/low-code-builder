import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import * as cloud from "../cloud/client";
import { Brand, Arrow } from "./Brand";
import { useSession } from "./useSession";
import { BRAND_SITE } from "./navigation";
import "./start.css";

const slots = ["10:00", "11:00", "12:30", "14:00", "15:30", "17:00"];
const domain = (value: string) =>
  value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 40);

/**
 * The builder's front door: one short sign-up on the left, and a bento of
 * what comes with it on the right. The tiles pick up the business name as
 * it is typed.
 */
export function StartPage() {
  const session = useSession();
  const params = new URLSearchParams(location.search);
  // The home page passes on the business someone picked and the name typed.
  const template = params.get("template") || "";
  const [name, setName] = useState((params.get("name") || "").slice(0, 80));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The new-website screen opens with the name already filled in.
  const nextParams = new URLSearchParams();
  if (template) nextParams.set("template", template);
  if (name.trim()) nextParams.set("name", name.trim().slice(0, 80));
  const next = `/new${nextParams.size ? `?${nextParams}` : ""}`;
  useEffect(() => {
    if (session.account) location.replace("/workspace");
  }, [session.account]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!session.config.enabled) return location.assign(next);
    setBusy(true);
    try {
      const account = await cloud.signIn("register", email, password);
      if (account) location.assign(next);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please try again.");
      setBusy(false);
    }
  };
  const local = session.config.enabled && session.config.mode !== "aws";
  return (
    <StartFrame
      name={name}
      ask={
        <>
          <span className="start-ask">Have an account?</span>{" "}
          <a href="/login">Log in</a>
        </>
      }
    >
      <p className="start-kicker">Skynoveau Builder</p>
      <h1>
        All of this.
        <br />
        <span>One sign-up.</span>
      </h1>
      {session.loading ? (
        <p className="start-status" role="status">
          <i /> One moment…
        </p>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          <label className="start-field">
            <span>Business name</span>
            <input
              name="business"
              autoComplete="organization"
              maxLength={80}
              required
              autoFocus
              placeholder="e.g. Fern & Co."
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {!session.config.enabled ? (
            <p className="start-note">
              The account service isn't connected right now. You can keep
              building in this browser and export it.
            </p>
          ) : session.config.mode === "aws" ? (
            <p className="start-note">
              You'll create your account on our secure sign-in page.
            </p>
          ) : null}
          {local && (
            <div className="start-pair">
              <label className="start-field">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <div className="start-field">
                <label htmlFor="start-password">Password</label>
                <span className="start-password">
                  <input
                    id="start-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="new-password"
                    minLength={10}
                    maxLength={128}
                    required
                    placeholder="10+ characters"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </span>
              </div>
            </div>
          )}
          {error && (
            <p className="start-error" role="alert">
              {error} <a href="/login">Log in instead</a>
            </p>
          )}
          <div className="start-go">
            <button className="start-primary" disabled={busy}>
              {busy
                ? "Creating…"
                : !session.config.enabled
                  ? "Keep building in this browser"
                  : session.config.mode === "aws"
                    ? "Continue to secure sign-up"
                    : "Start building"}
              <Arrow />
            </button>
            <span>Free to start. No card needed.</span>
          </div>
          <p className="start-small">
            Your ideas stay yours. <a href="/privacy">Privacy & data</a>
          </p>
        </form>
      )}
    </StartFrame>
  );
}

/**
 * The bento shared by the start and sign-in pages: a black panel for the
 * form, and five tiles showing what comes with an account.
 */
export function StartFrame({
  name = "",
  ask,
  mirror = true,
  children,
}: {
  name?: string;
  /** Swap the content: the tiles sit in the black panel on the left, and
   *  the form sits in a grey panel on the right. */
  mirror?: boolean;
  /** The top-right prompt, such as "Have an account? Log in". */
  ask: ReactNode;
  children: ReactNode;
}) {
  const shown = name.trim() || "Your business";
  const tiles = (
    <>
      <section className="start-tile start-store" aria-label="Store">
        <small>Store</small>
        <div className="start-product">
          <img src="/images/botanical.jpg" alt="" />
          <div>
            <span>
              <b>{shown}</b>
              <em>Fern basket · ₹1,200</em>
            </span>
            <i>Add to cart</i>
          </div>
        </div>
      </section>
      <section className="start-tile start-book" aria-label="Bookings">
        <small>Bookings</small>
        <div className="start-slots">
          {slots.map((slot) => (
            <i key={slot} className={slot === "11:00" ? "is-on" : ""}>
              {slot}
            </i>
          ))}
        </div>
        <em>Customers book and pay online</em>
      </section>
      <section className="start-tile start-domain" aria-label="Your own domain">
        <small>Your own domain</small>
        <span className="start-url">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          {domain(name) || "yourbusiness"}.com
        </span>
        <em>HTTPS set up for you</em>
      </section>
      <section className="start-tile start-publish" aria-label="Publishing">
        <small>Publishing</small>
        <span className="start-live">
          <i>Publish</i>
          <b>Live</b>
        </span>
        <em>Roll back any release in one click</em>
      </section>
      <section className="start-tile start-kinds" aria-label="Templates">
        <img src="/images/salon.jpg" alt="" />
        <span>
          Salon, shop, café, gym…
          <em>Templates that already work</em>
        </span>
      </section>
    </>
  );
  return (
    <div className="brand-app start-page">
      <header className="start-top">
        <a href={BRAND_SITE} aria-label="Skynoveau home">
          <Brand />
        </a>
        <span>{ask}</span>
      </header>
      <main className={`start-bento${mirror ? " is-mirror" : ""}`} id="main">
        <section className="start-panel">{children}</section>
        {mirror ? (
          <section className="start-showcase" aria-label="What you get">
            {tiles}
          </section>
        ) : (
          tiles
        )}
      </main>
    </div>
  );
}
