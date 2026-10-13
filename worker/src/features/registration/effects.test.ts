import { describe, expect, it } from "vitest";
import { renderEffect } from "./effects.js";

// renderEffect - menus travel as numbered text, never as interactive buttons.
describe("renderEffect", () => {
  it("renders the species menu as numbered text without buttons", () => {
    const rendered = renderEffect({ messageKey: "animal.ask_species", menu: "species" });

    expect(rendered.text).toContain("1. Perro\n2. Gato\n3. Otro");
    expect(rendered).not.toHaveProperty("buttons");
  });

  it("keeps the location help image flag", () => {
    const rendered = renderEffect({
      messageKey: "citizen.location_help",
      sendMedia: "location_help",
    });

    expect(rendered.sendMedia).toBe("location_help");
    expect(rendered).not.toHaveProperty("buttons");
  });
});
