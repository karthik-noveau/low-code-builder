// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Storefront } from "../../src/commerce/Storefront";
import { MarketsEditor } from "../../src/commerce/MarketsEditor";
import { configurePublishedStore } from "../../src/commerce/published-store";
import type { StoreSettings } from "../../src/commerce/types";

const settings: StoreSettings = {
  name: "North Home",
  siteId: "north",
  enabled: true,
  revision: 1,
  contactEmail: "",
  currency: "USD",
  headline: "Goods for your home",
  introduction: "Made in small batches.",
  catalogColumns: 3,
  catalogImageShape: "square",
  markets: [
    {
      id: "default",
      name: "Home",
      currency: "USD",
      countries: ["US"],
      language: "en",
      shipping: 0,
      freeShippingFrom: 0,
      taxBasisPoints: 0,
    },
  ],
};
const quote = {
  currency: "USD",
  lines: [],
  marketId: "default",
  subtotal: 0,
  discount: 0,
  shipping: 0,
  tax: 0,
  total: 0,
  discountCode: "",
};
const shopUrl = "/sites/north/_store/shop.html";
beforeEach(() => {
  history.replaceState({}, "", shopUrl);
  localStorage.clear();
  sessionStorage.clear();
  configurePublishedStore({
    siteId: "north",
    api: "https://api.example",
    images: {},
    assetOrigin: "https://editor.example",
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function serve() {
  const fetcher = vi.fn(async (input: string) => {
    const url = new URL(input);
    expect(url.origin).toBe("https://api.example");
    expect(url.pathname).toMatch(/^\/store\/north(?:\/|$)/);
    const response = url.pathname.endsWith("/cart/read")
      ? {
          cart: {
            revision: 1,
            lines: [],
            marketId: "default",
            country: "US",
            discountCode: "",
          },
          quote,
        }
      : url.pathname.endsWith("/receipt")
        ? {
            order: {
              ...quote,
              id: "old-order",
              email: "buyer@example.test",
              status: "paid",
              createdAt: "2026-01-01",
              payment: "local-sandbox",
              address: {
                name: "Buyer",
                line1: "1 Main",
                city: "Town",
                postalCode: "10001",
                country: "US",
              },
            },
          }
        : url.pathname.endsWith("/events")
          ? { ok: true }
          : {
              settings,
              products: [],
              content: [],
              sandbox: true,
              accounts: true,
            };
    return new Response(JSON.stringify(response));
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
describe("merchant storefront", () => {
  it("renders merchant catalog settings and uses the published tenant and account route", async () => {
    history.replaceState({}, "", shopUrl + "?site=other");
    serve();
    const { container } = render(<Storefront siteId="north" />);
    await screen.findByRole("heading", { name: settings.headline });
    expect(
      container.querySelector(".store-grid")?.getAttribute("data-columns"),
    ).toBe("3");
    expect(
      container.querySelector(".store-grid")?.getAttribute("data-image-shape"),
    ).toBe("square");
    expect(
      screen.getByRole("link", { name: "Your account" }).getAttribute("href"),
    ).toBe("account.html");
    fireEvent.click(screen.getByRole("button", { name: /Cart \(/ }));
    expect(location.search).toContain("view=cart");
    cleanup();
    render(<Storefront siteId="north" />);
    await screen.findByRole("heading", { name: "Your cart" });
  });
  it("reopens a paid receipt without losing a newer cart or placing the secret in the URL", async () => {
    const key = "forma-store-cart-north";
    localStorage.setItem(key, "new-cart");
    localStorage.setItem(
      "forma-store-receipt-north",
      JSON.stringify({ orderId: "recent-order", receipt: "recent-receipt" }),
    );
    localStorage.setItem(
      "forma-store-receipt-north:old-order",
      JSON.stringify({
        orderId: "old-order",
        receipt: "private-receipt",
        cartToken: "old-cart",
      }),
    );
    history.replaceState({}, "", shopUrl + "?order=old-order");
    serve();
    render(<Storefront siteId="north" />);
    await screen.findByRole("heading", { name: "Thank you for your order." });
    expect(localStorage.getItem(key)).toBe("new-cart");
    expect(location.search).toBe("?order=old-order");
  });
  it("lets the merchant change catalog copy, grid and image shape together", async () => {
    const save = vi.fn().mockResolvedValue(true);
    render(
      <MarketsEditor
        settings={settings}
        busy={false}
        canManage
        onSave={save}
      />,
    );
    fireEvent.change(screen.getByLabelText("Catalog headline"), {
      target: { value: "Winter collection" },
    });
    fireEvent.change(screen.getByLabelText("Catalog introduction"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Desktop product columns"), {
      target: { value: "4" },
    });
    fireEvent.change(screen.getByLabelText("Catalog image shape"), {
      target: { value: "landscape" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save store settings" }),
    );
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          headline: "Winter collection",
          introduction: "",
          catalogColumns: 4,
          catalogImageShape: "landscape",
        }),
      ),
    );
  });
});
