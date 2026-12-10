import { createHash } from "node:crypto";
import { config } from "./config";
import { list, read } from "./commerce-data";
import type { Product, StoreSettings } from "../src/commerce/types";
import type { ProductPage } from "../src/studio/export";
import { slugify } from "../src/studio/redirects";
import { SHOP_PATH } from "../src/commerce/published-store";
import {
  MAX_STORE_PRODUCTS,
  storePrice,
  type StoreProduct,
} from "../src/blocks/data/store";

export interface CommerceBinding {
  standalone?: boolean;
  shopUrl?: string;
  /** The catalogue as the website shows it, when the store puts it there. */
  products?: StoreProduct[];
  /** Each active product's own page on the site. */
  pages?: ProductPage[];
  /** The store's address and its imported products' old handles, for redirects. */
  moved?: {
    shopUrl: string;
    products: { handle: string; url: string; collection: string }[];
  };
  checksum: string;
}
async function activeProducts(siteId: string) {
  return (await list<Product>(siteId, "PRODUCT")).filter(
    (product) => product.status === "active",
  );
}

/** Only the featured product blocks need a limited, alphabetized selection. */
function featuredProducts(
  products: Product[],
  currency: string,
  productUrl: (id: string) => string,
): StoreProduct[] {
  return [...products]
    .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    .slice(0, MAX_STORE_PRODUCTS)
    .map((product) => ({
      id: product.id,
      title: product.title,
      body: product.description,
      image: product.image,
      price: storePrice(
        Math.min(...product.variants.map((v) => v.price)),
        currency,
      ),
      url: productUrl(product.id),
      category: product.collection,
    }));
}

export async function websiteProducts(siteId: string, settings: StoreSettings) {
  return featuredProducts(
    await activeProducts(siteId),
    settings.currency,
    (id) => {
      const url = new URL("/store", config.editorOrigin);
      url.search = new URLSearchParams({
        site: siteId,
        product: id,
      }).toString();
      return url.href;
    },
  );
}
/** Whether the site's store is open for its website (locally and on AWS). */
export const storeOnWebsite = (settings: StoreSettings | undefined) =>
  !!settings?.enabled;
export async function publicationCommerce(
  siteId: string,
): Promise<CommerceBinding> {
  const settings = await read<StoreSettings>(siteId, "SETTINGS");
  if (!storeOnWebsite(settings) || !settings) return { checksum: "" };
  const binding: Omit<CommerceBinding, "checksum"> = { standalone: true };
  const shop = "./" + SHOP_PATH;
  const buy = (id: string) => shop + "?product=" + encodeURIComponent(id);
  const active = (await activeProducts(siteId)).sort(
    (a, b) =>
      a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  if (settings.linkFromWebsite) binding.shopUrl = shop;
  if (settings.useCatalogOnWebsite)
    binding.products = featuredProducts(active, settings.currency, buy);
  // Every active product gets its own page on the site (products/<slug>);
  // one moved from Shopify keeps its handle, so its old address still works.
  const taken = new Set<string>();
  const pages: ProductPage[] = active.map((p) => {
    const base = p.handle || slugify(p.title) || "product";
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    taken.add(slug);
    return {
      id: p.id,
      slug,
      title: p.title,
      description: p.description,
      image: p.image,
      collection: p.collection,
      amount: Math.min(...p.variants.map((v) => v.price)),
      currency: settings.currency,
      url: buy(p.id),
    };
  });
  if (pages.length) binding.pages = pages;
  const handled = active.filter((p) => p.handle);
  if (handled.length)
    binding.moved = {
      shopUrl: shop,
      products: handled.map((p) => ({
        handle: p.handle!,
        url: `/products/${pages.find((page) => page.id === p.id)!.slug}`,
        collection: p.collection,
      })),
    };
  return {
    ...binding,
    checksum: createHash("sha256")
      .update(JSON.stringify(binding))
      .digest("hex"),
  };
}
