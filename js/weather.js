// Chicago as it is right now: the real weather (Open-Meteo, free, no key) and where the sun and moon stand.
// The only thing sent to the weather service is the position of downtown Chicago, never where the player is.
export const CHICAGO = { lat: 41.882, lon: -87.6278, zone: 'America/Chicago' };
const R = Math.PI / 180, sin = (d) => Math.sin(d * R), cos = (d) => Math.cos(d * R), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ---- sky positions (low-precision formulas of the Astronomical Almanac; good to a fraction of a degree)
// az: compass bearing, el: height above the horizon, both in degrees
export function sunAndMoon(date = new Date(), place = CHICAGO) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545, T = d / 36525, lst = (18.697374558 + 24.06570982441908 * d) * 15 + place.lon;
  const see = (ra, dec) => { const h = lst - ra, el = Math.asin(sin(place.lat) * sin(dec) + cos(place.lat) * cos(dec) * cos(h)) / R, az = Math.atan2(-sin(h), Math.tan(dec * R) * cos(place.lat) - sin(place.lat) * cos(h)) / R; return { az: (az + 360) % 360, el }; };
  const g = 357.529 + 0.98560028 * d, L = 280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g), e = 23.439 - 0.00000036 * d; const sun = see(Math.atan2(cos(e) * sin(L), cos(L)) / R, Math.asin(sin(e) * sin(L)) / R);
  const l = 218.32 + 481267.881 * T + 6.29 * sin(135 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) + 0.66 * sin(235.7 + 890534.22 * T) + 0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
  const b = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T); const x = cos(b) * cos(l), y = 0.9175 * cos(b) * sin(l) - 0.3978 * sin(b), z = 0.3978 * cos(b) * sin(l) + 0.9175 * sin(b); const moon = see(Math.atan2(y, x) / R, Math.asin(z) / R); moon.el -= 0.95 * cos(moon.el);
  const apart = Math.acos(clamp(cos(b) * cos(l - L), -1, 1)); moon.lit = (1 - Math.cos(apart)) / 2; return { sun, moon, sidereal: ((lst % 360) + 360) % 360 };
}
// direction in the game world: +x east, +y up, +z south
export const toWorld = ({ az, el }) => [sin(az) * cos(el), sin(el), -cos(az) * cos(el)];

// ---- clock on a Chicago wall
const parts = new Intl.DateTimeFormat('en-US', { timeZone: CHICAGO.zone, hour12: false, weekday: 'long', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
export function chicagoTime(date = new Date()) { const p = Object.fromEntries(parts.formatToParts(date).map((q) => [q.type, q.value])); const h = +p.hour % 24, m = +p.minute; return { h, m, weekday: p.weekday, year: +p.year, month: +p.month, day: +p.day, text: `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }; }
// how much foliage the city's trees carry (0 bare .. 1 full) and how far it has turned (0 spring green, 0.5 summer, 1 late autumn)
export function season({ month, day }) { const t = month + (day - 1) / 31; const leaf = t < 4.5 ? 0 : t < 5.6 ? (t - 4.5) / 1.1 : t < 10.6 ? 1 : t < 11.7 ? 1 - (t - 10.6) / 1.1 : 0; const turn = t < 5.8 ? 0 : t < 9.3 ? 0.5 * Math.min(1, (t - 5.8) / 0.8) : Math.min(1, 0.5 + (t - 9.3) / 2.6); return { leaf: clamp(leaf), turn }; }

// ---- weather
const WORDS = { 0: 'CLEAR', 1: 'MOSTLY CLEAR', 2: 'PARTLY CLOUDY', 3: 'OVERCAST', 45: 'FOG', 48: 'FREEZING FOG', 51: 'LIGHT DRIZZLE', 53: 'DRIZZLE', 55: 'HEAVY DRIZZLE', 56: 'FREEZING DRIZZLE', 57: 'FREEZING DRIZZLE', 61: 'LIGHT RAIN', 63: 'RAIN', 65: 'HEAVY RAIN', 66: 'FREEZING RAIN', 67: 'FREEZING RAIN', 71: 'LIGHT SNOW', 73: 'SNOW', 75: 'HEAVY SNOW', 77: 'SNOW GRAINS', 80: 'RAIN SHOWERS', 81: 'RAIN SHOWERS', 82: 'VIOLENT SHOWERS', 85: 'SNOW SHOWERS', 86: 'HEAVY SNOW SHOWERS', 95: 'THUNDERSTORM', 96: 'THUNDERSTORM, HAIL', 99: 'SEVERE THUNDERSTORM' };
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
// raw numbers (metric) -> what the game needs
export function describe(c) {
  const code = c.weather_code ?? 0, snowy = [71, 73, 75, 77, 85, 86].includes(code), wetCode = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95; const mm = Math.max(c.precipitation ?? 0, c.rain ?? 0), cm = c.snowfall ?? 0;
  // the feed gives totals for 15 minutes; heavy rain is about 2 mm in that time, heavy snow about 1 cm
  const floor = { 51: 0.12, 53: 0.2, 55: 0.32, 56: 0.15, 57: 0.3, 61: 0.3, 63: 0.6, 65: 1, 66: 0.35, 67: 0.7, 71: 0.3, 73: 0.6, 75: 1, 77: 0.25, 80: 0.4, 81: 0.65, 82: 1, 85: 0.45, 86: 0.95, 95: 0.8, 96: 0.9, 99: 1 }[code] ?? 0; const rain = snowy ? 0 : clamp(Math.max(wetCode ? floor : 0, mm / 2)), snow = snowy ? clamp(Math.max(floor, cm)) : 0;
  const total = clamp((c.cloud_cover ?? 0) / 100), low = clamp((c.cloud_cover_low ?? c.cloud_cover ?? 0) / 100), mid = clamp((c.cloud_cover_mid ?? 0) / 100), high = clamp((c.cloud_cover_high ?? 0) / 100); const wind = c.wind_speed_10m ?? 3, from = c.wind_direction_10m ?? 270, t = c.temperature_2m ?? 10;
  return { code, text: WORDS[code] ?? 'FAIR', cover: { total, low: Math.max(low, rain > 0.2 || snow > 0.2 ? 0.92 : 0), mid, high }, rain, snow, thunder: code >= 95, fog: code === 45 || code === 48, visibility: Math.max(60, c.visibility ?? 20000), humidity: clamp((c.relative_humidity_2m ?? 60) / 100), tempC: t, feelsC: c.apparent_temperature ?? t, snowDepth: c.snow_depth ?? 0, wind: { speed: wind, gust: Math.max(wind, c.wind_gusts_10m ?? wind), from, name: COMPASS[Math.round(from / 22.5) % 16], x: -sin(from), z: cos(from) } };
}
const FIELDS = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,snowfall,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,snow_depth';
export const FEED = `https://api.open-meteo.com/v1/forecast?latitude=${CHICAGO.lat}&longitude=${CHICAGO.lon}&current=${FIELDS}&wind_speed_unit=ms&timezone=America%2FChicago`;
const KEEP = 'shadow-of-chicago-weather', FAIR = { temperature_2m: 12, apparent_temperature: 11, relative_humidity_2m: 60, weather_code: 2, cloud_cover: 40, cloud_cover_low: 35, cloud_cover_mid: 10, cloud_cover_high: 25, wind_speed_10m: 4.5, wind_direction_10m: 250, wind_gusts_10m: 7, visibility: 24000, snow_depth: 0 };
export class LiveWeather {
  constructor() { this.state = describe(FAIR); this.source = 'none'; this.at = 0; this.listeners = []; }
  // 'live': fresh from the feed, 'recent': the last report on this computer, 'none': no report, a fair day stands in
  async refresh() {
    try { const r = await fetch(FEED, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error('weather feed answered ' + r.status); const c = (await r.json()).current; if (typeof c?.temperature_2m !== 'number') throw new Error('weather feed sent no report'); this.state = describe(c); this.at = Date.now(); this.source = 'live'; try { localStorage.setItem(KEEP, JSON.stringify({ at: this.at, c })); } catch { /* private window */ } } catch (e) {
      this.problem = e.message; if (this.source !== 'live' || Date.now() - this.at > 3 * 3600e3) { let old = null; try { old = JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch { /* private window */ } if (old && Date.now() - old.at < 12 * 3600e3) { this.state = describe(old.c); this.at = old.at; this.source = 'recent'; } else { this.state = describe(FAIR); this.source = 'none'; } } }
    for (const f of this.listeners) f(this.state); return this.state;
  }
  // the feed is updated every 15 minutes
  start(every = 10 * 60e3) { this.timer ??= setInterval(() => { if (!document.hidden) this.refresh(); }, every); return this.refresh(); }
}
export const fahrenheit = (c) => Math.round(c * 1.8 + 32); export const mph = (ms) => Math.round(ms * 2.237);
