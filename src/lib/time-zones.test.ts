import { describe, expect, it } from "vitest";

import { canonicalTimeZone, listTimeZones, timeZoneCity, timeZoneOffset } from "./time-zones";

const JAN = new Date("2026-01-15T12:00:00Z");

describe("time zones", () => {
  it("maps legacy names to their current IANA names", () => {
    expect(canonicalTimeZone("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(canonicalTimeZone("Europe/Kiev")).toBe("Europe/Kyiv");
    expect(canonicalTimeZone("Etc/UTC")).toBe("UTC");
    expect(canonicalTimeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
  });

  it("formats cities and offsets", () => {
    expect(timeZoneCity("America/Port_of_Spain")).toBe("Port of Spain");
    expect(timeZoneCity("UTC")).toBe("UTC");
    expect(timeZoneOffset("Asia/Kolkata", JAN)).toBe("GMT+5:30");
    expect(timeZoneOffset("America/New_York", JAN)).toBe("GMT-5");
    expect(timeZoneOffset("Not/AZone", JAN)).toBe("GMT");
  });

  it("lists UTC first, then zones grouped by region with readable labels", () => {
    const zones = listTimeZones([], JAN);
    expect(zones[0]).toEqual({ value: "UTC", label: "UTC (GMT)", group: "" });
    expect(zones.find((zone) => zone.value === "Asia/Kolkata")).toEqual({
      value: "Asia/Kolkata",
      label: "Kolkata (GMT+5:30)",
      group: "Asia",
    });
    expect(zones.some((zone) => zone.value === "Asia/Calcutta")).toBe(false);

    const groups = zones.slice(1).map((zone) => zone.group);
    expect(groups.indexOf("Africa")).toBeLessThan(groups.indexOf("Europe"));
  });

  it("includes a saved zone even when it is a legacy alias", () => {
    const zones = listTimeZones(["Asia/Saigon"], JAN);
    expect(zones.filter((zone) => zone.value === "Asia/Ho_Chi_Minh")).toHaveLength(1);
  });
});
