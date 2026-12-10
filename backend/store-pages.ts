import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Artifact } from "./compiler";
import { ACCOUNT_PATH, SHOP_PATH } from "../src/commerce/published-store";
import type { Project } from "../src/studio/model";
import { config } from "./config";

const attr = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fonts = {
  modern: "system-ui, sans-serif",
  editorial: "Georgia, serif",
  classic: "Georgia, serif",
};

function ink(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

export async function publishedShopFiles(
  project: Project,
  siteId: string,
  releaseBase: string,
  replacements: Map<string, string>,
): Promise<Artifact[]> {
  const directory = process.env.LAMBDA_TASK_ROOT || ".build";
  const files = await Promise.all(
    ["js", "css"].map(async (extension) => ({
      name: `_store/shop.${extension}`,
      type:
        extension === "js"
          ? "text/javascript; charset=utf-8"
          : "text/css; charset=utf-8",
      body: await readFile(path.join(directory, `shopper.${extension}`)),
    })),
  );
  const images = Object.fromEntries(
    [...replacements].filter(([source]) => source.startsWith("/images/")),
  );
  const accent = /^#[0-9a-f]{6}$/i.test(project.theme.accent)
    ? project.theme.accent
    : "#111114";
  const theme = `--merchant-accent:${accent};--merchant-on-accent:${ink(accent)};--merchant-radius:${project.theme.radius}px;--merchant-heading:${fonts[project.theme.font]}`;
  for (const [name, screen, title] of [
    [SHOP_PATH, "shop", "Shop"],
    [ACCOUNT_PATH, "account", "Your account"],
  ]) {
    files.push({
      name,
      type: "text/html; charset=utf-8",
      body: Buffer.from(
        `<!doctype html><html lang="${attr(project.seo?.language || "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${attr(title)} · ${attr(project.name)}</title><link rel="stylesheet" href="${attr(releaseBase)}/_store/shop.css"><script defer src="${attr(releaseBase)}/_store/shop.js"></script></head><body><div id="shopper" style="${attr(theme)}" data-site="${attr(siteId)}" data-api="${attr(config.apiOrigin)}" data-assets="${attr(config.editorOrigin)}" data-images="${attr(JSON.stringify(images))}" data-screen="${screen}"><p>Opening ${attr(project.name)}…</p></div><noscript>Enable JavaScript to shop online.</noscript></body></html>`,
      ),
    });
  }
  return files;
}
