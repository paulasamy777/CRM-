import { describe, expect, it } from "vitest";
import { fillTemplate, templateProblem } from "./template";

const fields = [
  { key: "traveller_name", label: "Traveller", sample: "Omar" },
  { key: "amount_due", label: "Amount", sample: "EGP 7,250" },
];

describe("templates", () => {
  it("fills every use of a field", () => expect(fillTemplate("{traveller_name}: {amount_due} for {traveller_name}", fields)).toBe("Omar: EGP 7,250 for Omar"));
  it("keeps an unknown field visible in the preview", () => expect(fillTemplate("Hi {nobody}", fields)).toBe("Hi {nobody}"));
  it("does not treat a sample as a pattern", () => expect(fillTemplate("{a}", [{ key: "a", label: "", sample: "$& $1" }])).toBe("$& $1"));
  it("accepts text with known fields, or none", () => {
    expect(templateProblem("Hi {traveller_name}", fields)).toBeNull();
    expect(templateProblem("See you there", fields)).toBeNull();
  });
  it("names unknown fields once", () => {
    expect(templateProblem("{travler} {travler}", fields)).toBe("{travler} is not a field of this message");
    expect(templateProblem("{a} {}", fields)).toBe("{a}, {} are not fields of this message");
  });
  it("finds a bracket that was never closed", () => expect(templateProblem("Hi {traveller_name", fields)).toBe("A { or } is missing its other half"));
});
