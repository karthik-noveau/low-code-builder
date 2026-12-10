import { describe, expect, it, vi } from "vitest";
import { config } from "../../backend/config";
import type { Site } from "../../backend/types";
import { getItem } from "../../backend/database";
import { listDomains } from "../../backend/domains";
import {
  liveShopUrl,
  shopLink,
  storeReceiptUrl,
} from "../../backend/store-links";

vi.mock("../../backend/database", () => ({ getItem: vi.fn() }));
vi.mock("../../backend/domains", () => ({
  listDomains: vi.fn(),
  publicDomain: (record: { status: string; hostname: string }) => ({
    url:
      record.status === "connected"
        ? "https://" + record.hostname + "/"
        : undefined,
  }),
}));
const shop = "_store/shop.html";
const id = "merchant";
const site = {
  id,
  owner: "owner",
  publishedRelease: "r1",
  domainUrl: "https://merchant.test/",
} as Site;
describe("published shopper links", () => {
  it("uses the primary domain only for releases containing the shopping pages", async () => {
    vi.mocked(getItem).mockResolvedValueOnce({
      files: ["sites/merchant/releases/r1/" + shop],
    });
    expect(await liveShopUrl(site)).toBe("https://merchant.test/" + shop);
    vi.mocked(getItem).mockResolvedValueOnce({
      files: ["sites/merchant/releases/r1/index.html"],
    });
    expect(await liveShopUrl(site)).toBe(
      config.editorOrigin + "/store?site=merchant",
    );
    expect(await liveShopUrl({ ...site, publishedRelease: undefined })).toBe(
      config.editorOrigin + "/store?site=merchant",
    );
  });
  it("keeps query parameters when creating email and receipt links", async () => {
    expect(
      shopLink("https://example.test/store?site=m", { unsubscribe: "one two" }),
    ).toBe("https://example.test/store?site=m&unsubscribe=one+two");
    expect(await storeReceiptUrl(id, "owner", "one", undefined)).toBe(
      config.editorOrigin + "/store?site=merchant&order=one",
    );
    const page = config.siteOrigin + "/sites/merchant/" + shop;
    expect(await storeReceiptUrl(id, "owner", "one", page)).toBe(
      page + "?order=one",
    );
  });
  it("returns shoppers to a connected merchant domain and rejects unrelated and disconnected destinations", async () => {
    vi.mocked(listDomains).mockResolvedValue([
      { hostname: "merchant.test", status: "connected" },
      { hostname: "retired.test", status: "disconnected" },
    ] as Awaited<ReturnType<typeof listDomains>>);
    const page = "https://merchant.test/" + shop;
    expect(await storeReceiptUrl(id, "owner", "one", page)).toBe(
      page + "?order=one",
    );
    for (const target of [
      "https://other.test/" + shop,
      "https://retired.test/" + shop,
      page + "?next=elsewhere",
      config.siteOrigin + "/sites/different/" + shop,
    ]) {
      await expect(
        storeReceiptUrl(id, "owner", "one", target),
      ).rejects.toMatchObject({ status: 422 });
    }
    expect(listDomains).toHaveBeenCalledWith("owner", id);
  });
});
