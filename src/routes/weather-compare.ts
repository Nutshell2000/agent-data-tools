// Weather compare (27 Nov 2026): several cities side by side in one call, for the "which of these places has the better
// weather" job (a Mercator recipe asked for three city forecasts; /weather/forecast was the most-bought weather tool that
// week). Each city is read through the same MET Norway path as /weather, so the answer is as fresh as that one.
import { entry, num, opt, type Entry } from "../family";
import { HttpError } from "../lib/env";
import { weather } from "./weather";

type Forecast = Awaited<ReturnType<typeof weather>>;
const WET = /rain|sleet|snow|shower|thunder|drizzle/;

/** A city's window in numbers: temperature range, rain, wind, and how many hours the symbol names rain, snow or thunder. */
export function summarize(place: string, f: Pick<Forecast, "current" | "forecast" | "latitude" | "longitude">) {
  const steps = [f.current, ...f.forecast];
  const temps = steps.map((s) => s.temperatureC).filter((t): t is number => typeof t === "number");
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    place, latitude: f.latitude, longitude: f.longitude,
    nowC: f.current.temperatureC, nowConditions: f.current.conditions,
    minC: temps.length ? Math.min(...temps) : null, maxC: temps.length ? Math.max(...temps) : null,
    precipitationMm: round(f.forecast.reduce((a, s) => a + (s.precipitationMm ?? 0), 0)),
    maxWindMs: round(Math.max(0, ...steps.map((s) => s.windSpeedMs ?? 0))),
    wetHours: f.forecast.filter((s) => WET.test(s.conditions ?? "")).length,
  };
}

/** Which city is warmest, coldest, driest and windiest (ties go to the first named); one entry per measure. */
export function rankings(rows: ReturnType<typeof summarize>[]) {
  const best = (key: (r: (typeof rows)[number]) => number | null, dir: 1 | -1) => {
    const ok = rows.filter((r) => key(r) !== null);
    return ok.length ? ok.reduce((a, b) => (dir * ((key(b) as number) - (key(a) as number)) > 0 ? b : a)).place : null;
  };
  return { warmest: best((r) => r.maxC, 1), coldest: best((r) => r.minC, -1), driest: best((r) => r.precipitationMm, -1), windiest: best((r) => r.maxWindMs, 1) };
}

export const WEATHER_COMPARE: Entry[] = [
  entry("/weather/compare", "Weather compare: up to five cities side by side, with the warmest, driest and windiest",
    "Compare the weather in up to five cities in one call: for each its temperature now and its range over the next hours, rain in millimetres, strongest wind and the number of wet hours, plus which city is warmest, coldest, driest and windiest. City names or latitude,longitude pairs, separated by semicolons. Hourly data from MET Norway (CC BY 4.0). A city that cannot be found is reported in `failed` and the others still answer.",
    ["weather", "compare", "forecast", "travel", "cities", "planning"], {
      cities: { type: "string", description: "Two to five places separated by semicolons: names (Paris; Rome; Lisbon) or latitude,longitude pairs (48.85,2.35)", required: true, example: "Paris; Rome; Lisbon" },
      hours: { type: "integer", description: "Hours ahead to compare (1-48, default 24)", example: 24 },
    },
    {
      hours: 24,
      cities: [
        { place: "Paris", latitude: 48.86, longitude: 2.35, nowC: 8.1, nowConditions: "cloudy", minC: 6.2, maxC: 9.4, precipitationMm: 0.4, maxWindMs: 4.2, wetHours: 2 },
        { place: "Rome", latitude: 41.9, longitude: 12.5, nowC: 14.3, nowConditions: "partlycloudy_day", minC: 11.8, maxC: 15.0, precipitationMm: 0, maxWindMs: 3.1, wetHours: 0 },
      ],
      failed: [], ranking: { warmest: "Rome", coldest: "Paris", driest: "Rome", windiest: "Paris" },
      source: "MET Norway (api.met.no), licensed CC BY 4.0", checkedAt: "2026-11-27T12:00:00.000Z",
    },
    async (_env, q) => {
      const places = (opt(q, "cities", 400) ?? "").split(";").map((p) => p.trim()).filter(Boolean);
      if (places.length < 2 || places.length > 5) throw new HttpError(400, "cities is two to five places separated by semicolons, for example Paris; Rome; Lisbon");
      const hours = num(q, "hours", { min: 1, max: 48, fallback: 24, integer: true });
      const got = await Promise.allSettled(places.map(async (p) => {
        const pair = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(p);
        const f = pair ? await weather(pair[1], pair[2], String(hours)) : await weather(undefined, undefined, String(hours), p);
        return summarize(("place" in f && typeof f.place === "string" ? f.place : p), f);
      }));
      const cities = got.flatMap((g) => (g.status === "fulfilled" ? [g.value] : []));
      const failed = got.flatMap((g, i) => (g.status === "rejected" ? [{ city: places[i], reason: String((g.reason as Error)?.message ?? g.reason).slice(0, 120) }] : []));
      if (!cities.length) throw new HttpError(404, "none of those places could be forecast; check the names or send latitude,longitude pairs");
      return { hours, cities, failed, ranking: rankings(cities), source: "MET Norway (api.met.no), licensed CC BY 4.0", checkedAt: new Date().toISOString() };
    }, "$0.01"),
];
