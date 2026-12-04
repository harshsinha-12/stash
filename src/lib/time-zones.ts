/**
 * IANA time zones for onboarding and settings. Browsers and Node report some
 * zones by their old names (Asia/Calcutta); we store and show the current
 * ones. Postgres accepts both, and the database validates every value.
 */

const RENAMED: Record<string, string> = {
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Catamarca": "America/Argentina/Catamarca",
  "America/Cordoba": "America/Argentina/Cordoba",
  "America/Godthab": "America/Nuuk",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Jujuy": "America/Argentina/Jujuy",
  "America/Louisville": "America/Kentucky/Louisville",
  "America/Mendoza": "America/Argentina/Mendoza",
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Europe/Kiev": "Europe/Kyiv",
  "Pacific/Enderbury": "Pacific/Kanton",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
  "Etc/UTC": "UTC",
  "Etc/GMT": "UTC",
};

export const DEFAULT_TIME_ZONE = "UTC";

export function canonicalTimeZone(zone: string): string {
  return RENAMED[zone] ?? zone;
}

/** The browser's zone, in its current name, or UTC when unknown. */
export function detectTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone ? canonicalTimeZone(zone) : DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** "Kolkata", "Port of Spain", "Buenos Aires". */
export function timeZoneCity(zone: string): string {
  if (zone === "UTC") return "UTC";
  return (zone.split("/").pop() ?? zone).replace(/_/g, " ");
}

/** "GMT+5:30", "GMT-4", or "GMT" for UTC. */
export function timeZoneOffset(zone: string, at: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? "GMT";
  } catch {
    return "GMT";
  }
}

export type TimeZoneOption = { value: string; label: string; group: string };

const GROUP_ORDER = [
  "Africa",
  "America",
  "Antarctica",
  "Arctic",
  "Asia",
  "Atlantic",
  "Australia",
  "Europe",
  "Indian",
  "Pacific",
];

function supportedZones(): string[] {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [];
  }
}

/**
 * Every zone, grouped by region and sorted by city, with UTC first. Labels
 * read "Kolkata (GMT+5:30)" so typing a city name jumps to it in a native
 * select. `include` guarantees a value (e.g. one already saved) is present.
 */
export function listTimeZones(include: string[] = [], at: Date = new Date()): TimeZoneOption[] {
  const zones = new Set<string>();
  for (const zone of [...supportedZones(), ...include]) {
    const canonical = canonicalTimeZone(zone);
    if (canonical === "UTC" || GROUP_ORDER.includes(canonical.split("/")[0] ?? "")) {
      zones.add(canonical);
    }
  }
  zones.delete("UTC");

  const options = [...zones].map((zone) => {
    const group = zone.split("/")[0] ?? "Other";
    const region = zone.split("/").length > 2 ? ` · ${zone.split("/")[1]?.replace(/_/g, " ")}` : "";
    return {
      value: zone,
      label: `${timeZoneCity(zone)}${region} (${timeZoneOffset(zone, at)})`,
      group,
    };
  });

  options.sort(
    (a, b) =>
      GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) ||
      a.label.localeCompare(b.label, "en"),
  );

  return [{ value: "UTC", label: "UTC (GMT)", group: "" }, ...options];
}
