// Paths within a published release. The underscore keeps them separate from
// merchant-authored page and collection slugs.
export const SHOP_PATH = "_store/shop.html";
export const ACCOUNT_PATH = "_store/account.html";

interface PublishedStore {
  siteId: string;
  api: string;
  assetOrigin: string;
  images: Record<string, string>;
}

let published: PublishedStore | undefined;

export function configurePublishedStore(store: PublishedStore) {
  published = store;
}
export const publishedStore = () => published;

export function shopperHref(siteId: string, screen: "shop" | "account") {
  if (published?.siteId === siteId)
    return screen === "shop" ? "shop.html" : "account.html";
  return `/${screen === "shop" ? "store" : "customer"}?site=${encodeURIComponent(siteId)}`;
}

export function productImage(src: string) {
  if (!published || !src.startsWith("/images/")) return src;
  return published.images[src] || new URL(src, published.assetOrigin).href;
}
