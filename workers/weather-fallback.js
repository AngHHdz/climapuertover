const ALLOWED_ORIGINS = new Set(["https://climapuertoveracruz.pages.dev"]);
const MAX_DAILY = 400;
const MAX_HOURLY = 20;
const CACHE_MS = 20 * 60 * 1000;
const STALE_MS = 6 * 60 * 60 * 1000;

function cors(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) ? origin : "https://climapuertoveracruz.pages.dev";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}
function json(data, status, origin, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cors(origin), ...extra }
  });
}
function weatherCode(code) {
  const map = {1000:0,1100:1,1101:2,1102:3,1001:3,2000:45,2100:45,4000:51,4200:61,4001:61,4201:65,5000:71,5001:71,5100:71,5101:75,6000:56,6001:66,6200:66,6201:67,7000:77,7101:86,7102:85,8000:95};
  return map[Number(code)] ?? 3;
}
function localDate(iso) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
function toOpenMeteo(payload) {
  const timelines = payload.timelines || {};
  const hours = timelines.hourly || [];
  const days = timelines.daily || [];
  if (!hours.length || !days.length) throw new Error("Tomorrow.io no devolvió pronóstico horario y diario.");
  const val = (item, key) => item?.values?.[key] ?? null;
  const kmh = v => v == null ? null : Number(v) * 3.6;
  const hourly = {
    time: [], temperature_2m: [], apparent_temperature: [], relative_humidity_2m: [],
    precipitation_probability: [], visibility: [], wind_direction_10m: [],
    wind_speed_10m: [], wind_gusts_10m: [], is_day: [], precipitation: [], weather_code: [], cloud_cover: []
  };
  for (const item of hours) {
    const v = item.values || {};
    hourly.time.push(item.time);
    hourly.temperature_2m.push(v.temperature ?? null);
    hourly.apparent_temperature.push(v.temperatureApparent ?? null);
    hourly.relative_humidity_2m.push(v.humidity ?? null);
    hourly.precipitation_probability.push(v.precipitationProbability ?? null);
    hourly.visibility.push(v.visibility == null ? null : Number(v.visibility) * 1000);
    hourly.wind_direction_10m.push(v.windDirection ?? null);
    hourly.wind_speed_10m.push(kmh(v.windSpeed));
    hourly.wind_gusts_10m.push(kmh(v.windGust));
    hourly.is_day.push(1);
    hourly.precipitation.push(v.rainIntensity ?? v.precipitationIntensity ?? 0);
    hourly.weather_code.push(weatherCode(v.weatherCode));
    hourly.cloud_cover.push(v.cloudCover ?? null);
  }
  const first = hours[0];
  const cv = first.values || {};
  const current = {
    temperature_2m: cv.temperature ?? null,
    apparent_temperature: cv.temperatureApparent ?? null,
    is_day: 1,
    time: first.time,
    wind_speed_10m: kmh(cv.windSpeed),
    wind_direction_10m: cv.windDirection ?? null,
    wind_gusts_10m: kmh(cv.windGust),
    relative_humidity_2m: cv.humidity ?? null,
    pressure_msl: cv.pressureSeaLevel ?? cv.pressureSurfaceLevel ?? null,
    precipitation: cv.rainIntensity ?? cv.precipitationIntensity ?? 0,
    rain: cv.rainIntensity ?? 0,
    showers: cv.precipitationIntensity ?? 0,
    weather_code: weatherCode(cv.weatherCode),
    cloud_cover: cv.cloudCover ?? null
  };
  const grouped = new Map();
  for (const h of hours) {
    const date = localDate(h.time), v = h.values || {};
    const g = grouped.get(date) || { temps: [], winds: [], gusts: [], probs: [] };
    if (Number.isFinite(Number(v.temperature))) g.temps.push(Number(v.temperature));
    if (Number.isFinite(Number(v.windSpeed))) g.winds.push(kmh(v.windSpeed));
    if (Number.isFinite(Number(v.windGust))) g.gusts.push(kmh(v.windGust));
    if (Number.isFinite(Number(v.precipitationProbability))) g.probs.push(Number(v.precipitationProbability));
    grouped.set(date, g);
  }
  const daily = { time: [], temperature_2m_max: [], temperature_2m_min: [], wind_speed_10m_max: [], wind_gusts_10m_max: [], precipitation_sum: [], precipitation_probability_max: [], weather_code: [] };
  for (const day of days) {
    const date = localDate(day.time), v = day.values || {}, g = grouped.get(date) || {temps:[],winds:[],gusts:[],probs:[]};
    daily.time.push(date);
    daily.temperature_2m_max.push(v.temperatureMax ?? (g.temps.length ? Math.max(...g.temps) : null));
    daily.temperature_2m_min.push(v.temperatureMin ?? (g.temps.length ? Math.min(...g.temps) : null));
    daily.wind_speed_10m_max.push(kmh(v.windSpeedMax ?? (g.winds.length ? Math.max(...g.winds) / 3.6 : null)));
    daily.wind_gusts_10m_max.push(kmh(v.windGustMax ?? (g.gusts.length ? Math.max(...g.gusts) / 3.6 : null)));
    daily.precipitation_sum.push(v.precipitationAccumulationSum ?? v.rainAccumulationSum ?? null);
    daily.precipitation_probability_max.push(v.precipitationProbabilityMax ?? (g.probs.length ? Math.max(...g.probs) : null));
    daily.weather_code.push(weatherCode(v.weatherCodeMax ?? v.weatherCode ?? (hours.find(h => localDate(h.time) === date)?.values?.weatherCode)));
  }
  return { current, hourly, daily, timezone: "America/Mexico_City", generationtime_ms: 0, source: "Tomorrow.io" };
}

export class UsageCounter {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
  async fetch() {
    const now = Date.now();
    const date = new Date(now).toISOString().slice(0, 10);
    const hour = new Date(now).toISOString().slice(0, 13);
    let state = await this.ctx.storage.get("state") || {};
    if (state.date !== date) { state.date = date; state.daily = 0; }
    if (state.hour !== hour) { state.hour = hour; state.hourly = 0; }
    const cached = state.cached || null;
    const age = cached ? now - cached.savedAt : Infinity;
    if (cached && age < CACHE_MS) return json({ ...cached.data, _meta: { source: "Tomorrow.io", stale: false, savedAt: cached.savedAt, cache: "hit" } }, 200, "https://climapuertoveracruz.pages.dev");
    if (cached && age < STALE_MS && state.lastAttemptAt && now - state.lastAttemptAt < CACHE_MS) {
      return json({ ...cached.data, _meta: { source: "Tomorrow.io", stale: true, savedAt: cached.savedAt, cache: "cooldown" } }, 200, "https://climapuertoveracruz.pages.dev");
    }
    if (state.daily >= MAX_DAILY || state.hourly >= MAX_HOURLY) {
      if (cached && age < STALE_MS) return json({ ...cached.data, _meta: { source: "Tomorrow.io", stale: true, savedAt: cached.savedAt, quotaLimited: true } }, 200, "https://climapuertoveracruz.pages.dev");
      return json({ error: true, reason: "Límite de seguridad local alcanzado; espera al siguiente periodo." }, 429, "https://climapuertoveracruz.pages.dev", { "Retry-After": "3600" });
    }
    if (!this.env.TOMORROW_API_KEY) return json({ error: true, reason: "Falta configurar TOMORROW_API_KEY en Cloudflare." }, 503, "https://climapuertoveracruz.pages.dev");
    state.daily++;
    state.hourly++;
    state.lastAttemptAt = now;
    await this.ctx.storage.put("state", state);
    const url = new URL("https://api.tomorrow.io/v4/weather/forecast");
    url.searchParams.set("location", "19.208333,-96.133333");
    url.searchParams.set("timesteps", "1h,1d");
    url.searchParams.set("units", "metric");
    url.searchParams.set("apikey", this.env.TOMORROW_API_KEY);
    try {
      const upstream = await fetch(url.toString(), { headers: { "accept": "application/json" }, signal: AbortSignal.timeout(12000) });
      const body = await upstream.json();
      if (!upstream.ok || body?.error) throw new Error(body?.message || body?.detail || ("Tomorrow.io HTTP " + upstream.status));
      const data = toOpenMeteo(body);
      state.cached = { savedAt: Date.now(), data };
      state.lastSuccessAt = state.cached.savedAt;
      await this.ctx.storage.put("state", state);
      return json({ ...data, _meta: { source: "Tomorrow.io", stale: false, savedAt: state.cached.savedAt, dailyUsed: state.daily, hourlyUsed: state.hourly } }, 200, "https://climapuertoveracruz.pages.dev");
    } catch (error) {
      await this.ctx.storage.put("state", state);
      if (cached && age < STALE_MS) return json({ ...cached.data, _meta: { source: "Tomorrow.io", stale: true, savedAt: cached.savedAt, error: String(error) } }, 200, "https://climapuertoveracruz.pages.dev");
      return json({ error: true, reason: String(error) }, 502, "https://climapuertoveracruz.pages.dev");
    }
  }
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (!ALLOWED_ORIGINS.has(origin) && origin !== "") return json({ error: true, reason: "Origin no autorizado." }, 403, origin);
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "climapuerto-weather-fallback", configured: Boolean(env.TOMORROW_API_KEY), limits: { daily: MAX_DAILY, hourly: MAX_HOURLY, refreshMinutes: 20 } }, 200, origin);
    if (url.pathname !== "/api/weather" || request.method !== "GET") return json({ error: true, reason: "Not found" }, 404, origin);
    const id = env.USAGE.idFromName("veracruz-main");
    return env.USAGE.get(id).fetch("https://usage-counter.internal/fetch");
  }
};
