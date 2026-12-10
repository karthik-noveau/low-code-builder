// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { installSelectMenus } from "../../src/design/selectMenu";

describe("select menus", () => {
  it("opens our menu instead of the native list and fires change", () => {
    installSelectMenus(document);
    document.body.innerHTML = `
      <label for="kind">Kind</label>
      <select id="kind">
        <option value="a">Apples</option>
        <optgroup label="More">
          <option value="b">Bananas</option>
          <option value="c" disabled>Cherries</option>
        </optgroup>
      </select>`;
    const select = document.querySelector("select")!;
    const change = vi.fn();
    select.addEventListener("change", change);

    const down = new MouseEvent("mousedown", {
      bubbles: true,
      cancelable: true,
    });
    select.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    const menu = document.querySelector<HTMLElement>(".select-menu")!;
    expect(menu.getAttribute("role")).toBe("listbox");
    expect(menu.getAttribute("aria-label")).toBe("Kind");
    expect(select.getAttribute("aria-expanded")).toBe("true");
    const options = menu.querySelectorAll<HTMLElement>("[role=option]");
    expect([...options].map((o) => o.textContent)).toEqual([
      "Apples",
      "Bananas",
      "Cherries",
    ]);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    expect(options[2].getAttribute("aria-disabled")).toBe("true");

    options[1].click();
    expect(select.value).toBe("b");
    expect(change).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".select-menu")).toBeNull();
    expect(select.hasAttribute("aria-expanded")).toBe(false);
  });

  it("opens inside an open dialog so a modal pop-up doesn't hide it", () => {
    installSelectMenus(document);
    document.body.innerHTML = `
      <dialog open><select aria-label="Time"><option>9:00</option></select></dialog>`;
    document
      .querySelector("select")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    expect(document.querySelector("dialog .select-menu")).not.toBeNull();
  });

  it("drops the menu when its select is removed while open", async () => {
    installSelectMenus(document);
    document.body.innerHTML = `<div id="panel"><select aria-label="A"><option>x</option></select></div>`;
    document
      .querySelector("select")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    expect(document.querySelector(".select-menu")).not.toBeNull();
    document.getElementById("panel")!.remove();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector(".select-menu")).toBeNull();
  });

  it("is driven by the keyboard and skips disabled options", () => {
    installSelectMenus(document);
    document.body.innerHTML = `
      <select aria-label="Size">
        <option value="s">Small</option>
        <option value="m" disabled>Medium</option>
        <option value="l">Large</option>
      </select>`;
    const select = document.querySelector("select")!;
    select.focus();
    const key = (k: string) =>
      select.dispatchEvent(
        new KeyboardEvent("keydown", { key: k, bubbles: true }),
      );
    key("Enter");
    expect(document.querySelector(".select-menu")).not.toBeNull();
    key("ArrowDown");
    key("Enter");
    expect(select.value).toBe("l");
    key(" ");
    key("Escape");
    expect(document.querySelector(".select-menu")).toBeNull();
    expect(select.value).toBe("l");
  });
});
