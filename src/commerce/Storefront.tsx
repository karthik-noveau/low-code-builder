import { useEffect, useState, type FormEvent, type MouseEvent } from "react";
import { shopperToken, storeRequest } from "./client";
import { productImage, publishedStore, shopperHref } from "./published-store";
import {
  startStoreTracking,
  trackPurchaseOnce,
  trackStore,
  type StoreTracking,
} from "./storeTracking";
import { ApiError } from "../cloud/client";
import {
  money,
  type CartLine,
  type Address,
  type ContentEntry,
  type Market,
  type Order,
  type Product,
  type Quote,
  type StoreSettings,
} from "./types";
import { returnLabel, statusLabel } from "./labels";
import "./commerce.css";
import "./storefront.css";

interface Cart {
  revision: number;
  lines: CartLine[];
  marketId: string;
  country: string;
  discountCode: string;
}
interface CartResponse {
  token?: string;
  cart: Cart;
  quote: Quote;
}
interface StoreData {
  settings: StoreSettings;
  products: Product[];
  content: ContentEntry[];
  sandbox: boolean;
  /** Whether this store takes orders (the owner connected Stripe or Razorpay, or the local sandbox). */
  checkout?: boolean;
  /** Whether shoppers can sign in to a customer account here. */
  accounts?: boolean;
  /** The website's Google Analytics and Meta Pixel, for store events. */
  tracking?: StoreTracking;
}
type Page = "shop" | "cart" | "checkout" | "receipt" | "journal" | "contact";
function linkedPage(params: URLSearchParams): Page {
  if (params.has("story")) return "journal";
  const view = params.get("view");
  return view === "cart" ||
    view === "checkout" ||
    view === "contact" ||
    view === "journal"
    ? view
    : "shop";
}
/**
 * Where this visit came from, kept for the tab so an order is credited to it
 * (backend/insights.ts): a campaign link's utm_* (also passed on by the
 * site's own links), an ad click, or the site that linked here.
 */
function visitSource(siteId: string) {
  const key = `forma-store-source-${siteId}`;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) return JSON.parse(saved) as Record<string, string>;
  } catch {
    /* Not kept: work it out again. */
  }
  const params = new URLSearchParams(location.search);
  let referrer = "";
  try {
    const r = document.referrer ? new URL(document.referrer) : null;
    if (r && r.host !== location.host) referrer = r.host.replace(/^www\./, "");
  } catch {
    /* No usable referrer. */
  }
  const source = {
    source:
      params.get("utm_source") ||
      (params.get("gclid") ? "google" : params.get("fbclid") ? "facebook" : ""),
    medium:
      params.get("utm_medium") ||
      (params.get("gclid") ? "cpc" : params.get("fbclid") ? "social" : ""),
    campaign: params.get("utm_campaign") || "",
    content: params.get("utm_content") || "",
    referrer,
  };
  try {
    sessionStorage.setItem(key, JSON.stringify(source));
  } catch {
    /* Credited for this page only. */
  }
  return source;
}
/** "India" for "IN", in the shopper's language; the code if it isn't known. */
function countryName(code: string) {
  try {
    return (
      new Intl.DisplayNames(undefined, { type: "region" }).of(code) || code
    );
  } catch {
    return code;
  }
}
const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please try again.";
function Totals({ quote }: { quote: Quote }) {
  return (
    <div>
      {(
        [
          ["Subtotal", quote.subtotal],
          ["Discount", -quote.discount],
          ["Shipping", quote.shipping],
          ["Tax", quote.tax],
          ["Total", quote.total],
        ] as [string, number][]
      )
        .filter(([label, amount]) => label !== "Discount" || amount !== 0)
        .map(([label, amount]) => (
          <div
            key={label}
            className={`commerce-total-row ${label === "Total" ? "total" : ""}`}
          >
            <span>{label}</span>
            <strong>{money(amount, quote.currency)}</strong>
          </div>
        ))}
    </div>
  );
}

export function Storefront({ siteId }: { siteId: string }) {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [checkoutFields, setCheckoutFields] = useState({
    email: "",
    name: "",
    line1: "",
    city: "",
    postalCode: "",
  });
  const [requestedProduct, setRequestedProduct] = useState(
    () => new URLSearchParams(location.search).get("product") || "",
  );
  const unsubscribeToken = new URLSearchParams(location.search).get(
    "unsubscribe",
  );
  const [data, setData] = useState<StoreData>(),
    [cart, setCart] = useState<CartResponse>(),
    [token, setToken] = useState("");
  const [page, setPage] = useState<Page>(() =>
      linkedPage(new URLSearchParams(location.search)),
    ),
    [marketId, setMarketId] = useState(""),
    [country, setCountry] = useState("");
  const [search, setSearch] = useState(""),
    // ?collection= opens one collection (links from an old store's collection pages).
    [collection, setCollection] = useState(
      () => new URLSearchParams(location.search).get("collection") ?? "",
    ),
    [discount, setDiscount] = useState("");
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [order, setOrder] = useState<Order>(),
    [receipt, setReceipt] = useState("");
  const [orderCartToken, setOrderCartToken] = useState("");
  const [linkedOrder, setLinkedOrder] = useState(() =>
    new URLSearchParams(location.search).get("order"),
  );
  const [article, setArticleState] = useState<ContentEntry>();
  // A story's slug is its address: ?story=<slug> opens it, and opening one updates the URL.
  const setArticle = (entry?: ContentEntry) => {
    setArticleState(entry);
    const url = new URL(location.href);
    if (entry) url.searchParams.set("story", entry.slug);
    else url.searchParams.delete("story");
    history.replaceState(history.state, "", url);
  };
  const storageKey = `forma-store-cart-${siteId}`;
  const receiptKey = `forma-store-receipt-${siteId}`;
  /** The bought cart is done with: start a fresh one. */
  const clearCart = () => {
    setCart(undefined);
    setToken("");
    try {
      if (localStorage.getItem(storageKey) === token)
        localStorage.removeItem(storageKey);
    } catch {
      /* No persistent cart. */
    }
  };
  useEffect(() => {
    const token = shopperToken.get(siteId);
    if (page !== "checkout" || !token || data?.accounts === false) return;
    let active = true;
    storeRequest<{ addresses: Address[]; email: string }>(
      siteId,
      "account/read",
      { token, orders: false },
    )
      .then((profile) => {
        if (active) {
          setAddresses(profile.addresses);
          setCheckoutFields((current) => ({
            ...current,
            email: current.email || profile.email,
          }));
        }
      })
      .catch(() => {
        /* Guest checkout remains available when profile loading fails. */
      });
    return () => {
      active = false;
    };
  }, [page, siteId, data?.accounts]);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await storeRequest<StoreData>(siteId);
        if (!active) return;
        setData(result);
        startStoreTracking(result.tracking);
        const story = new URLSearchParams(location.search).get("story");
        const linked = story
          ? result.content.find((entry) => entry.slug === story)
          : undefined;
        if (linked) {
          setPage("journal");
          setArticleState(linked);
        }
        setMarketId(result.settings.markets[0].id);
        setCountry(result.settings.markets[0].countries[0]);
        try {
          visitSource(siteId);
          const key = `forma-store-visit-${siteId}`;
          if (!sessionStorage.getItem(key)) {
            const id = crypto.randomUUID();
            await storeRequest(siteId, "events", { id, name: "store.visit" });
            sessionStorage.setItem(key, id);
          }
        } catch {
          /* Analytics must never prevent shopping. */
        }
        let saved = "";
        try {
          saved = localStorage.getItem(storageKey) || "";
        } catch {
          /* Cart can remain in memory. */
        }
        if (saved) {
          try {
            const restored = await storeRequest<CartResponse>(
              siteId,
              "cart/read",
              { token: saved },
            );
            if (active) {
              setToken(saved);
              setCart(restored);
              setMarketId(restored.cart.marketId);
              setCountry(restored.cart.country);
              setDiscount(restored.cart.discountCode);
            }
          } catch (e) {
            if (e instanceof ApiError && e.status === 404) {
              try {
                localStorage.removeItem(storageKey);
              } catch {
                /* In-memory fallback. */
              }
            } else if (active) {
              setToken(saved);
              setError(
                `Your saved cart needs attention: ${messageOf(e)}. Clear it or add a product to start again.`,
              );
            }
          }
        }
      } catch (e) {
        if (active) setError(messageOf(e));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [siteId, storageKey]);
  // Back from Stripe or Razorpay (?order=<id>): show that order's receipt.
  const loaded = !!data;
  useEffect(() => {
    if (!loaded || loading || !linkedOrder) return;
    let active = true;
    const id = linkedOrder;
    let saved:
      { orderId: string; receipt: string; cartToken?: string } | undefined;
    try {
      saved =
        JSON.parse(
          localStorage.getItem(`${receiptKey}:${id}`) ||
            localStorage.getItem(receiptKey) ||
            "null",
        ) ?? undefined;
    } catch {
      /* Nothing saved in this browser. */
    }
    if (saved?.orderId !== id) {
      setError(
        "This order was placed in another browser. Its confirmation is in your email.",
      );
      return;
    }
    const { receipt: secret } = saved;
    setOrderCartToken(saved.cartToken || "");
    void storeRequest<{ order: Order }>(siteId, `orders/${id}/receipt`, {
      receipt: secret,
    })
      .then((result) => {
        if (!active) return;
        setOrder(result.order);
        setReceipt(secret);
        setPage("receipt");
        if (result.order.status === "paid" && saved.cartToken) {
          try {
            if (localStorage.getItem(storageKey) === saved.cartToken) {
              localStorage.removeItem(storageKey);
              setCart(undefined);
              setToken("");
            }
          } catch {
            /* No persistent cart. */
          }
        }
      })
      .catch((e) => {
        if (active) setError(messageOf(e));
      });
    return () => {
      active = false;
    };
  }, [loaded, loading, linkedOrder, siteId, receiptKey, storageKey]);
  const market =
    data?.settings.markets.find((m) => m.id === marketId) ||
    data?.settings.markets[0];
  const updateCart = async (lines: CartLine[], changes: Partial<Cart> = {}) => {
    setBusy(true);
    setError("");
    try {
      // A cart whose current prices cannot be loaded is replaced explicitly on the next edit.
      const result = await storeRequest<CartResponse>(siteId, "cart", {
        ...(cart ? { token, revision: cart.cart.revision } : {}),
        lines,
        marketId,
        country,
        discountCode: discount,
        ...changes,
      });
      setCart(result);
      setMarketId(result.cart.marketId);
      setCountry(result.cart.country);
      setDiscount(result.cart.discountCode);
      if (result.token) {
        setToken(result.token);
        try {
          localStorage.setItem(storageKey, result.token);
        } catch {
          setNotice(
            "Your cart is saved for this visit. Browser storage is unavailable.",
          );
        }
      }
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async (productId: string, variantId: string, quantity = 1) => {
    const lines = [...(cart?.cart.lines || [])];
    const existing = lines.find(
      (line) => line.productId === productId && line.variantId === variantId,
    );
    const updated = existing
      ? lines.map((line) =>
          line === existing
            ? { ...line, quantity: line.quantity + quantity }
            : line,
        )
      : [...lines, { productId, variantId, quantity }];
    if (await updateCart(updated)) {
      setNotice("Added to your cart.");
      // Adding straight from the catalog still means the shopper chose this
      // product: count it as viewed (once per visit) so the funnel adds up.
      try {
        const key = `forma-store-view-${siteId}-${productId}`;
        if (!sessionStorage.getItem(key)) {
          const id = crypto.randomUUID();
          sessionStorage.setItem(key, id);
          void storeRequest(siteId, "events", {
            id,
            name: "product.view",
          }).catch(() => undefined);
        }
      } catch {
        /* Analytics must never prevent shopping. */
      }
      const product = data?.products.find((p) => p.id === productId);
      const variant = product?.variants.find((v) => v.id === variantId);
      if (product && variant && data)
        trackStore("add_to_cart", {
          currency: data.settings.currency,
          value: variant.price * quantity,
          items: [
            {
              id: product.id,
              name: product.title,
              price: variant.price,
              quantity,
            },
          ],
        });
    }
  };
  /** The store page scrolls itself (the app pins the window; commerce.css). */
  const toTop = (behavior: ScrollBehavior = "auto") =>
    document
      .querySelector(".commerce-app.storefront")
      ?.scrollTo({ top: 0, behavior });
  /** A product's own page; its address is ?product=<id>, so Back returns. */
  const openProduct = (id: string) => {
    const url = new URL(location.href);
    url.searchParams.set("product", id);
    for (const key of ["view", "story", "order"]) url.searchParams.delete(key);
    setLinkedOrder(null);
    history.pushState(null, "", url);
    setRequestedProduct(id);
    setPage("shop");
    setError("");
    setNotice("");
    toTop();
  };
  useEffect(() => {
    const back = () => {
      const params = new URLSearchParams(location.search);
      setRequestedProduct(params.get("product") || "");
      setCollection(params.get("collection") || "");
      setArticleState(
        data?.content.find((entry) => entry.slug === params.get("story")),
      );
      setPage(linkedPage(params));
      setLinkedOrder(params.get("order"));
      setError("");
      setNotice("");
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [data]);
  // Each product page opened counts once per visit.
  useEffect(() => {
    if (
      !requestedProduct ||
      !data?.products.some((p) => p.id === requestedProduct)
    )
      return;
    try {
      const key = `forma-store-view-${siteId}-${requestedProduct}`;
      if (sessionStorage.getItem(key)) return;
      const id = crypto.randomUUID();
      sessionStorage.setItem(key, id);
      void storeRequest(siteId, "events", { id, name: "product.view" }).catch(
        () => undefined,
      );
      const viewed = data?.products.find((p) => p.id === requestedProduct);
      if (viewed && data)
        trackStore("view_item", {
          currency: data.settings.currency,
          value: Math.min(...viewed.variants.map((v) => v.price)),
          items: [
            {
              id: viewed.id,
              name: viewed.title,
              price: Math.min(...viewed.variants.map((v) => v.price)),
              quantity: 1,
            },
          ],
        });
    } catch {
      /* Analytics must never prevent shopping. */
    }
  }, [requestedProduct, data, siteId]);
  // Google Analytics and the Meta Pixel hear about checkouts and purchases.
  useEffect(() => {
    if (page !== "checkout" || !cart || !data) return;
    trackStore("begin_checkout", {
      currency: cart.quote.currency,
      value: cart.quote.total,
      items: cart.quote.lines.map((l) => ({
        id: l.productId,
        name: l.title,
        price: l.unitPrice,
        quantity: l.quantity,
      })),
    });
    // Once per visit to the checkout page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);
  useEffect(() => {
    if (!order || (order.status !== "paid" && order.status !== "fulfilled"))
      return;
    trackPurchaseOnce(order.id, {
      currency: order.currency,
      value: order.total,
      items: order.lines.map((l) => ({
        id: l.productId,
        name: l.title,
        price: l.unitPrice,
        quantity: l.quantity,
      })),
    });
  }, [order]);
  const navigate = (next: Page, orderId?: string) => {
    const url = new URL(location.href);
    for (const key of ["product", "story", "view", "order"])
      url.searchParams.delete(key);
    if (next === "receipt" && orderId) url.searchParams.set("order", orderId);
    else if (next !== "shop") url.searchParams.set("view", next);
    if (location.href !== url.href) history.pushState(null, "", url);
    setRequestedProduct("");
    setArticleState(undefined);
    setLinkedOrder(null);
    setPage(next);
    setError("");
    setNotice("");
    toTop("smooth");
  };
  const placeOrder = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await storeRequest<{
        orderId: string;
        receipt: string;
        url?: string;
      }>(siteId, "checkout", {
        token,
        email: values.get("email"),
        address: {
          name: values.get("name"),
          line1: values.get("line1"),
          city: values.get("city"),
          postalCode: values.get("postalCode"),
          country,
        },
        attribution: visitSource(siteId),
        ...(publishedStore() && {
          returnTo: location.origin + location.pathname,
        }),
      });
      const saved = {
        orderId: result.orderId,
        receipt: result.receipt,
        cartToken: token,
      };
      try {
        // Preserve the previous receipt from older stores that kept only the last order.
        const previous = localStorage.getItem(receiptKey);
        if (previous) {
          try {
            const old = JSON.parse(previous) as { orderId?: string };
            if (
              old.orderId &&
              !localStorage.getItem(`${receiptKey}:${old.orderId}`)
            ) {
              localStorage.setItem(`${receiptKey}:${old.orderId}`, previous);
            }
          } catch {
            /* A corrupt older receipt does not prevent saving this order. */
          }
        }
        const value = JSON.stringify(saved);
        localStorage.setItem(receiptKey, value);
        localStorage.setItem(`${receiptKey}:${saved.orderId}`, value);
      } catch {
        /* Receipt remains available in the current visit. */
      }
      // Paying happens on Stripe or Razorpay, which send the shopper back
      // here with ?order=<id>.
      if (result.url) {
        location.assign(result.url);
        return;
      }
      setOrderCartToken(token);
      setReceipt(result.receipt);
      const receiptData = await storeRequest<{ order: Order }>(
        siteId,
        `orders/${result.orderId}/receipt`,
        { receipt: result.receipt },
      );
      setOrder(receiptData.order);
      navigate("receipt", result.orderId);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };
  const pay = async (outcome: "approved" | "declined") => {
    if (!order) return;
    setBusy(true);
    setError("");
    try {
      const result = await storeRequest<{ order: Order }>(
        siteId,
        `orders/${order.id}/pay-local`,
        { receipt, outcome },
      );
      setOrder(result.order);
      if (result.order.status !== "pending") {
        if (orderCartToken && orderCartToken === token) clearCart();
        setNotice("Test payment completed. No money was taken.");
      }
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  /** Asks again whether a pending order is paid (after paying elsewhere). */
  const checkPayment = async () => {
    if (!order) return;
    setBusy(true);
    setError("");
    try {
      const result = await storeRequest<{ order: Order }>(
        siteId,
        `orders/${order.id}/receipt`,
        { receipt },
      );
      setOrder(result.order);
      if (
        result.order.status === "paid" &&
        orderCartToken &&
        orderCartToken === token
      )
        clearCart();
      else if (result.order.status === "pending")
        setNotice("No payment yet. If you’ve just paid, give it a minute.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  const restoreReceipt = async () => {
    try {
      const stored = localStorage.getItem(receiptKey);
      if (!stored)
        throw new Error("No previous order is saved in this browser.");
      const saved = JSON.parse(stored) as {
        orderId: string;
        receipt: string;
        cartToken?: string;
      };
      const result = await storeRequest<{ order: Order }>(
        siteId,
        `orders/${saved.orderId}/receipt`,
        { receipt: saved.receipt },
      );
      setOrder(result.order);
      setReceipt(saved.receipt);
      setOrderCartToken(saved.cartToken || "");
      navigate("receipt", saved.orderId);
    } catch (e) {
      setError(messageOf(e));
    }
  };
  const content = () => {
    if (!data || !market) return null;
    if (page === "shop") {
      // A link to a product that's gone (or hidden) shows the whole catalog.
      const linked = data.products.find((p) => p.id === requestedProduct);
      if (linked)
        return (
          <ProductPage
            key={`${linked.id}-${market.id}`}
            product={linked}
            related={data.products
              .filter(
                (p) =>
                  p.id !== linked.id &&
                  !!linked.collection &&
                  p.collection === linked.collection,
              )
              .slice(0, 3)}
            market={market}
            baseCurrency={data.settings.currency}
            busy={busy}
            onAdd={(variant, quantity) => add(linked.id, variant, quantity)}
            onOpen={openProduct}
            onBack={() => navigate("shop")}
          />
        );
      const products = data.products.filter(
        (p) =>
          `${p.title} ${p.description} ${p.collection} ${Object.values(
            p.translations,
          )
            .map((t) => `${t.title} ${t.description}`)
            .join(" ")}`
            .toLowerCase()
            .includes(search.toLowerCase()) &&
          (!collection || p.collection === collection),
      );
      return (
        <>
          <section className="store-hero">
            <div>
              <span className="store-eyebrow">
                Welcome to {data.settings.name}
              </span>
              <h1>{data.settings.headline || "Find your next favorite."}</h1>
              <p>
                {data.settings.introduction ??
                  "Thoughtful products, ready to make part of your everyday."}
              </p>
            </div>
            <label className="commerce-field store-market">
              Shopping in
              <select
                value={marketId}
                disabled={busy}
                onChange={(e) => {
                  const next = data.settings.markets.find(
                    (m) => m.id === e.target.value,
                  )!;
                  if (cart) {
                    void updateCart(cart.cart.lines, {
                      marketId: next.id,
                      country: next.countries[0],
                      discountCode: "",
                    });
                  } else {
                    setMarketId(next.id);
                    setCountry(next.countries[0]);
                  }
                }}
              >
                {data.settings.markets.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name} · {m.currency}
                  </option>
                ))}
              </select>
            </label>
          </section>
          <div className="store-toolbar">
            <div
              className="store-collections"
              role="group"
              aria-label="Collection"
            >
              {[
                "",
                ...new Set(
                  data.products.map((p) => p.collection).filter(Boolean),
                ),
              ].map((c) => (
                <button
                  key={c || "all"}
                  aria-pressed={collection === c}
                  onClick={() => {
                    const url = new URL(location.href);
                    if (c) url.searchParams.set("collection", c);
                    else url.searchParams.delete("collection");
                    if (url.href !== location.href)
                      history.pushState(null, "", url);
                    setCollection(c);
                  }}
                >
                  {c || "All"}
                </button>
              ))}
            </div>
            <label className="store-search">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 6 6" />
              </svg>
              <input
                aria-label="Search store products"
                placeholder="Search products"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
          <div
            className="store-grid"
            data-columns={data.settings.catalogColumns}
            data-image-shape={data.settings.catalogImageShape}
          >
            {products.map((product) => (
              <ProductCard
                key={`${product.id}-${market.id}`}
                product={product}
                language={market.language}
                currency={market.currency}
                baseCurrency={data.settings.currency}
                busy={busy}
                onAdd={(variant) => add(product.id, variant)}
                onOpen={() => openProduct(product.id)}
              />
            ))}
          </div>
          {!products.length && (
            <div className="store-empty">
              <h2>
                {search || collection
                  ? "No matching products"
                  : "Something good is on the way"}
              </h2>
              <p className="commerce-muted">
                {search || collection
                  ? "Try another search or collection."
                  : "This store has not added any available products yet."}
              </p>
            </div>
          )}
        </>
      );
    }
    if (
      page === "cart" ||
      (page === "checkout" &&
        (!cart?.cart.lines.length || data.checkout === false))
    )
      return (
        <div className="store-cart">
          <h1>Your cart</h1>
          {!cart?.cart.lines.length ? (
            <div className="store-empty">
              <h2>Your cart is waiting</h2>
              <p className="commerce-muted">
                Explore the collection and add something you like.
              </p>
              <button
                className="commerce-button"
                onClick={() => navigate("shop")}
              >
                Continue shopping
              </button>
            </div>
          ) : (
            <div className="commerce-columns">
              <div className="commerce-panel">
                {cart.quote.lines.map((line) => (
                  <div className="store-cart-line" key={line.variantId}>
                    <ProductThumb
                      title={line.title}
                      image={
                        data.products.find((p) => p.id === line.productId)
                          ?.image
                      }
                    />
                    <div>
                      <strong>{line.title}</strong>
                      <p>
                        {line.variant} ·{" "}
                        {money(line.unitPrice, cart.quote.currency)} each
                      </p>
                    </div>
                    <input
                      type="number"
                      aria-label={`Quantity for ${line.title} ${line.variant}`}
                      min="1"
                      max="99"
                      value={line.quantity}
                      disabled={busy}
                      onChange={(e) => {
                        const quantity = Number(e.target.value);
                        if (Number.isInteger(quantity) && quantity > 0)
                          void updateCart(
                            cart.cart.lines.map((l) =>
                              l.variantId === line.variantId
                                ? { ...l, quantity }
                                : l,
                            ),
                          );
                      }}
                    />
                    <div className="commerce-actions">
                      <strong>{money(line.total, cart.quote.currency)}</strong>
                      <button
                        className="commerce-link"
                        disabled={busy}
                        onClick={() =>
                          void updateCart(
                            cart.cart.lines.filter(
                              (l) => l.variantId !== line.variantId,
                            ),
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  className="commerce-link"
                  onClick={() => navigate("shop")}
                >
                  ← Continue shopping
                </button>
              </div>
              <div className="commerce-panel commerce-form">
                <h2>Order summary</h2>
                <label className="commerce-field">
                  Delivery country
                  <select
                    value={country}
                    disabled={busy}
                    onChange={(e) =>
                      void updateCart(cart.cart.lines, {
                        country: e.target.value,
                      })
                    }
                  >
                    {market.countries.map((c) => (
                      <option key={c} value={c}>
                        {countryName(c)}
                      </option>
                    ))}
                  </select>
                </label>
                <form
                  className="commerce-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void updateCart(cart.cart.lines);
                  }}
                >
                  <label className="commerce-field">
                    Discount code
                    <input
                      value={discount}
                      onChange={(e) =>
                        setDiscount(e.target.value.toUpperCase())
                      }
                    />
                  </label>
                  <button className="commerce-button secondary" disabled={busy}>
                    Apply discount
                  </button>
                </form>
                <Totals quote={cart.quote} />
                {data?.checkout === false ? (
                  <div className="commerce-notice" role="status">
                    This store doesn’t take online orders yet. To order,{" "}
                    <button
                      className="commerce-link"
                      onClick={() => navigate("contact")}
                    >
                      contact the store
                    </button>
                    .
                  </div>
                ) : (
                  <button
                    className="commerce-button"
                    disabled={busy}
                    onClick={() => navigate("checkout")}
                  >
                    Continue to checkout
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      );
    if (page === "checkout" && cart)
      return (
        <div className="store-cart">
          <h1>Checkout</h1>
          <div className="commerce-columns">
            <form
              className="commerce-panel commerce-form"
              onSubmit={(e) => void placeOrder(e)}
            >
              <h2>Contact & delivery</h2>
              {addresses.some((address) => address.country === country) && (
                <label className="commerce-field">
                  Saved delivery address
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value === "") return;
                      const address = addresses[Number(e.target.value)];
                      setCheckoutFields((current) => ({
                        ...current,
                        name: address.name,
                        line1: address.line1,
                        city: address.city,
                        postalCode: address.postalCode,
                      }));
                    }}
                  >
                    <option value="" disabled>
                      Choose an address
                    </option>
                    {addresses.map(
                      (address, index) =>
                        address.country === country && (
                          <option key={index} value={index}>
                            {address.name} · {address.line1}
                          </option>
                        ),
                    )}
                  </select>
                </label>
              )}

              <label className="commerce-field">
                Email
                <input
                  type="email"
                  name="email"
                  value={checkoutFields.email}
                  onChange={(e) =>
                    setCheckoutFields((current) => ({
                      ...current,
                      email: e.target.value,
                    }))
                  }
                  autoComplete="email"
                  required
                />
              </label>
              <label className="commerce-field">
                Full name
                <input
                  name="name"
                  value={checkoutFields.name}
                  onChange={(e) =>
                    setCheckoutFields((current) => ({
                      ...current,
                      name: e.target.value,
                    }))
                  }
                  autoComplete="name"
                  required
                  maxLength={100}
                />
              </label>
              <label className="commerce-field">
                Street address
                <input
                  name="line1"
                  value={checkoutFields.line1}
                  onChange={(e) =>
                    setCheckoutFields((current) => ({
                      ...current,
                      line1: e.target.value,
                    }))
                  }
                  autoComplete="address-line1"
                  required
                  maxLength={200}
                />
              </label>
              <div className="commerce-form-grid">
                <label className="commerce-field">
                  City
                  <input
                    name="city"
                    value={checkoutFields.city}
                    onChange={(e) =>
                      setCheckoutFields((current) => ({
                        ...current,
                        city: e.target.value,
                      }))
                    }
                    autoComplete="address-level2"
                    required
                    maxLength={100}
                  />
                </label>
                <label className="commerce-field">
                  Postal code
                  <input
                    name="postalCode"
                    value={checkoutFields.postalCode}
                    onChange={(e) =>
                      setCheckoutFields((current) => ({
                        ...current,
                        postalCode: e.target.value,
                      }))
                    }
                    autoComplete="postal-code"
                    required
                    maxLength={30}
                  />
                </label>
              </div>
              <p className="commerce-muted">
                Delivery country: {countryName(country)}.{" "}
                <button
                  type="button"
                  className="commerce-link"
                  onClick={() => navigate("cart")}
                >
                  Change
                </button>
              </p>
              <button className="commerce-button" disabled={busy}>
                {busy
                  ? "Preparing order…"
                  : data?.sandbox
                    ? "Continue to test payment"
                    : "Continue to payment"}
              </button>
              <button
                className="commerce-link"
                type="button"
                onClick={() => navigate("cart")}
              >
                Back to cart
              </button>
            </form>
            <div className="commerce-panel">
              <h2>Your order</h2>
              <div className="commerce-order-lines">
                {cart.quote.lines.map((line) => (
                  <div key={line.variantId}>
                    <span>
                      {line.title} × {line.quantity}
                    </span>
                    <span>{money(line.total, cart.quote.currency)}</span>
                  </div>
                ))}
              </div>
              <Totals quote={cart.quote} />
            </div>
          </div>
        </div>
      );
    if (page === "receipt" && order)
      return (
        <div className="store-cart">
          <h1>
            {order.status === "pending"
              ? order.payment === "local-sandbox"
                ? "Complete your test payment"
                : "Finishing your payment"
              : order.status === "cancelled"
                ? order.expired
                  ? "This checkout expired"
                  : "Order cancelled"
                : order.status === "refunded"
                  ? "Order refunded"
                  : "Thank you for your order."}
          </h1>
          <div className="commerce-panel commerce-form">
            <div className="commerce-toolbar">
              <div>
                <h2>#{order.id.slice(0, 8)}</h2>
                <p className="commerce-muted">{order.email}</p>
              </div>
              <span className="commerce-badge">
                {statusLabel(order.status)}
              </span>
            </div>
            <div className="commerce-order-lines">
              {order.lines.map((line) => (
                <div key={line.variantId}>
                  <span>
                    {line.title} · {line.variant} × {line.quantity}
                  </span>
                  <span>{money(line.total, order.currency)}</span>
                </div>
              ))}
            </div>
            <Totals quote={order} />
            {order.refunds?.map((r, i) => (
              <p key={i} className="commerce-muted">
                Refunded {money(r.amount, order.currency)} on{" "}
                {new Date(r.createdAt).toLocaleDateString()}
              </p>
            ))}
            {order.tracking && <p>Tracking: {order.tracking}</p>}
            {order.returnRequest ? (
              <p className="commerce-notice">
                {returnLabel(order.returnRequest.status)}:{" "}
                {order.returnRequest.reason}
              </p>
            ) : (
              ["paid", "fulfilled"].includes(order.status) && (
                <form
                  className="commerce-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fields = new FormData(e.currentTarget);
                    setBusy(true);
                    void storeRequest<{ order: Order }>(
                      siteId,
                      `orders/${order.id}/return`,
                      { receipt, reason: fields.get("reason") },
                    )
                      .then((result) => {
                        setOrder(result.order);
                        setNotice(
                          "Return request sent. The store will email you.",
                        );
                      })
                      .catch((e) => setError(messageOf(e)))
                      .finally(() => setBusy(false));
                  }}
                >
                  <label className="commerce-field">
                    Reason for return
                    <textarea name="reason" required maxLength={1000} />
                  </label>
                  <button className="commerce-button secondary" disabled={busy}>
                    Request return
                  </button>
                </form>
              )
            )}
            {order.status === "pending" &&
              order.payment !== "local-sandbox" && (
                <div className="commerce-form">
                  <div className="commerce-notice" role="status">
                    {order.payUrl && order.holdUntil
                      ? `Your items are held for you until ${new Date(order.holdUntil).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}. Nothing is charged until you pay.`
                      : "We’re waiting to hear from the payment provider."}
                  </div>
                  <div className="commerce-actions">
                    {order.payUrl && (
                      <a className="commerce-button" href={order.payUrl}>
                        Go to payment
                      </a>
                    )}
                    <button
                      className="commerce-button secondary"
                      disabled={busy}
                      onClick={() => void checkPayment()}
                    >
                      I’ve paid, check again
                    </button>
                  </div>
                </div>
              )}
            {order.status === "cancelled" && order.expired && (
              <div className="commerce-form">
                <div className="commerce-notice" role="status">
                  Payment didn’t finish in time, so nothing was charged and the
                  items went back to the store. Your cart is still here.
                </div>
                <button
                  className="commerce-button"
                  onClick={() => navigate("cart")}
                >
                  Check out again
                </button>
              </div>
            )}
            {order.stockShort && (
              <div className="commerce-notice" role="status">
                Some items sold out while you were paying. The store will
                contact you about a refund for them.
              </div>
            )}
            {order.status === "pending" &&
              order.payment === "local-sandbox" && (
                <div className="commerce-form">
                  <div className="commerce-notice">
                    This is a test payment, so no money is taken. Don’t enter
                    card details. Choose a result to try the order flow.
                  </div>
                  <div className="commerce-actions">
                    <button
                      className="commerce-button"
                      disabled={busy}
                      onClick={() => void pay("approved")}
                    >
                      Simulate successful payment
                    </button>
                    <button
                      className="commerce-button secondary"
                      disabled={busy}
                      onClick={() => void pay("declined")}
                    >
                      Simulate declined payment
                    </button>
                  </div>
                </div>
              )}
            <button className="commerce-link" onClick={() => navigate("shop")}>
              Continue shopping
            </button>
          </div>
        </div>
      );
    if (page === "journal")
      return (
        <div className="store-cart">
          {article ? (
            <>
              <button
                className="commerce-link"
                onClick={() => setArticle(undefined)}
              >
                ← All stories
              </button>
              <h1>{article.title}</h1>
              <article className="commerce-panel commerce-article">
                {article.body}
              </article>
            </>
          ) : (
            <>
              <h1>From the journal</h1>
              <div className="store-grid">
                {data.content.map((entry) => (
                  <button
                    className="store-article-card"
                    key={entry.id}
                    onClick={() => setArticle(entry)}
                  >
                    <span className="store-eyebrow">
                      {new Date(entry.createdAt).toLocaleDateString()}
                    </span>
                    <h2>{entry.title}</h2>
                    <p className="commerce-muted">
                      {entry.body.slice(0, 150)}
                      {entry.body.length > 150 ? "…" : ""}
                    </p>
                    <span className="commerce-link">Read story →</span>
                  </button>
                ))}
              </div>
              {!data.content.length && (
                <div className="store-empty">
                  <h2>Nothing here yet</h2>
                  <p className="commerce-muted">New stories are coming soon.</p>
                </div>
              )}
            </>
          )}
        </div>
      );
    if (page === "contact")
      return (
        <div className="store-cart">
          <h1>Let’s talk.</h1>
          {data?.settings.contactEmail && (
            <p className="commerce-muted">
              Or email us at{" "}
              <a href={`mailto:${data.settings.contactEmail}`}>
                {data.settings.contactEmail}
              </a>
              .
            </p>
          )}
          <div className="commerce-columns">
            <StoreForm
              kind="contact"
              busy={busy}
              onSubmit={async (input) => {
                setBusy(true);
                setError("");
                try {
                  await storeRequest(siteId, "forms", input);
                  setNotice("Your message has been received.");
                  return true;
                } catch (e) {
                  setError(messageOf(e));
                  return false;
                } finally {
                  setBusy(false);
                }
              }}
            />
            <StoreForm
              kind="newsletter"
              busy={busy}
              onSubmit={async (input) => {
                setBusy(true);
                setError("");
                try {
                  await storeRequest(siteId, "forms", input);
                  setNotice("You’re subscribed. Thank you.");
                  return true;
                } catch (e) {
                  setError(messageOf(e));
                  return false;
                } finally {
                  setBusy(false);
                }
              }}
            />
          </div>
        </div>
      );
    return null;
  };
  return (
    <div className="commerce-app storefront">
      {data?.sandbox && (
        <div className="store-sandbox">
          Demo store · Payments are tests. No money is taken.
        </div>
      )}
      <div className="store-shell">
        <header className="store-header">
          <a
            className="store-logo"
            href={
              publishedStore() ? "../index.html" : shopperHref(siteId, "shop")
            }
          >
            {data?.settings.name || "Store"}
          </a>
          <nav className="store-nav" aria-label="Store navigation">
            <button onClick={() => navigate("shop")}>Shop</button>
            <button onClick={() => navigate("journal")}>Journal</button>
            <button onClick={() => navigate("contact")}>Contact</button>
            <button
              className="store-cart-button"
              onClick={() => navigate("cart")}
            >
              Cart (
              {cart?.cart.lines.reduce((sum, line) => sum + line.quantity, 0) ||
                0}
              )
            </button>
          </nav>
        </header>
        {error && (data || unsubscribeToken) && (
          <div
            className="commerce-notice error"
            role="alert"
            style={{ marginTop: 24 }}
          >
            {error}
          </div>
        )}
        {notice && (
          <div
            className="commerce-notice"
            role="status"
            style={{ marginTop: 24 }}
          >
            {notice}
          </div>
        )}
        {unsubscribeToken ? (
          <main className="store-cart">
            <div className="commerce-panel commerce-form">
              <h1>Newsletter preferences</h1>
              <p className="commerce-muted">
                Unsubscribe from this store's marketing updates. Order
                notifications are separate.
              </p>
              <button
                className="commerce-button"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  setError("");
                  void storeRequest(siteId, "unsubscribe", {
                    token: unsubscribeToken,
                  })
                    .then(() =>
                      setNotice(
                        "You are unsubscribed from this store's newsletter.",
                      ),
                    )
                    .catch((e) => setError(messageOf(e)))
                    .finally(() => setBusy(false));
                }}
              >
                Unsubscribe
              </button>
            </div>
          </main>
        ) : loading ? (
          <p className="commerce-empty" role="status">
            Opening the store…
          </p>
        ) : !data ? (
          <div className="commerce-empty store-closed">
            <h1>This store isn’t open yet</h1>
            <p className="commerce-muted">
              {error && !/not open/i.test(error)
                ? error
                : "Please check back soon."}
            </p>
            {!publishedStore() && (
              <p className="store-closed-owner">
                Own this store?{" "}
                <a href={`/commerce?site=${encodeURIComponent(siteId)}`}>
                  Open it from Store management → Markets
                </a>
              </p>
            )}
          </div>
        ) : (
          <main>{content()}</main>
        )}
        <footer className="store-footer">
          <span>
            © {new Date().getFullYear()} {data?.settings.name}
          </span>
          <div className="commerce-actions">
            <button
              className="commerce-link"
              onClick={() => void restoreReceipt()}
            >
              View your last order
            </button>
            {data?.accounts !== false && (
              <a href={shopperHref(siteId, "account")}>Your account</a>
            )}
            {!publishedStore() && <span>Built with Skynoveau</span>}
          </div>
        </footer>
      </div>
    </div>
  );
}

function ProductCard({
  product,
  language,
  currency,
  baseCurrency,
  busy,
  onAdd,
  onOpen,
}: {
  product: Product;
  language: string;
  currency: string;
  baseCurrency: string;
  busy: boolean;
  onAdd: (variant: string) => Promise<void>;
  onOpen: () => void;
}) {
  const [variantId, setVariantId] = useState(product.variants[0].id);
  const open = (e: MouseEvent) => {
    // A new tab or window opens the page by its address.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    onOpen();
  };
  const params = new URLSearchParams(location.search);
  params.delete("story");
  params.delete("order");
  params.delete("unsubscribe");
  params.set("product", product.id);
  const href = `?${params}`;
  const variant = product.variants.find((v) => v.id === variantId)!;
  const price =
    currency === baseCurrency ? variant.price : variant.prices[currency];
  const translation = product.translations[language];
  return (
    <article className="store-product">
      <a
        href={href}
        onClick={open}
        className="store-product-link"
        tabIndex={-1}
        aria-hidden="true"
      >
        <ProductThumb
          title={translation?.title || product.title}
          image={product.image}
          large
        />
      </a>
      <div className="store-product-body">
        <span className="store-eyebrow">
          {product.collection || "Collection"}
        </span>
        <div className="store-product-title">
          <h2>
            <a href={href} onClick={open}>
              {translation?.title || product.title}
            </a>
          </h2>
          <strong>
            {price === undefined
              ? "Not sold in this market"
              : money(price, currency)}
          </strong>
        </div>
        {(translation?.description || product.description) && (
          <p>{translation?.description || product.description}</p>
        )}
        {product.variants.length > 1 && (
          <select
            aria-label={`Options for ${product.title}`}
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
          >
            {product.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
                {v.stock ? "" : " — sold out"}
              </option>
            ))}
          </select>
        )}
        <button
          className="commerce-button store-add"
          disabled={busy || !variant.stock || price === undefined}
          onClick={() => void onAdd(variant.id)}
        >
          {!variant.stock ? "Sold out" : "Add to cart"}
        </button>
      </div>
    </article>
  );
}
/**
 * A product's own page: the photo large, the options as buttons, a quantity,
 * the whole description and what delivery costs, then more from its
 * collection.
 */
function ProductPage({
  product,
  related,
  market,
  baseCurrency,
  busy,
  onAdd,
  onOpen,
  onBack,
}: {
  product: Product;
  related: Product[];
  market: Market;
  baseCurrency: string;
  busy: boolean;
  onAdd: (variant: string, quantity: number) => Promise<void>;
  onOpen: (id: string) => void;
  onBack: () => void;
}) {
  const firstInStock =
    product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstInStock.id);
  const [quantity, setQuantity] = useState(1);
  const variant =
    product.variants.find((v) => v.id === variantId) ?? firstInStock;
  const price =
    market.currency === baseCurrency
      ? variant.price
      : variant.prices[market.currency];
  const translation = product.translations[market.language];
  const title = translation?.title || product.title;
  const description = translation?.description || product.description;
  const most = Math.max(1, Math.min(variant.stock, 20));
  const amount = Math.min(quantity, most);
  return (
    <>
      <nav className="store-crumbs" aria-label="Breadcrumb">
        <button className="commerce-link" onClick={onBack}>
          All products
        </button>
        {product.collection && (
          <>
            <span aria-hidden="true">/</span>
            <span>{product.collection}</span>
          </>
        )}
      </nav>
      <article className="store-detail">
        <div className="store-detail-media">
          <ProductThumb title={title} image={product.image} large />
        </div>
        <div className="store-detail-body">
          {product.collection && (
            <span className="store-eyebrow">{product.collection}</span>
          )}
          <h1>{title}</h1>
          <p className="store-detail-price">
            {price === undefined
              ? "Not sold in this market"
              : money(price, market.currency)}
          </p>
          {product.variants.length > 1 && (
            <fieldset className="store-options">
              <legend>Option</legend>
              <div>
                {product.variants.map((v) => (
                  <label key={v.id} className={v.stock ? "" : "is-out"}>
                    <input
                      type="radio"
                      name={`option-${product.id}`}
                      checked={v.id === variant.id}
                      onChange={() => {
                        setVariantId(v.id);
                        setQuantity(1);
                      }}
                    />
                    <span>
                      {v.title}
                      {v.stock ? "" : " · sold out"}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <p className="store-stock" role="status">
            {!variant.stock
              ? "Sold out"
              : variant.stock <= 3
                ? `Only ${variant.stock} left`
                : "In stock"}
          </p>
          <div className="store-buy">
            <div className="store-qty" role="group" aria-label="Quantity">
              <button
                type="button"
                aria-label="One fewer"
                disabled={amount <= 1}
                onClick={() => setQuantity(amount - 1)}
              >
                −
              </button>
              <output aria-live="polite">{amount}</output>
              <button
                type="button"
                aria-label="One more"
                disabled={!variant.stock || amount >= most}
                onClick={() => setQuantity(amount + 1)}
              >
                +
              </button>
            </div>
            <button
              className="commerce-button store-add"
              disabled={busy || !variant.stock || price === undefined}
              onClick={() => void onAdd(variant.id, amount)}
            >
              {!variant.stock ? "Sold out" : "Add to cart"}
            </button>
          </div>
          {description && <p className="store-detail-text">{description}</p>}
          <p className="commerce-muted store-delivery">
            {market.shipping
              ? `Delivery in ${market.name}: ${money(market.shipping, market.currency)}${market.freeShippingFrom ? `, free on orders over ${money(market.freeShippingFrom, market.currency)}` : ""}.`
              : `Free delivery in ${market.name}.`}
          </p>
        </div>
      </article>
      {!!related.length && (
        <section className="store-related">
          <h2>More from {product.collection}</h2>
          <div className="store-grid">
            {related.map((p) => (
              <ProductCard
                key={`${p.id}-${market.id}`}
                product={p}
                language={market.language}
                currency={market.currency}
                baseCurrency={baseCurrency}
                busy={busy}
                onAdd={(v) => onAdd(v, 1)}
                onOpen={() => onOpen(p.id)}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
/** A product image, or a calm lettered tile when there is none. */
function ProductThumb({
  title,
  image,
  large,
}: {
  title: string;
  image?: string;
  large?: boolean;
}) {
  const className = `store-thumb ${large ? "is-large" : ""}`;
  return image ? (
    <img
      className={className}
      src={productImage(image)}
      alt={large ? title : ""}
      loading="lazy"
    />
  ) : (
    <div className={`${className} is-empty`} aria-hidden="true">
      {title.trim()[0]?.toUpperCase()}
    </div>
  );
}
function StoreForm({
  kind,
  busy,
  onSubmit,
}: {
  kind: "contact" | "newsletter";
  busy: boolean;
  onSubmit: (input: unknown) => Promise<boolean>;
}) {
  return (
    <form
      className="commerce-panel commerce-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fields = new FormData(form);
        void onSubmit({
          kind,
          name: fields.get("name") || "",
          email: fields.get("email"),
          message: fields.get("message") || "",
          consent: fields.get("consent") === "on",
          website: fields.get("website"),
        }).then((ok) => {
          if (ok) form.reset();
        });
      }}
    >
      <h2>{kind === "contact" ? "Send a message" : "Stay in the loop"}</h2>
      {kind === "contact" && (
        <label className="commerce-field">
          Name
          <input name="name" maxLength={100} />
        </label>
      )}
      <label className="commerce-field">
        Email
        <input name="email" type="email" required maxLength={254} />
      </label>
      {kind === "contact" && (
        <label className="commerce-field">
          Message
          <textarea name="message" required rows={5} maxLength={5000} />
        </label>
      )}
      <input
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: "absolute", left: "-10000px", width: 1 }}
      />
      {kind === "newsletter" && (
        <label className="commerce-check">
          <input name="consent" type="checkbox" required /> I agree to receive
          updates from this store.
        </label>
      )}
      <button className="commerce-button" disabled={busy}>
        {kind === "contact" ? "Send message" : "Subscribe"}
      </button>
    </form>
  );
}
