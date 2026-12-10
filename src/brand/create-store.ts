import { commerceRequest, loadCommerce } from "../commerce/client";
import type { TemplateId } from "../studio/model";
import { storeSeed } from "../studio/templates";

export type CatalogSetup = "none" | "empty" | "samples";

/** Keep the same product IDs if a response is interrupted during site creation. */
export async function createStore(
  siteId: string,
  template: TemplateId,
  setup: CatalogSetup,
  sampleIds: Map<string, string>,
) {
  if (setup === "none") return;
  const { settings, products } = await loadCommerce(siteId);
  const seed = setup === "samples" ? storeSeed(template) : undefined;
  if (seed) {
    const existing = new Set(products.map((p) => p.id));
    for (const product of seed.products) {
      const key = product.variants[0].sku;
      const id = sampleIds.get(key) ?? crypto.randomUUID();
      sampleIds.set(key, id);
      if (!existing.has(id))
        await commerceRequest(siteId, "products", { ...product, id });
    }
  }
  if (
    settings.enabled &&
    settings.linkFromWebsite &&
    settings.useCatalogOnWebsite
  )
    return;
  const sampleMarket =
    seed &&
    settings.currency === "USD" &&
    settings.markets.length === 1 &&
    settings.markets[0].id === "default";
  await commerceRequest(
    siteId,
    "settings",
    {
      ...settings,
      enabled: true,
      linkFromWebsite: true,
      useCatalogOnWebsite: true,
      ...(sampleMarket && {
        currency: seed.market.currency,
        markets: [seed.market],
      }),
    },
    "PUT",
  );
}
