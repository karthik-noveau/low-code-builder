import { collections, guides, pageMeta } from "./content";

/**
 * The Skynoveau brand site tells the product story; the builder starts where
 * its "Start building" button leaves off. Set VITE_BRAND_SITE_URL to change it.
 */
export const BRAND_SITE = (
  (import.meta.env.VITE_BRAND_SITE_URL as string | undefined) ||
  "https://skynoveau.netlify.app"
).replace(/\/+$/, "");

/** Marketing pages that now live on the brand site, and where they went. */
export const movedPaths: Record<string, string> = {
  "/features": `${BRAND_SITE}/#features`,
  "/about": `${BRAND_SITE}/about`,
};

export function safeDestination(value: string | null) {
  return value &&
    /^\/(?:workspace|new|editor|domains|insights|commerce|apps|owner|store|account|customer)(?:\?|$)/.test(
      value,
    ) &&
    !/[\\\r\n]/.test(value)
    ? value
    : "/workspace";
}

export const publicPaths = [
  "/enterprise",
  "/migrate",
  "/templates",
  "/pricing",
  "/help",
  "/privacy",
  ...guides.map((guide) => `/help/${guide.id}`),
];
// "/" opens the workspace when signed in and the sign-in page otherwise.
export const privatePaths = [
  "/",
  "/login",
  "/signup",
  "/workspace",
  "/workspace/templates",
  "/domains",
  "/insights",
  "/new",
  "/editor",
  "/commerce",
  "/apps",
  "/owner",
  "/store",
  "/customer",
  "/account",
];
export const previewPaths = collections.map((item) => `/templates/${item.id}`);

export function metadataFor(path: string) {
  if (path === "/commerce")
    return {
      title: "Store management — Skynoveau Builder",
      description: "Manage your products, orders, customers and storefront.",
    };
  if (path === "/insights")
    return {
      title: "Insights — Skynoveau Builder",
      description: "Visitors, sources, campaigns and sales for your website.",
    };
  if (path === "/apps")
    return {
      title: "App — Skynoveau Builder",
      description:
        "Run your website's business app: records, steps and totals.",
    };
  if (path === "/owner")
    return {
      title: "Shop owner — Skynoveau Builder",
      description: "Run your shop: review submissions, customers and rewards.",
    };
  if (path === "/store")
    return {
      title: "Storefront — Skynoveau Builder",
      description: "Explore this Skynoveau store.",
    };
  if (path === "/customer")
    return {
      title: "Customer account — Skynoveau Builder",
      description: "Your orders and delivery addresses.",
    };
  if (path === "/account")
    return {
      title: "Account settings — Skynoveau Builder",
      description: "Manage your account security and local data.",
    };
  if (pageMeta[path]) return pageMeta[path];
  const guide = guides.find((guide) => path === `/help/${guide.id}`);
  if (guide)
    return {
      title: `${guide.title} — Skynoveau Builder guides`,
      description: guide.steps[0][1],
    };
  const template = collections.find((item) => path === `/templates/${item.id}`);
  if (template)
    return {
      title: `${template.name} template — Skynoveau Builder`,
      description: template.subtitle,
    };
  return {
    title: "Page not found — Skynoveau Builder",
    description: "Find your way back to Skynoveau.",
  };
}

const appPaths = new Set([...publicPaths, ...privatePaths, ...previewPaths]);

/**
 * Whether `url` can open inside the running app instead of loading a new
 * document. The editor always loads fresh, both ways: it keeps its open site
 * in memory and only finishes text edits on unload.
 */
export function opensInApp(url: URL) {
  const path = (p: string) => p.replace(/\/+$/, "") || "/";
  return (
    url.origin === location.origin &&
    appPaths.has(path(url.pathname)) &&
    path(url.pathname) !== "/editor" &&
    path(location.pathname) !== "/editor"
  );
}

/** Goes to an address in the app without reloading the page when it can. */
export function navigate(href: string) {
  const url = new URL(href, location.href);
  if (!opensInApp(url)) return location.assign(url.href);
  history.pushState(null, "", url.pathname + url.search + url.hash);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
