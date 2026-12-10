import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "../../src/brand/create-store";
import { commerceRequest, loadCommerce } from "../../src/commerce/client";
import { storeSeed } from "../../src/studio/templates";
import type { CommerceOverview } from "../../src/commerce/types";

vi.mock("../../src/commerce/client", () => ({
  commerceRequest: vi.fn(),
  loadCommerce: vi.fn(),
}));
const settings = {
  currency: "USD",
  markets: [{ id: "default" }],
  enabled: false,
  revision: 1,
};
const catalog = (ids: string[] = []) =>
  ({ settings, products: ids.map((id) => ({ id })) }) as CommerceOverview;
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(loadCommerce).mockResolvedValue(catalog());
});

describe("configuring a new website's store", () => {
  it("can open an empty catalog for any template and keeps the merchant market", async () => {
    await createStore("site", "folio", "empty", new Map());
    expect(commerceRequest).toHaveBeenCalledTimes(1);
    expect(commerceRequest).toHaveBeenCalledWith(
      "site",
      "settings",
      {
        ...settings,
        enabled: true,
        linkFromWebsite: true,
        useCatalogOnWebsite: true,
      },
      "PUT",
    );
  });
  it("leaves website-only drafts without a store", async () => {
    await createStore("site", "botanical", "none", new Map());
    expect(loadCommerce).not.toHaveBeenCalled();
  });
  it("recovers an interrupted seed without duplicating or overwriting a sample product", async () => {
    const ids = new Map<string, string>();
    const seed = storeSeed("botanical")!;
    vi.mocked(commerceRequest)
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("Save interrupted"));
    await expect(
      createStore("site", "botanical", "samples", ids),
    ).rejects.toThrow("Save interrupted");
    // The second write also reached the server, but its response never arrived.
    const saved = [...ids.values()];
    vi.mocked(loadCommerce).mockResolvedValue(catalog(saved));
    vi.mocked(commerceRequest).mockClear();
    await createStore("site", "botanical", "samples", ids);
    const products = vi
      .mocked(commerceRequest)
      .mock.calls.filter(([, path]) => path === "products");
    expect(products).toHaveLength(seed.products.length - saved.length);
    for (const [, , p] of products)
      expect(saved).not.toContain((p as { id: string }).id);
    expect(commerceRequest).toHaveBeenLastCalledWith(
      "site",
      "settings",
      expect.objectContaining({
        currency: seed.market.currency,
        markets: [seed.market],
      }),
      "PUT",
    );
  });
});
