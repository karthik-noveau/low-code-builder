import { config, insist } from "./config";
import { listDomains, publicDomain } from "./domains";
import { SHOP_PATH } from "../src/commerce/published-store";

import { getItem } from "./database";
import type { Release, Site } from "./types";

export async function liveShopUrl(site: Site) {
  if (site.publishedRelease) {
    const release = await getItem<Release>(
      `SITE#${site.id}`,
      `RELEASE#${site.publishedRelease}`,
    );
    if (
      release?.files.includes(
        `sites/${site.id}/releases/${site.publishedRelease}/${SHOP_PATH}`,
      )
    ) {
      const base = site.domainUrl || `${config.siteOrigin}/sites/${site.id}/`;
      return new URL(SHOP_PATH, base).href;
    }
  }
  return `${config.editorOrigin}/store?site=${site.id}`;
}

export function shopLink(href: string, params: Record<string, string>) {
  const url = new URL(href);
  for (const [key, value] of Object.entries(params))
    url.searchParams.set(key, value);
  return url.href;
}

/** Build provider callbacks only from this site's assigned addresses. */
export async function storeReceiptUrl(
  siteId: string,
  owner: string,
  orderId: string,
  requested: unknown,
) {
  if (requested === undefined) {
    const url = new URL("/store", config.editorOrigin);
    url.search = new URLSearchParams({
      site: siteId,
      order: orderId,
    }).toString();
    return url.href;
  }
  const defaultShop = new URL(
    SHOP_PATH,
    `${config.siteOrigin}/sites/${siteId}/`,
  ).href;
  const allowed = [defaultShop];
  if (config.siteOrigin.startsWith("http://127.0.0.1:"))
    allowed.push(defaultShop.replace("127.0.0.1", "localhost"));
  if (!allowed.some((url) => url === requested)) {
    for (const domain of await listDomains(owner, siteId)) {
      const base = publicDomain(domain).url;
      if (base) allowed.push(new URL(SHOP_PATH, base).href);
    }
  }
  insist(
    typeof requested === "string" && allowed.includes(requested),
    422,
    "Open checkout from this shop’s published website.",
  );
  return requested + "?order=" + encodeURIComponent(orderId);
}
