import { describe, expect, it } from "vitest";
import { detectProjectFeatures } from "./projectFeatures";

describe("detectProjectFeatures", () => {
  it("detects the main bakery website features", () => {
    const features = detectProjectFeatures(
      "A bakery website with five pages, a contact form and a gallery.",
      "Website",
    );
    const names = features.map((feature) => feature.name);
    expect(names).toContain("Five-page website structure");
    expect(names).toContain("Contact form");
    expect(names).toContain("Image gallery");
  });

  it("detects features newly mentioned in a student app reply", () => {
    const features = detectProjectFeatures(
      "Please add attendance tracking, notifications and a dashboard.",
      "App",
      false,
    );
    expect(features.map((feature) => feature.name)).toEqual(
      expect.arrayContaining(["Attendance tracking", "Notifications", "Dashboard"]),
    );
  });

  it("does not invent a feature for a reply with no recognised feature", () => {
    expect(detectProjectFeatures("Thank you, that is fine.", "Website", false)).toHaveLength(0);
  });
});
