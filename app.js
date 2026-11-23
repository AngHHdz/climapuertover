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
  const weatherCodes = {0:"Despejado",1:"Principalmente despejado",2:"Nubes y claros",3:"Nublado",45:"Niebla",48:"Niebla",51:"Llovizna ligera",53:"Llovizna",55:"Llovizna intensa",61:"Lluvia ligera",63:"Lluvia",65:"Lluvia intensa",71:"Nieve",80:"Chubascos",81:"Chubascos",82:"Chubascos intensos",95:"Tormenta eléctrica",96:"Tormenta con granizo",99:"Tormenta intensa"};
  function weatherImage(description, windKmh=0, isDay=true) {
    const text = String(description || "").toLowerCase();
    if (!isDay) {
      if (/torment|eléctric|electrica/.test(text)) return "CLIMA/04_tormenta_nocturna.png";
      if (/lluvia|precipit|chubasc/.test(text)) return "CLIMA/03_lluvia_nocturna.png";
      if (/niebla|neblina/.test(text)) return "CLIMA/06_niebla_nocturna.png";
      if (/frío|frio|nieve/.test(text)) return "CLIMA/05_madrugada_fria.png";
      if (/nubes y claros|intervalos nubosos|parcialmente nuboso|nublado|cubierto/.test(text)) return "CLIMA/02_nubes_y_claros_nocturno.png";
      return "CLIMA/01_noche_despejada.png";
    }\n    const match = imageMap.find(item => item.keys.some(key => text.includes(key)));
    let file = match ? match.file : "NUBES Y CLAROS.png";
    if (windKmh >= 25 && /soleado|despejado/.test(text)) file = "SOLEADO CON AIRE.png";
    else if (windKmh >= 25 && /nublado|cubierto|nubes/.test(text)) file = "NUBLADO CON AIRE.png";
    else if (windKmh >= 25 && /lluvia/.test(text)) file = "AIRE Y LLUVIA.png";
    return "CLIMA/" + encodeURIComponent(file);
  }
  function fmt(value, suffix="") { return value === null || value === undefined || value === "" || Number.isNaN(Number(value)) ? "--" : Math.round(Number(value)*10)/10 + suffix; }
  function direction(degrees) {
    if (degrees == null) return "--";
    return ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSO","SO","OSO","O","ONO","NO","NNO"][Math.round(Number(degrees)/22.5)%16];
  }
  function describe(code) { return weatherCodes[code] || "Condición variable"; }
  function fromOpenMeteo(raw) {
    const c = raw.current || {}, h = raw.hourly || {}, d = raw.daily || {};
    const nowTime = c.time || new Date().toISOString();\n    const hourly = (h.time || []).map((time,i) => ({
      time_label:new Date(time).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"}),
      temperature_c:h.temperature_2m?.[i], wind_kmh:h.wind_speed_10m?.[i],
      gust_kmh:h.wind_gusts_10m?.[i], is_day:h.is_day?.[i] ?? 1, description:describe(h.weather_code?.[i])
    }));
    const daily = (d.time || []).map((date,i) => ({
      day:new Date(date+"T12:00:00").toLocaleDateString("es-MX",{weekday:"short",day:"numeric"}),
      max_c:d.temperature_2m_max?.[i],min_c:d.temperature_2m_min?.[i],
      description:describe(d.weather_code?.[i])
    }));
    const now = {
      temperature_c:c.temperature_2m, feels_like_c:c.apparent_temperature,
      wind_kmh:c.wind_speed_10m, wind_direction_deg:c.wind_direction_10m,
      wind_direction:direction(c.wind_direction_10m), gust_kmh:c.wind_gusts_10m,
      humidity:c.relative_humidity_2m, pressure_hpa:c.pressure_msl,
      visibility_km:c.visibility == null ? null : c.visibility/1000,
      precipitation_mm:c.precipitation, description:describe(c.weather_code),
      weather_code:c.weather_code
    };
    return {current:now,hourly:nextHours,daily,updated_at:c.time || new Date().toISOString(),source:"Open-Meteo",rawHourly:h};
  }
  function renderWeather(data) {
    const current = data.current || data;
    const description = current.description || current.condition || current.weather_description || "Condición no especificada";
    const wind = current.wind_kmh ?? current.wind_speed ?? null;
    set("temperature", current.temperature_c != null || current.temperature != null ? Math.round(Number(current.temperature_c ?? current.temperature)) + "°C" : "--");
    set("condition", description);
    set("feels", "Sensación térmica: " + fmt(current.feels_like_c ?? current.feels_like, "°"));
    set("weather-updated", data.updated_at ? "Actualizado: " + new Date(data.updated_at).toLocaleString("es-MX") : "Datos meteorológicos recibidos");
    set("wind", fmt(wind, " km/h"));
    set("wind-dir", "Dirección " + (current.wind_direction || direction(current.wind_direction_deg)));
    set("gust", fmt(current.gust_kmh ?? current.wind_gust, " km/h"));
    set("gust-inline", fmt(current.gust_kmh ?? current.wind_gust, " km/h"));
    set("humidity", fmt(current.humidity, "%"));
    set("pressure", fmt(current.pressure_hpa ?? current.pressure, " hPa"));
    set("visibility", fmt(current.visibility_km ?? current.visibility, " km"));
    set("rain", current.precipitation_probability != null ? current.precipitation_probability + "%" : fmt(current.precipitation_mm, " mm"));
    $("weather-image").src = weatherImage(description, Number(wind) || 0, current.is_day !== 0);
    renderHourly(data.hourly || []);
    renderDaily(data.daily || []);
    renderAlerts(current);
    renderNorte(current, data.rawHourly);
    set("connection-label", "EN LÍNEA · OPEN-METEO");
    $("connection-label").style.color = "var(--aqua)";
  }
  function renderHourly(items) {
    if (!items.length) return;
    $("hourly").innerHTML = items.slice(0,12).map(item => {
      const desc = item.description || item.condition || "";
      const img = weatherImage(desc, Number(item.wind_kmh)||0, item.is_day !== 0);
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
  function renderNorte(current, hourly) {
    const deg = Number(current.wind_direction_deg);
    const isNortherly = Number.isFinite(deg) && (deg >= 315 || deg <= 45);
    const speed = Number(current.wind_kmh) || 0;
    const gustNow = Number(current.gust_kmh) || 0;
    const times = hourly?.time || [];
    const startIndex = times.findIndex(t => t >= (current.time || new Date().toISOString()).slice(0,16));
    const first = startIndex < 0 ? 0 : startIndex;
    const next24 = times.slice(first,first+24);
    const todayMax = next24.reduce((max,t,i)=>Math.max(max,Number(hourly.wind_gusts_10m?.[first+i])||0),gustNow);
    const levels = [
      {min:118,label:"SEVERO",className:"danger",detail:"Viento sostenido superior a 118 km/h"},
      {min:89,label:"INTENSO",className:"danger",detail:"Viento sostenido de 89 a 117 km/h"},
      {min:62,label:"FUERTE",className:"high",detail:"Viento sostenido de 62 a 88 km/h"},
      {min:39,label:"MODERADO",className:"medium",detail:"Viento sostenido de 39 a 61 km/h"},
      {min:20,label:"DÉBIL",className:"low",detail:"Viento sostenido de 20 a 38 km/h"}
    ];
    const level = levels.find(x=>speed>=x.min);
    const active = isNortherly && speed>=20;
    const status = !isNortherly ? "SIN EVENTO DE NORTE" : level ? "EVENTO DE NORTE" : "VIENTO DEL NORTE";
    set("norte-status",status);
    set("norte-speed",fmt(speed," km/h"));
    set("norte-gust",fmt(Math.max(gustNow,todayMax)," km/h"));
    set("norte-direction",direction(deg));
    set("norte-level",active ? level.label : isNortherly ? "BAJO" : "SIN ACTIVAR");
    set("norte-detail",active ? level.detail : isNortherly ? "Componente norte detectada; velocidad sostenida inferior a 20 km/h." : "La dirección actual del viento no corresponde al sector norte (315°–45°).");
    set("norte-window", "Racha máxima pronosticada próximas 24 h");
    $("norte-panel").classList.remove("low","medium","high","danger","inactive");
    $("norte-panel").classList.add(active ? level.className : "inactive");
    set("norte-footnote","Clasificación orientativa basada en velocidad sostenida; racha máxima mostrada por separado. No es alerta oficial ni determina restricciones portuarias.");
  }
  function renderAlerts(current) {
    const wind = Number(current.wind_kmh ?? current.wind_speed ?? 0);
    const gust = Number(current.gust_kmh ?? current.wind_gust ?? 0);
    const rain = Number(current.precipitation_probability ?? 0);
    const alerts = [];
    if (wind >= 40 || gust >= 60) alerts.push("Viento significativo: revisar rachas y avisos oficiales antes de las maniobras.");
    if (rain >= 60) alerts.push("Probabilidad elevada de precipitación: considerar condiciones de visibilidad y superficie.");
    const alertHost = $("alerts");\n    if (!alertHost) return;\n    alertHost.innerHTML = alerts.length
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
  function renderOfficialAlerts(data) {
    const host=$("official-alerts");
    const tag=$("official-alert-status");
    if(!host||!tag) return;
    const items=Array.isArray(data.items)?data.items:[];
    tag.textContent=data.status||"SIN DATOS";
    tag.className="official-alert-tag "+(data.latest_alert?"is-alert":"");
    host.replaceChildren();
    if(!items.length){const p=document.createElement("p");p.className="empty-state";p.textContent="No se identificaron avisos recientes en el feed consultado. Verifica los canales oficiales.";host.append(p);return;}
    items.slice(0,5).forEach(item=>{
      const article=document.createElement("article");article.className="official-alert-item";
      const title=document.createElement("h3");title.textContent=item.title||"Aviso meteorológico";
      const meta=document.createElement("small");meta.textContent=item.published?new Date(item.published).toLocaleString("es-MX"):"Fecha no disponible";
      const summary=document.createElement("p");summary.textContent=item.summary||"Consulta la publicación original para conocer los detalles.";
      const link=document.createElement("a");link.href=item.url||data.source_url;link.target="_blank";link.rel="noopener";link.textContent="Leer publicación original ↗";
      article.append(title,meta,summary,link);host.append(article);
    });
    const fetchedAt=document.createElement("p");fetchedAt.className="official-feed-updated";fetchedAt.textContent="Consulta del feed: "+(data.fetched_at?new Date(data.fetched_at).toLocaleString("es-MX"):"--");host.append(fetchedAt);
  }
  async function fetchJson(url) {
    const response = await fetch(url, {cache:"no-store"});
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }
  async function refresh() {
    const defaultUrl = "https://api.open-meteo.com/v1/forecast?latitude=19.1738&longitude=-96.1342&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility&hourly=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_gusts_10m_max&forecast_days=7&timezone=America%2FMexico_City&wind_speed_unit=kmh";
    try {
      const raw = await fetchJson(config.weatherApiUrl || defaultUrl);
      renderWeather(config.weatherApiUrl ? raw : fromOpenMeteo(raw));
    } catch (error) {
      set("connection-label","DATOS NO DISPONIBLES");
      console.error("Weather API:",error);
    }
    if (config.officialAlertsApiUrl) {
      try { renderOfficialAlerts(await fetchJson(config.officialAlertsApiUrl)); }
      catch (error) { set("official-alert-status","FUENTE NO DISPONIBLE"); console.error("Official PC alerts:",error); }
    }
    if (config.portStatusApiUrl) {
      try { renderPort(await fetchJson(config.portStatusApiUrl)); }
      catch (error) { console.error("Port status:", error); }
    }
  }
  function tick() {
    const date=$("date-line");
    if(date) date.textContent=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",weekday:"long",day:"numeric",month:"long"}).format(new Date());
  }
  tick(); setInterval(tick,1000); refresh(); setInterval(refresh,10*60*1000);
})();