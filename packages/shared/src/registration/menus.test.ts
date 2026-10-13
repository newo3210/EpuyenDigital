import { describe, expect, it } from "vitest";
import {
  LOCATION_HELP_MENU_LINES,
  parseHealthCardSkip,
  parseLocationHelpChoice,
  parseLocationSkip,
  parsePhotoFinish,
  parseRabiesStatus,
  parseReturningMenu,
  parseSex,
  parseSize,
  parseSpecies,
  parseSterilized,
  RABIES_MENU_LINES,
  RETURNING_MENU_LINES,
  SEX_MENU_LINES,
  SIZE_MENU_LINES,
  SPECIES_MENU_LINES,
  STERILIZED_MENU_LINES,
} from "./menus";

describe("menu parsers", () => {
  it("parses species by number and label", () => {
    expect(parseSpecies("1")).toBe("dog");
    expect(parseSpecies("Gato")).toBe("cat");
    expect(parseSpecies("Otro")).toBe("other");
    expect(parseSpecies("Caballo")).toBeNull();
  });

  it("does not offer horse in species menu", () => {
    expect(SPECIES_MENU_LINES.join(" ")).not.toMatch(/caballo/i);
  });

  it("renders every menu as numbered text lines `N. Label`", () => {
    expect(SPECIES_MENU_LINES).toEqual(["1. Perro", "2. Gato", "3. Otro"]);
    const allLines = [
      ...SPECIES_MENU_LINES,
      ...SEX_MENU_LINES,
      ...SIZE_MENU_LINES,
      ...STERILIZED_MENU_LINES,
      ...RABIES_MENU_LINES,
      ...LOCATION_HELP_MENU_LINES,
      ...RETURNING_MENU_LINES,
    ];
    for (const line of allLines) {
      expect(line).toMatch(/^\d\. \S/);
    }
  });

  it("accepts a number with a trailing dot or an echoed menu line", () => {
    expect(parseSpecies("2.")).toBe("cat");
    expect(parseSpecies("1. Perro")).toBe("dog");
    expect(parseSize("1. Pequeño")).toBe("small");
    expect(parseSterilized("3. No sé")).toBe("unknown");
    expect(parseLocationHelpChoice("2. No, ya sé cómo hacerlo")).toBe("skip_help");
  });

  it("parses the returning menu by number and label", () => {
    expect(parseReturningMenu("1")).toBe("register_animal");
    expect(parseReturningMenu("Confirmar mis datos")).toBe("confirm_citizen");
  });

  it("parses sex size sterilized rabies including unknown", () => {
    expect(parseSex("Macho")).toBe("male");
    expect(parseSize("2")).toBe("medium");
    expect(parseSterilized("No sé")).toBe("unknown");
    expect(parseRabiesStatus("Al día")).toBe("up_to_date");
    expect(parseRabiesStatus("3")).toBe("unknown");
    expect(parseRabiesStatus("No sé")).toBe("unknown");
    expect(RABIES_MENU_LINES.join(" ")).toMatch(/No sé/);
  });

  it("parses location help, skip, health No, and photo finish", () => {
    expect(parseLocationHelpChoice("1")).toBe("help");
    expect(parseLocationHelpChoice("2")).toBe("skip_help");
    expect(parseLocationSkip("No puedo ahora")).toBe(true);
    expect(parseHealthCardSkip("No")).toBe(true);
    expect(parsePhotoFinish("listo")).toBe("finish");
    expect(parsePhotoFinish("OK")).toBe("finish");
  });
});
