// Widget de clima: Open-Meteo (grátis, sem conta e sem chave). Só a cidade escolhida
// nas configurações vai para o serviço; nada do seu PC é enviado.
const UA = { 'User-Agent': 'Barra (app de barra de tarefas)' };

async function getJson(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { headers: UA, signal: ctl.signal });
    if (!r.ok) throw new Error('O serviço de clima não respondeu.');
    return await r.json();
  } finally { clearTimeout(t); }
}

async function search(city) {
  const q = String(city || '').trim();
  if (q.length < 2) return [];
  const j = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=pt&format=json&name=${encodeURIComponent(q)}`);
  return (j.results || []).map((r) => ({
    name: r.name,
    label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude
  }));
}

async function forecast(lat, lon) {
  const j = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,apparent_temperature,weather_code,is_day,relative_humidity_2m,wind_speed_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5');
  const c = j.current || {};
  const d = j.daily || {};
  return {
    temp: Math.round(c.temperature_2m),
    feels: Math.round(c.apparent_temperature),
    code: c.weather_code,
    day: c.is_day === 1,
    humidity: c.relative_humidity_2m,
    wind: Math.round(c.wind_speed_10m),
    days: (d.time || []).map((t, i) => ({
      date: t,
      code: d.weather_code[i],
      max: Math.round(d.temperature_2m_max[i]),
      min: Math.round(d.temperature_2m_min[i]),
      rain: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null
    })),
    at: Date.now()
  };
}

module.exports = { search, forecast };
