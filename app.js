(() => {
  const config = window.CLIMAPUERTO_CONFIG || {};
  const $ = id => document.getElementById(id);
  const set = (id, value) => { if ($(id)) $(id).textContent = value ?? "--"; };
  const imageMap = [
    {keys:["torment","eléctric","electrica"],file:"LLUVIA CON TORMENTA ELECTRICA.png"},
    {keys:["lluvia","precipit"],file:"LLUVIA.png"},
    {keys:["nubes y claros","intervalos nubosos","parcialmente nuboso"],file:"NUBES Y CLAROS.png"},
    {keys:["nublado","cubierto"],file:"NUBLADO.png"},
    {keys:["soleado","despejado"],file:"SOLEADO.png"},
    {keys:["frío","frio"],file:"FRIO.png"},
    {keys:["calor"],file:"CALOR.png"}
  ];
  function weatherImage(description, windKmh=0) {
    const text = String(description || "").toLowerCase();
    let match = imageMap.find(item => item.keys.some(key => text.includes(key)));
    let file = match ? match.file : "NUBES Y CLAROS.png";
    if (windKmh >= 25 && /soleado|despejado/.test(text)) file = "SOLEADO CON AIRE.png";
    else if (windKmh >= 25 && /nublado|cubierto|nubes/.test(text)) file = "NUBLADO CON AIRE.png";
    else if (windKmh >= 25 && /lluvia/.test(text)) file = "AIRE Y LLUVIA.png";
    return "CLIMA/" + encodeURIComponent(file);
  }
  function fmt(value, suffix="") { return value === null || value === undefined || value === "" ? "--" : value + suffix; }
  function renderWeather(data) {
    const current = data.current || data;
    const description = current.description || current.condition || current.weather_description || "Condición no especificada";
    const wind = current.wind_kmh ?? current.wind_speed ?? null;
    set("temperature", fmt(current.temperature_c ?? current.temperature));
    set("condition", description);
    set("feels", "Sensación térmica: " + fmt(current.feels_like_c ?? current.feels_like, "°"));
    set("weather-updated", data.updated_at ? "Actualizado: " + new Date(data.updated_at).toLocaleString("es-MX") : "Datos meteorológicos recibidos");
    set("wind", fmt(wind, " km/h"));
    set("wind-dir", "Dirección " + fmt(current.wind_direction || current.wind_dir));
    set("gust", fmt(current.gust_kmh ?? current.wind_gust, " km/h"));
    set("humidity", fmt(current.humidity, "%"));
    set("pressure", fmt(current.pressure_hpa ?? current.pressure, " hPa"));
    set("visibility", fmt(current.visibility_km ?? current.visibility, " km"));
    set("rain", current.precipitation_probability != null ? current.precipitation_probability + "%" : fmt(current.precipitation_mm, " mm"));
    $("weather-image").src = weatherImage(description, Number(wind) || 0);
    renderHourly(data.hourly || []);
    renderDaily(data.daily || []);
    renderAlerts(current);
    set("connection-label", "DATOS RECIBIDOS");
    $("connection-label").style.color = "var(--aqua)";
  }
  function renderHourly(items) {
    if (!items.length) return;
    $("hourly").innerHTML = items.slice(0,12).map(item => {
      const desc = item.description || item.condition || "";
      const img = weatherImage(desc, Number(item.wind_kmh)||0);
      return '<div class="hour-card"><span>'+ (item.time_label || item.time || "--") +'</span><img src="'+img+'" alt=""><b>'+fmt(item.temperature_c ?? item.temperature,"°")+'</b><small>'+fmt(item.wind_kmh," km/h")+'</small></div>';
    }).join("");
  }
  function renderDaily(items) {
    if (!items.length) return;
    $("daily").innerHTML = items.slice(0,7).map(item => {
      const desc = item.description || item.condition || "";
      return '<div class="day-row"><b>'+ (item.day || item.date || "Día") +'</b><img src="'+weatherImage(desc)+'" alt=""><span>'+desc+'</span><b>'+fmt(item.max_c ?? item.max,"°")+' / '+fmt(item.min_c ?? item.min,"°")+'</b></div>';
    }).join("");
  }
  function renderAlerts(current) {
    const wind = Number(current.wind_kmh ?? current.wind_speed ?? 0);
    const gust = Number(current.gust_kmh ?? current.wind_gust ?? 0);
    const rain = Number(current.precipitation_probability ?? 0);
    const alerts = [];
    if (wind >= 40 || gust >= 60) alerts.push("Viento significativo: revisar rachas y avisos oficiales antes de las maniobras.");
    if (rain >= 60) alerts.push("Probabilidad elevada de precipitación: considerar condiciones de visibilidad y superficie.");
    $("alerts").innerHTML = alerts.length
      ? '<span class="alert-icon">⚠</span><div><b>Condiciones para seguimiento</b><p>'+alerts.join(" ")+'</p></div>'
      : '<span class="alert-icon">✓</span><div><b>Sin umbrales meteorológicos internos activados</b><p>Esto no representa una autorización operativa ni sustituye avisos oficiales.</p></div>';
  }
  function renderPort(data) {
    if (!data) return;
    set("port-status", data.status_label || data.status || "SIN CONFIRMACIÓN");
    set("port-description", data.description || "Información operativa recibida de la fuente configurada.");
    set("port-weather", data.weather_condition || "No reportada");
    set("port-notice", data.notice || "Sin aviso reportado");
    set("port-updated", data.updated_at ? new Date(data.updated_at).toLocaleString("es-MX") : "Sin fecha");
    const status = String(data.status || "").toLowerCase();
    const color = status.includes("cerr") || status.includes("restr") ? "var(--red)" : status.includes("abier") || status.includes("normal") ? "var(--aqua)" : "var(--gold)";
    $("port-status").style.color = color;
    const orb = document.querySelector(".status-orb");
    if (orb) orb.style.background = color;
  }
  async function fetchJson(url) {
    const response = await fetch(url, {cache:"no-store"});
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }
  async function refresh() {
    if (config.weatherApiUrl) {
      try { renderWeather(await fetchJson(config.weatherApiUrl)); }
      catch (error) { set("connection-label", "API NO DISPONIBLE"); console.error("Meteored proxy:", error); }
    } else {
      set("connection-label", "API PENDIENTE");
    }
    if (config.portStatusApiUrl) {
      try { renderPort(await fetchJson(config.portStatusApiUrl)); }
      catch (error) { console.error("Port status:", error); }
    }
  }
  function tick() {
    $("clock").textContent = new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date());
  }
  tick(); setInterval(tick,1000); refresh(); setInterval(refresh,10*60*1000);
})();