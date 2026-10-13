import { describe, expect, it } from "vitest";
import { maskPhone, normalizePhone, redactPhone } from "./phone";

describe("normalizePhone", () => {
  it("normalizes +54 9 2944… to 5492944…", () => {
    expect(normalizePhone("+54 9 2944 216586")).toBe("5492944216586");
  });

  it("keeps already canonical 549…", () => {
    expect(normalizePhone("5492944216586")).toBe("5492944216586");
  });

  it("inserts mobile 9 when missing after 54", () => {
    expect(normalizePhone("542944216586")).toBe("5492944216586");
  });

  it("strips spaces and dashes", () => {
    expect(normalizePhone("54-9-2944-216586")).toBe("5492944216586");
  });
});

// maskPhone - panel display: country, mobile 9 and 3-digit area code visible, last two digits visible
describe("maskPhone", () => {
  it("masks a canonical Argentine mobile as +54 9 294 ***-**86", () => {
    expect(maskPhone("5492944216586")).toBe("+54 9 294 ***-**86");
  });

  it("masks a non-Argentine number keeping only the last two digits", () => {
    expect(maskPhone("34611223344")).toBe("+*** ***-**44");
  });

  it("never reveals more than two digits of a short number", () => {
    expect(maskPhone("12")).toBe("***");
    expect(maskPhone("")).toBe("***");
  });
});

describe("redactPhone", () => {
  it("masks middle digits", () => {
    expect(redactPhone("5492944216586")).toBe("549***586");
  });
});
