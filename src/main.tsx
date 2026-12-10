import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { startTheme } from "./design/theme";
import { installSelectMenus } from "./design/selectMenu";

// Before the first render, so the page never flashes the other theme.
startTheme();
// Dropdowns open our own menu, never the operating system's list.
installSelectMenus();
import App from "./App.tsx";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
