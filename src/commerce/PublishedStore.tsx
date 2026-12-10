import { createRoot } from "react-dom/client";
import "../theme.css";
import "../design/system.css";
import { Storefront } from "./Storefront";
import { CustomerAccount } from "./CustomerAccount";
import { configurePublishedStore } from "./published-store";
import "./published-store.css";

const root = document.getElementById("shopper")!;
const { site, api, assets, screen, images } = root.dataset;
if (site && api && assets) {
  configurePublishedStore({
    siteId: site,
    api,
    assetOrigin: assets,
    images: JSON.parse(images || "{}"),
  });
  createRoot(root).render(
    screen === "account" ? (
      <CustomerAccount siteId={site} />
    ) : (
      <Storefront siteId={site} />
    ),
  );
}
