// Three questions agents ask next to the forecast (11 Dec 2026): are there official warnings, what was the weather on
// past days, and how has a currency moved. All three read free public sources: the US National Weather Service (public
// domain), Open-Meteo's archive (CC BY 4.0) and the European Central Bank's rates through Frankfurter. No model, no
// paid upstream. An empty call answers for a documented default instead of refusing a buyer who already paid.
import { entry, getJson, num, opt, type Entry, type Input } from "../family";
import { HttpError } from "../lib/env";
import { API_UA } from "../lib/outbound-ua";
import { sourceJson, sourceShape } from "../lib/source-json";
import { CITIES, DEFAULT_CITY, cityCoordinates } from "./weather";

type Place = { place?: string; note?: string; lat: number; lon: number };

/** lat and lon when both are given, else a city name, else the documented default. */
async function placeOf(q: Input, fallbackCity: string): Promise<Place> {
  if (opt(q, "lat") !== undefined || opt(q, "lon") !== undefined) {
    return { lat: num(q, "lat", { min: -90, max: 90 }), lon: num(q, "lon", { min: -180, max: 180 }) };
  }
  const city = (opt(q, "city", 100) ?? opt(q, "place", 100) ?? opt(q, "location", 100))?.trim();
  if (!city) {
    const [place, lat, lon] = CITIES[fallbackCity];
    return { place, lat, lon, note: `No place was sent, so this is ${place}, the default. Send city, or lat and lon.` };
  }
  const found = await cityCoordinates(city);
  /* 11 Dec 2026: same fallback as /weather — a place nothing can locate answers the default city with a
     note instead of refusing a paid call with 404 "no place with coordinates found". A lookup source
     that is itself down still throws from cityCoordinates (502); only "not found" falls back. */
  if (!found) {
    const [place, lat, lon] = CITIES[fallbackCity];
    return { place, lat, lon, note: `No place called "${city}" was found, so this is ${place}, the default. Send lat and lon for the exact place.` };
  }
  return { place: found.name, lat: found.lat, lon: found.lon, ...("placeNote" in found && found.placeNote ? { note: found.placeNote } : {}) };
}

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
function day(q: Input, name: string, fallback: number): number {
  const raw = opt(q, name, 10)?.trim();
  if (!raw) return fallback;
  const t = Date.parse(`${raw}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || !Number.isFinite(t) || iso(t) !== raw) throw new HttpError(400, `${name} must be a date as YYYY-MM-DD`);
  return t;
}
/** A start and end date, at most `most` days; the default is the `span` days ending `end`. */
function range(q: Input, end: number, span: number, most: number): [string, string] {
  const to = day(q, "end", end);
  const from = day(q, "start", to - (span - 1) * DAY);
  if (from > to) throw new HttpError(400, "start must not be after end");
  if ((to - from) / DAY >= most) throw new HttpError(400, `at most ${most} days per call`);
  return [iso(from), iso(to)];
}

type Alert = { properties: Record<string, string | null> };

export async function weatherAlerts(q: Input) {
  const where = await placeOf(q, "new york");
  let res: Response;
  try {
    res = await fetch(`https://api.weather.gov/alerts/active?point=${where.lat.toFixed(4)},${where.lon.toFixed(4)}`, {
      signal: AbortSignal.timeout(8_000),
      headers: { "user-agent": API_UA, accept: "application/geo+json" },
    });
  } catch {
    throw new HttpError(502, "the weather alert source did not respond");
  }
  if (res.status === 400 || res.status === 404) throw new HttpError(422, "official alerts cover the United States and its territories only; this point is outside (nothing was charged)", "OUTSIDE_COVERAGE");
  if (!res.ok) throw new HttpError(502, `the weather alert source returned HTTP ${res.status}`);
  const body = (await sourceJson(res, "the weather alert source")) as { features: Alert[] };
  sourceShape(body, "the weather alert source", { features: "array" });
  const alerts = body.features.slice(0, 50).map(({ properties: p }) => ({
    event: p.event, severity: p.severity, urgency: p.urgency, certainty: p.certainty, headline: p.headline,
    area: p.areaDesc, onset: p.onset, expires: p.expires, description: p.description?.slice(0, 1500) ?? null,
    instruction: p.instruction?.slice(0, 800) ?? null, issuedBy: p.senderName,
  }));
  return { ...where, count: body.features.length, alerts, source: "US National Weather Service (api.weather.gov), public domain", checkedAt: new Date().toISOString() };
}

type Daily = Record<string, (number | string | null)[]>;

export async function weatherHistory(q: Input) {
  const where = await placeOf(q, DEFAULT_CITY);
  // The archive runs about five days behind; the default week ends a week ago.
  const [start, end] = range(q, Date.now() - 7 * DAY, 7, 31);
  if (start < "1940-01-01" || end > iso(Date.now())) throw new HttpError(400, "dates must be between 1940-01-01 and today");
  const r = await getJson<{ timezone: string; daily: Daily }>(
    `https://archive-api.open-meteo.com/v1/archive?latitude=${where.lat}&longitude=${where.lon}&start_date=${start}&end_date=${end}` +
    "&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,snowfall_sum,wind_speed_10m_max&timezone=auto",
  );
  const d = sourceShape(r, "Open-Meteo", { "daily.time": "array", "daily.temperature_2m_max": "array" }).daily;
  const days = d.time.map((date, i) => ({
    date: String(date), maxC: d.temperature_2m_max[i], minC: d.temperature_2m_min?.[i] ?? null, meanC: d.temperature_2m_mean?.[i] ?? null,
    precipitationMm: d.precipitation_sum?.[i] ?? null, snowfallCm: d.snowfall_sum?.[i] ?? null, maxWindKmh: d.wind_speed_10m_max?.[i] ?? null,
  })).filter((row) => row.maxC !== null);
  if (!days.length) throw new HttpError(422, "the archive has no data for these dates yet (it runs about five days behind); nothing was charged", "NO_DATA");
  return { ...where, timezone: r.timezone, start, end, days, source: "Open-Meteo historical weather (ERA5 reanalysis), CC BY 4.0", checkedAt: new Date().toISOString() };
}

export async function fxHistory(q: Input) {
  const code = (name: string, fallback: string) => {
    const value = (opt(q, name, 3) ?? fallback).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(value)) throw new HttpError(400, `${name} must be a three-letter currency code such as USD`);
    return value;
  };
  const from = code("from", "USD");
  const to = code("to", from === "EUR" ? "USD" : "EUR");
  if (from === to) throw new HttpError(400, "from and to must be different currencies");
  const [start, end] = range(q, Date.now(), 30, 90);
  if (start < "1999-01-04" || end > iso(Date.now())) throw new HttpError(400, "dates must be between 1999-01-04 and today");
  const r = await getJson<{ rates: Record<string, Record<string, number>> }>(
    `https://api.frankfurter.dev/v1/${start}..${end}?base=${from}&symbols=${to}`,
    { notFound: "no rates for this currency and period; the European Central Bank publishes about 30 major currencies" },
  );
  sourceShape(r, "the exchange rate data source", { rates: "object" });
  const rates = Object.entries(r.rates).filter(([date, row]) => date >= start && typeof row[to] === "number").map(([date, row]) => ({ date, rate: row[to] })).sort((a, b) => a.date.localeCompare(b.date));
  if (!rates.length) throw new HttpError(422, "no working day with a published rate in this period; nothing was charged", "NO_DATA");
  const values = rates.map((x) => x.rate);
  const first = values[0], last = values[values.length - 1];
  return {
    from, to, start, end, rates,
    summary: { first, last, low: Math.min(...values), high: Math.max(...values), changePercent: Math.round(((last - first) / first) * 10_000) / 100 },
    source: "European Central Bank reference rates (one per working day)", checkedAt: new Date().toISOString(),
  };
}

const PLACE = {
  city: { type: "string" as const, description: "City name; or send lat and lon", example: "Boston" },
  lat: { type: "number" as const, description: "Latitude (-90 to 90)", example: 42.36 },
  lon: { type: "number" as const, description: "Longitude (-180 to 180)", example: -71.06 },
};

export const WEATHER_MORE: Entry[] = [
  entry("/weather/alerts", "Weather alerts: official US warnings",
    "Active watches, warnings and advisories from the US National Weather Service for a city or point: event, severity, urgency, headline, area, onset, expiry and safety instructions. United States and territories only; a point outside is not charged. No place sent answers for New York. Use before travel, events, deliveries or outdoor work.",
    ["weather-alerts", "severe-weather", "warnings", "weather", "safety"], PLACE,
    { place: "Boston", lat: 42.3601, lon: -71.0589, count: 1, alerts: [{ event: "Winter Storm Warning", severity: "Severe", urgency: "Expected", certainty: "Likely", headline: "Winter Storm Warning issued by NWS Boston", area: "Suffolk, MA", onset: "2026-01-12T06:00:00-05:00", expires: "2026-01-13T01:00:00-05:00", description: "Heavy snow expected.", instruction: "Travel only if necessary.", issuedBy: "NWS Boston/Norton MA" }], source: "US National Weather Service (api.weather.gov), public domain", checkedAt: "2026-01-12T02:00:00.000Z" },
    (_e, q) => weatherAlerts(q), "$0.002"),

  entry("/weather/history", "Historical weather: past days",
    "Daily weather for past dates at a city or point: high, low and mean temperature, precipitation, snowfall and strongest wind, from 1940 to about five days ago (Open-Meteo ERA5 reanalysis, CC BY 4.0), up to 31 days a call. Defaults to the week ending seven days ago in London. Use for claims, reports, energy and sales analysis.",
    ["historical-weather", "weather-history", "climate", "weather", "analytics"], {
      ...PLACE,
      start: { type: "string", description: "First day, YYYY-MM-DD", example: "2026-11-01" },
      end: { type: "string", description: "Last day, YYYY-MM-DD", example: "2026-11-07" },
    },
    { place: "Stockholm", lat: 59.3293, lon: 18.0686, timezone: "Europe/Stockholm", start: "2026-12-08", end: "2026-12-08", days: [{ date: "2026-12-08", maxC: 2, minC: -0.4, meanC: 0.9, precipitationMm: 0, snowfallCm: 0, maxWindKmh: 14.2 }], source: "Open-Meteo historical weather (ERA5 reanalysis), CC BY 4.0", checkedAt: "2026-12-11T09:00:00.000Z" },
    (_e, q) => weatherHistory(q), "$0.002"),

  entry("/fx/history", "Exchange rate history: past rates",
    "Daily exchange rates between two currencies over a period, with first, last, low, high and percentage change (European Central Bank reference rates, about 30 currencies, since 1999), up to 90 days a call. Defaults to USD to EUR for the last 30 days. Use for charts, invoices, accounting and trend checks.",
    ["fx-history", "exchange-rate-history", "currency", "forex", "analytics"], {
      from: { type: "string", description: "Base currency code (default USD)", example: "USD" },
      to: { type: "string", description: "Quote currency code (default EUR)", example: "SEK" },
      start: { type: "string", description: "First day, YYYY-MM-DD", example: "2026-11-01" },
      end: { type: "string", description: "Last day, YYYY-MM-DD", example: "2026-11-30" },
    },
    { from: "USD", to: "EUR", start: "2026-12-01", end: "2026-12-02", rates: [{ date: "2026-12-01", rate: 0.91684 }, { date: "2026-12-02", rate: 0.92115 }], summary: { first: 0.91684, last: 0.92115, low: 0.91684, high: 0.92115, changePercent: 0.47 }, source: "European Central Bank reference rates (one per working day)", checkedAt: "2026-12-11T09:00:00.000Z" },
    (_e, q) => fxHistory(q), "$0.002"),
];
