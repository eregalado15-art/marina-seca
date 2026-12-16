const http = require('http');
const days = 7, now = new Date(); now.setMinutes(0, 0, 0);
const start = new Date(now); start.setHours(0);
const times = [...Array(days * 24)].map((_, i) => { const d = new Date(start.getTime() + i * 3600e3); return d.toISOString().slice(0, 13) + ':00'; });
const dates = [...Array(days)].map((_, i) => new Date(start.getTime() + i * 864e5).toISOString().slice(0, 10));
const wind = times.map((_, i) => 6 + 10 * Math.abs(Math.sin(i / 9)) + (i > 70 && i < 100 ? 10 : 0));
const wave = times.map((_, i) => 0.3 + 1.2 * Math.abs(Math.sin(i / 14)));
http.createServer((req, res) => {
  res.setHeader('content-type', 'application/json');
  if (req.url.startsWith('/v1/forecast')) return res.end(JSON.stringify({
    timezone: 'Europe/Madrid',
    current: { time: times[now.getHours()], temperature_2m: 14.2, wind_speed_10m: wind[now.getHours()], wind_gusts_10m: wind[now.getHours()] * 1.4, wind_direction_10m: 220, weather_code: 2 },
    hourly: { time: times, temperature_2m: times.map((_, i) => 12 + 5 * Math.sin(i / 4)), wind_speed_10m: wind, wind_gusts_10m: wind.map((w) => w * 1.4), wind_direction_10m: times.map((_, i) => (200 + i * 3) % 360), weather_code: times.map((_, i) => [0, 1, 2, 3, 61, 95][Math.floor(i / 29) % 6]), precipitation_probability: times.map((_, i) => (i * 7) % 100) },
    daily: { time: dates, weather_code: [1, 2, 3, 61, 95, 0, 1], temperature_2m_max: dates.map(() => 17), temperature_2m_min: dates.map(() => 9), wind_speed_10m_max: dates.map((_, d) => Math.max(...wind.slice(d * 24, d * 24 + 24))), wind_gusts_10m_max: dates.map((_, d) => Math.max(...wind.slice(d * 24, d * 24 + 24)) * 1.4), wind_direction_10m_dominant: dates.map(() => 230), sunrise: dates.map((d) => d + 'T08:10'), sunset: dates.map((d) => d + 'T17:25') },
  }));
  if (req.url.startsWith('/v1/marine')) return res.end(JSON.stringify({
    current: { wave_height: wave[now.getHours()], wave_direction: 140, wave_period: 6.1, sea_surface_temperature: 15.4 },
    hourly: { time: times, wave_height: wave, wave_direction: times.map(() => 140), wave_period: times.map(() => 6), sea_surface_temperature: times.map(() => 15.3) },
    daily: { time: dates, wave_height_max: dates.map((_, d) => Math.max(...wave.slice(d * 24, d * 24 + 24))), wave_direction_dominant: dates.map(() => 140), wave_period_max: dates.map(() => 7) },
  }));
  if (req.url.startsWith('/v1/search')) return res.end(JSON.stringify({ results: [{ name: 'Port Ginesta', admin1: 'Cataluña', admin2: 'Barcelona', country: 'España', latitude: 41.26, longitude: 1.92 }, { name: 'Sitges', admin1: 'Cataluña', country: 'España', latitude: 41.23, longitude: 1.81 }] }));
  if (req.url.startsWith('/reverse')) return res.end(JSON.stringify({ address: { town: 'Castelldefels', state: 'Cataluña', country: 'España' } }));
  res.statusCode = 404; res.end('{}');
}).listen(3200);
