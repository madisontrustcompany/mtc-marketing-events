// Client-safe formatting helpers (no server-only imports).

export function formatMoney(cents: number, currency = "usd"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

export function formatEventDate(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: timezone || "America/New_York",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatEventTime(iso: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
      timeZone: timezone || "America/New_York",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function formatEventDateTime(iso: string, timezone: string): string {
  return `${formatEventDate(iso, timezone)} · ${formatEventTime(iso, timezone)}`;
}

export function isEventPast(iso: string): boolean {
  return new Date(iso).getTime() < Date.now();
}
