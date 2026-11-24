(() => {
  "use strict";
  const config = window.CLIMAPUERTO_CONFIG || {};
  const $ = id => document.getElementById(id);
  const set = (id, value) => { const el=$(id); if(el) el.textContent=value ?? "--"; };
  const imageMap = [
    {keys:["torment","eléctric","electrica"],file:"LLUVIA CON TORMENTA ELECTRICA.png"},
    {keys:["lluvia","precipit","chubasc"],file:"LLUVIA.png"},
    {keys:["nubes y claros","intervalos nubosos","parcialmente nuboso"],file:"NUBES Y CLAROS.png"},
    {keys:["nublado","cubierto"],file:"NUBLADO.png"},
    {keys:["soleado","despejado","principalmente despejado"],file:"SOLEADO.png"},
    {keys:["frío","frio","nieve"],file:"FRIO.png"},
    {keys:["niebla","neblina"],file:"NUBLADO.png"},
    {keys:["calor"],file:"CALOR.png"}
  ];
  const weatherCodes = {0:"Despejado",1:"Principalmente despejado",2:"Nubes y claros",3:"Nublado",45:"Niebla",48:"Niebla",51:"Llovizna ligera",53:"Llovizna",55:"Llovizna intensa",61:"Lluvia ligera",63:"Lluvia",65:"Lluvia intensa",71:"Nieve",80:"Chubascos",81:"Chubascos",82:"Chubascos intensos",95:"Tormenta eléctrica",96:"Tormenta con granizo",99:"Tormenta intensa"};
  function weatherImage(description, windKmh=0, isDay=true) {
    const text=String(description||"").toLowerCase();
    if(!isDay){
      if(/torment|eléctric|electrica/.test(text)) return "CLIMA/04_tormenta_nocturna.png";
      if(/lluvia|precipit|chubasc|llovizna/.test(text)) return "CLIMA/03_lluvia_nocturna.png";
      if(/niebla|neblina/.test(text)) return "CLIMA/06_niebla_nocturna.png";
      if(/frío|frio|nieve/.test(text)) return "CLIMA/05_madrugada_fria.png";
      if(/nubes y claros|intervalos nubosos|parcialmente nuboso|nublado|cubierto|principalmente despejado/.test(text)) return "CLIMA/02_nubes_y_claros_nocturno.png";
      return "CLIMA/01_noche_despejada.png";
    }
    const match=imageMap.find(item=>item.keys.some(key=>text.includes(key)));
    let file=match?match.file:"NUBES Y CLAROS.png";
    if(windKmh>=25 && /soleado|despejado/.test(text)) file="SOLEADO CON AIRE.png";
    else if(windKmh>=25 && /nublado|cubierto|nubes/.test(text)) file="NUBLADO CON AIRE.png";
    else if(windKmh>=25 && /lluvia/.test(text)) file="AIRE Y LLUVIA.png";
    return "CLIMA/"+encodeURIComponent(file);
  }
  function fmt(value,suffix=""){
    return value===null||value===undefined||value===""||!Number.isFinite(Number(value))?"--":(Math.round(Number(value)*10)/10)+suffix;
  }
  function fmtWind(value,suffix=" km/h"){
    return value===null||value===undefined||value===""||!Number.isFinite(Number(value))?"--":Math.round(Number(value))+suffix;
  }
  function fmtTemp(value,suffix="°"){
    return value===null||value===undefined||value===""||!Number.isFinite(Number(value))?"--":Math.round(Number(value))+suffix;
  }
  function direction(degrees){
    if(degrees===null||degrees===undefined||!Number.isFinite(Number(degrees))) return "--";
    return ["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSO","SO","OSO","O","ONO","NO","NNO"][Math.round(Number(degrees)/22.5)%16];
  }
  function describe(code){return weatherCodes[code]||"Condición variable";}
  function fromOpenMeteo(raw){
    const c=raw.current||{},h=raw.hourly||{},d=raw.daily||{};
    const nowTime=new Date(c.time||Date.now());
    const hourly=(h.time||[]).map((time,i)=>({
      timestamp:time,
      time_label:new Date(time).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"}),
      temperature_c:h.temperature_2m?.[i],
      wind_kmh:h.wind_speed_10m?.[i],
      gust_kmh:h.wind_gusts_10m?.[i],
      is_day:h.is_day?.[i]??1,
      description:describe(h.weather_code?.[i])
    })).filter(item=>new Date(item.timestamp)>=nowTime).slice(0,24);
    const daily=(d.time||[]).map((date,i)=>({
      day:new Date(date+"T12:00:00").toLocaleDateString("es-MX",{weekday:"short",day:"numeric"}),
      max_c:d.temperature_2m_max?.[i],
      min_c:d.temperature_2m_min?.[i],
      description:describe(d.weather_code?.[i])
    }));
    const current={
      temperature_c:c.temperature_2m,
      feels_like_c:c.apparent_temperature,
      is_day:c.is_day??1,
      time:c.time,
      wind_kmh:c.wind_speed_10m,
      wind_direction_deg:c.wind_direction_10m,
      wind_direction:direction(c.wind_direction_10m),
      gust_kmh:c.wind_gusts_10m,
      humidity:c.relative_humidity_2m,
      pressure_hpa:c.pressure_msl,
      visibility_km:c.visibility==null?null:c.visibility/1000,
      precipitation_mm:c.precipitation,
      description:describe(c.weather_code),
      weather_code:c.weather_code
    };
    return {current,hourly,daily,updated_at:c.time||new Date().toISOString(),source:"Open-Meteo",rawHourly:h};
  }
  function applyWeatherTheme(current, description) {
    const board=$("weather-board");
    if(!board) return;
    const code=Number(current.weather_code);
    const isDay=Number(current.is_day)!==0;
    const wind=Number(current.wind_kmh??current.wind_speed)||0;
    const gust=Number(current.gust_kmh??current.wind_gust)||0;
    const deg=Number(current.wind_direction_deg);
    const dirTxt=String(current.wind_direction||"").trim().toUpperCase();
    const northerly=Number.isFinite(deg)?(deg>=315||deg<=45):/^(N|NNE|NNO|NNW|NE|NO|NW|NORTE)$/.test(dirTxt);
    let theme;
    if(northerly&&(wind>=39||gust>=55)) theme=isDay?"norte-day":"norte-night";
    else if([95,96,99].includes(code)||/torment|eléctric/.test(String(description).toLowerCase())) theme=isDay?"storm-day":"storm-night";
    else if([51,53,55,61,63,65,80,81,82].includes(code)||/lluvia|llovizna|chubasc/.test(String(description).toLowerCase())) theme=isDay?"rain-day":"rain-night";
    else if([45,48].includes(code)||/niebla|neblina/.test(String(description).toLowerCase())) theme="fog-day";
    else if(code===3||/nublado|cubierto|cielos nubosos/.test(String(description).toLowerCase())) theme=isDay?"cloudy-day":"cloudy-night";
    else if(code===2||/nubes y claros|parcialmente nuboso|intervalos nubosos/.test(String(description).toLowerCase())) theme=isDay?"partly-cloudy-day":"cloudy-night";
    else theme=isDay?"clear-day":"clear-night";
    board.dataset.weather=theme;
    document.body.dataset.weather=theme;
    const photo={"clear-day":"https://images.unsplash.com/photo-1594809766683-0bae7390b256?auto=format&fit=crop&w=2200&q=85","partly-cloudy-day":"https://images.unsplash.com/photo-1614660209763-35370fb3467d?auto=format&fit=crop&w=2200&q=85","cloudy-day":"https://images.unsplash.com/photo-1614660209763-35370fb3467d?auto=format&fit=crop&w=2200&q=85","rain-day":"https://images.unsplash.com/photo-1617344317507-2c1c53b29337?auto=format&fit=crop&w=2200&q=85","storm-day":"https://images.unsplash.com/photo-1617344317507-2c1c53b29337?auto=format&fit=crop&w=2200&q=85","fog-day":"https://images.unsplash.com/photo-1614660209763-35370fb3467d?auto=format&fit=crop&w=2200&q=85","clear-night":"https://images.unsplash.com/photo-1475274047050-1d0c0975c63e?auto=format&fit=crop&w=2200&q=85","cloudy-night":"https://images.unsplash.com/photo-1614660209763-35370fb3467d?auto=format&fit=crop&w=2200&q=85","rain-night":"https://images.unsplash.com/photo-1617344317507-2c1c53b29337?auto=format&fit=crop&w=2200&q=85","storm-night":"https://images.unsplash.com/photo-1617344317507-2c1c53b29337?auto=format&fit=crop&w=2200&q=85","norte-day":"https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=2200&q=85","norte-night":"https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=2200&q=85"}[theme]||"https://images.unsplash.com/photo-1594809766683-0bae7390b256?auto=format&fit=crop&w=2200&q=85";
    document.documentElement.style.setProperty("--weather-photo",'url("'+photo+'")');
    board.style.setProperty("--weather-photo",'url("'+photo+'")');
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta) meta.content=theme.includes("night")?"#091525":theme.includes("storm")?"#101b2a":theme.includes("rain")?"#1b2a3b":"#203d53";
  }

  // Descripciones oficiales que devuelve el catálogo de símbolos de Meteored.
  // Se carga desde /api/doc/v1/forecast/symbol a través del Worker.
  let meteoredSymbols = {};
  const fallbackSymbolDescriptions = {
    1:"Cielos despejados",2:"Intervalos nubosos",3:"Cielos nubosos",4:"Cielos cubiertos",
    5:"Intervalos nubosos con lluvias débiles",6:"Cielos nubosos con lluvias débiles",7:"Cielos cubiertos con lluvias débiles",
    8:"Intervalos nubosos con lluvias moderadas",9:"Cielos nubosos con lluvias moderadas",10:"Cielos cubiertos con lluvias moderadas",
    11:"Intervalos nubosos con chubascos tormentosos",12:"Cielos nubosos con chubascos tormentosos",13:"Cielos cubiertos con chubascos tormentosos",
    14:"Intervalos nubosos con chubascos tormentosos y granizo",15:"Cielos nubosos con chubascos tormentosos y granizo",16:"Cielos cubiertos con chubascos tormentosos y granizo",
    17:"Intervalos nubosos con nevadas",18:"Cielos nubosos con nevadas",19:"Cielos cubiertos con nevadas",
    20:"Intervalos nubosos con aguanieve",21:"Cielos nubosos con aguanieve",22:"Cielos cubiertos con aguanieve"
  };
  const pickNumber = (...values) => {
    for (const value of values) {
      const n = Number(value);
      if (value !== null && value !== undefined && value !== "" && Number.isFinite(n)) return n;
    }
    return null;
  };
  const setMeteoredSymbolCatalog = raw => {
    const list = raw?.data?.symbols || raw?.symbols || raw?.data || [];
    if (Array.isArray(list)) meteoredSymbols = Object.fromEntries(list.map(item => [String(item.id ?? item.value), item]));
  };
  function toSpanishCondition(value) {
    let text=String(value||"Condición variable").trim();
    const rules=[
      [/\bpartly cloudy\b/gi,"Parcialmente nuboso"],
      [/\bmostly cloudy\b|\bconsiderable cloudiness\b/gi,"Mayormente nuboso"],
      [/\bcloudy\b|\bovercast\b/gi,"Nublado"],
      [/\bmainly clear\b|\bmostly clear\b/gi,"Mayormente despejado"],
      [/\bclear sky\b|\bclear\b/gi,"Despejado"],
      [/\bsunny\b/gi,"Soleado"],
      [/\blight rain\b/gi,"Lluvia débil"],
      [/\bmoderate rain\b/gi,"Lluvia moderada"],
      [/\bheavy rain\b/gi,"Lluvia fuerte"],
      [/\blight showers?\b/gi,"Chubascos débiles"],
      [/\bshowers?\b/gi,"Chubascos"],
      [/\bthunderstorms?\b|\bthunderstorm showers?\b/gi,"Tormentas eléctricas"],
      [/\bdrizzle\b/gi,"Llovizna"],
      [/\bfog\b|\bmist\b/gi,"Niebla"],
      [/\bsnow\b/gi,"Nieve"],
      [/\bwith\b/gi,"con"],
      [/\band\b/gi,"y"]
    ];
    for(const [pattern,replacement] of rules) text=text.replace(pattern,replacement);
    return text.charAt(0).toLocaleUpperCase("es-MX")+text.slice(1);
  }
  const symbolText = symbol => {
    if (typeof symbol === "string") return toSpanishCondition(symbol);
    const value = pickNumber(symbol?.value, symbol?.id, symbol?.code);
    const catalog = meteoredSymbols[String(value)] || meteoredSymbols[value];
    const isNight = Boolean(symbol?.night);
    const exact = isNight ? (catalog?.night?.long || catalog?.night?.short) : (catalog?.day?.long || catalog?.day?.short);
    return toSpanishCondition(exact || fallbackSymbolDescriptions[value] || "Condición variable");
  };
  const epochDate = value => {
    if (value === null || value === undefined) return null;
    const n = Number(value);
    const d = new Date(Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : value);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  function fromMeteored(raw) {
    const data = raw?.data || {};
    const hours = Array.isArray(data.hours) ? data.hours : [];
    const days = Array.isArray(data.days) ? data.days : [];
    const hourItems = hours.map((item, index) => {
      const date = epochDate(item.end ?? item.start ?? item.timestamp ?? item.time);
      const symbol = item.symbol || {};
      const wind = item.wind || {};
      const temp = item.temperature || {};
      const night = Boolean(symbol.night ?? item.night);
      return {
        timestamp: date ? date.toISOString() : null,
        time_label: date ? date.toLocaleTimeString("es-MX",{timeZone:"America/Mexico_City",hour:"2-digit",minute:"2-digit"}) : "--",
        temperature_c: pickNumber(temp.value, item.temperature_c, item.temp),
        feels_like_c: pickNumber(temp.feels_like, temp.feelsLike, item.feels_like),
        wind_kmh: pickNumber(wind.speed, item.wind_speed, item.wind_kmh),
        gust_kmh: pickNumber(wind.gust, item.wind_gust, item.gust_kmh),
        wind_direction: wind.direction || item.wind_direction || "--",
        humidity: pickNumber(item.humidity),
        pressure_hpa: pickNumber(item.pressure),
        precipitation_mm: pickNumber(item.precipitation, item.rain),
        description: symbolText(symbol),
        is_day: night ? 0 : 1,
        symbol_value: pickNumber(symbol.value, symbol.id)
      };
    });
    const now = Date.now();
    // Meteored etiqueta cada bloque horario con su hora de cierre (end).
    // Para las condiciones actuales tomamos el primer bloque que aún no ha terminado,
    // no el bloque de la hora anterior que todavía caería dentro de una ventana de 60 min.
    const currentHour = hourItems.find(item => item.timestamp && new Date(item.timestamp).getTime() >= now) || hourItems[0] || {};
    const currentDay = days[0] || {};
    const dayTemp = currentDay.temperature || {};
    const daySymbol = currentDay.symbol || {};
    const current = {
      temperature_c: currentHour.temperature_c ?? pickNumber(dayTemp.value, dayTemp.current),
      feels_like_c: currentHour.feels_like_c,
      is_day: currentHour.is_day ?? 1,
      time: currentHour.timestamp || new Date().toISOString(),
      wind_kmh: currentHour.wind_kmh,
      wind_direction: currentHour.wind_direction,
      gust_kmh: currentHour.gust_kmh,
      humidity: currentHour.humidity ?? pickNumber(currentDay.humidity),
      pressure_hpa: currentHour.pressure_hpa ?? pickNumber(currentDay.pressure),
      visibility_km: currentHour.visibility_km,
      precipitation_mm: currentHour.precipitation_mm,
      description: currentHour.description || symbolText(daySymbol),
      weather_code: currentHour.symbol_value
    };
    const daily = days.map((item, index) => {
      const t = item.temperature || {};
      const date = epochDate(item.start ?? item.date ?? item.timestamp);
      return {
        day: date ? date.toLocaleDateString("es-MX",{timeZone:"America/Mexico_City",weekday:"short",day:"numeric"}) : (index===0?"Hoy":"Día "+(index+1)),
        max_c: pickNumber(t.max, t.maximum, t.max_value, item.temperature_max, item.max),
        min_c: pickNumber(t.min, t.minimum, t.min_value, item.temperature_min, item.min),
        description: symbolText(item.symbol || {})
      };
    });
    const hourly = hourItems.filter(item => !item.timestamp || new Date(item.timestamp).getTime() >= now).slice(0,24);
    return {current,hourly,daily,updated_at:new Date().toISOString(),source:"Meteored",rawHourly:{time:hourItems.map(x=>x.timestamp),wind_gusts_10m:hourItems.map(x=>x.gust_kmh)}};
  }
  function renderWeather(data){
    const current=data.current||data;
    const description=toSpanishCondition(current.description||current.condition||current.weather_description||"Condición no especificada");
    const wind=current.wind_kmh??current.wind_speed;
    const isDay=Number(current.is_day)!==0;
    const temp=current.temperature_c??current.temperature;
    const tEl=$("temperature");if(tEl)tEl.innerHTML=(temp==null?"--":Math.round(Number(temp)))+"<sup>°C</sup>";
    const today=(data.daily||[])[0]||{};
    set("hl","Máx "+fmtTemp(today.max_c??today.max)+" · Mín "+fmtTemp(today.min_c??today.min));
    set("condition",description);
    set("feels","Sensación térmica: "+fmtTemp(current.feels_like_c??current.feels_like));
    renderGustNotice(data.hourly||[]);
    set("weather-updated",data.updated_at?"Actualizado: "+new Date(data.updated_at).toLocaleString("es-MX"):"Datos meteorológicos recibidos");
    set("wind",fmtWind(wind));
    set("wind-dir","Dirección "+(current.wind_direction||direction(current.wind_direction_deg)));
    set("gust",fmtWind(current.gust_kmh??current.wind_gust));
    set("gust-inline",fmtWind(current.gust_kmh??current.wind_gust));
    set("humidity",fmt(current.humidity,"%"));
    set("pressure",fmt(current.pressure_hpa??current.pressure," hPa"));
    set("visibility",fmt(current.visibility_km??current.visibility," km"));
    set("rain",current.precipitation_probability!=null?current.precipitation_probability+"%":fmt(current.precipitation_mm," mm"));
    applyWeatherTheme(current,description);
    const hero=$("weather-image");
    if(hero){const next=weatherImage(description,Number(wind)||0,isDay);hero.alt=description;if(hero.dataset.k!==next){hero.dataset.k=next;hero.classList.remove("pop");void hero.offsetWidth;hero.classList.add("pop");}hero.src=next;hero.onerror=()=>{hero.onerror=null;hero.src="CLIMA/NUBES%20Y%20CLAROS.png";};}
    renderHourly(data.hourly||[]);
    renderDaily(data.daily||[],temp);
    set("connection-label","EN LÍNEA · METEORED");
    const label=$("connection-label");if(label)label.style.color="#9bd6b1";
  }
  const WET=/lluv|llovizna|chubasc|torment|aguanieve|nieve/;
  function hourText(item){
    const d=item.timestamp?new Date(item.timestamp):null;
    if(d&&!Number.isNaN(d.getTime()))return d.toLocaleTimeString("es-MX",{timeZone:"America/Mexico_City",hour:"numeric",hour12:true}).replace(/\s/g,"").toLowerCase();
    return item.time_label||item.time||"--";
  }
  function renderGustNotice(items){
    const label=$("gust-notice-text");if(!label)return;
    const list=(items||[]).slice(0,12);
    const txt=x=>String(x.description||"").toLowerCase();
    const wet=x=>WET.test(txt(x)),storm=x=>/torment|eléctric/.test(txt(x));
    let msg="";
    if(list[0]&&wet(list[0])){
      const end=list.findIndex(x=>!wet(x));
      msg=end>0?"La lluvia podría terminar alrededor de "+hourText(list[end]):"Lluvia continua en las próximas horas";
    }else{
      const i=list.findIndex(wet);
      if(i>0)msg=(storm(list[i])?"Tormentas esperadas":"Lluvia esperada")+" alrededor de "+hourText(list[i]);
    }
    const gusts=list.map(x=>Number(x.gust_kmh??x.wind_gust)).filter(v=>Number.isFinite(v)&&v>0);
    const peak=gusts.length?Math.round(Math.max(...gusts)):0;
    if(!msg)msg=peak>=30?"Rachas de hasta "+peak+" km/h en las próximas horas":"Sin lluvia prevista en las próximas horas";
    else if(peak>=40)msg+=" · rachas de hasta "+peak+" km/h";
    label.textContent=msg;
  }
  function renderHourly(items){
    const host=$("hourly");if(!host)return;
    if(!items.length){host.innerHTML='<div class="empty-state">Pronóstico horario no disponible.</div>';return;}
    host.innerHTML=items.slice(0,12).map((item,i)=>{
      const desc=toSpanishCondition(item.description||item.condition||"");
      const icon=weatherImage(desc,Number(item.wind_kmh)||0,item.is_day!==0);
      const label=i===0?"Ahora":hourText(item);
      return '<div class="hour-card'+(i===0?' is-now':'')+'"><span>'+label+'</span><img src="'+icon+'" alt="" title="'+desc+'" loading="lazy"><b>'+fmtTemp(item.temperature_c??item.temperature)+'</b><small>'+fmtWind(item.wind_kmh,"")+'<em> km/h</em></small></div>';
    }).join("");
  }
  function renderDaily(items,nowTemp){
    const host=$("daily");if(!host)return;
    const list=(items||[]).slice(0,7);
    if(!list.length){host.innerHTML='<div class="empty-state">Pronóstico diario no disponible.</div>';return;}
    const num=v=>Number(v),lows=list.map(x=>num(x.min_c??x.min)).filter(Number.isFinite),highs=list.map(x=>num(x.max_c??x.max)).filter(Number.isFinite);
    const lo=lows.length?Math.min(...lows):0,hi=highs.length?Math.max(...highs):1,span=Math.max(1,hi-lo);
    set("daily-title","Pronóstico de "+list.length+" días");
    host.innerHTML=list.map((item,i)=>{
      const desc=toSpanishCondition(item.description||item.condition||"Condición variable");
      const mn=num(item.min_c??item.min),mx=num(item.max_c??item.max),ok=Number.isFinite(mn)&&Number.isFinite(mx);
      const width=ok?Math.max(6,(mx-mn)/span*100):0,left=ok?Math.min((mn-lo)/span*100,100-width):0;
      let dot="";
      if(i===0&&ok&&Number.isFinite(num(nowTemp)))dot='<u style="left:'+Math.min(100,Math.max(0,(num(nowTemp)-lo)/span*100)).toFixed(1)+'%"></u>';
      const parts=String(item.day||item.date||"Día").replace(/[.,]/g,"").split(/\s+/);
      const name=i===0?"Hoy":parts[0].charAt(0).toUpperCase()+parts[0].slice(1);
      const dn=i===0?"":(parts[1]||"");
      return '<div class="day-row"><b class="d">'+name+(dn?'<small>'+dn+'</small>':'')+'</b><img src="'+weatherImage(desc,0,true)+'" alt="" title="'+desc+'" loading="lazy"><span class="lo">'+fmtTemp(mn)+'</span><div class="range"><i style="left:'+left.toFixed(1)+'%;width:'+width.toFixed(1)+'%"></i>'+dot+'</div><span class="hi">'+fmtTemp(mx)+'</span></div>';
    }).join("");
  }
  function renderNorte(current,hourly){
    const deg=Number(current.wind_direction_deg);
    const isNortherly=Number.isFinite(deg)&&(deg>=315||deg<=45);
    const speed=Number(current.wind_kmh)||0;
    const gustNow=Number(current.gust_kmh)||0;
    const times=hourly?.time||[];
    const startIndex=times.findIndex(t=>t>=(current.time||new Date().toISOString()).slice(0,16));
    const first=startIndex<0?0:startIndex;
    const maxGust=times.slice(first,first+24).reduce((max,t,i)=>Math.max(max,Number(hourly.wind_gusts_10m?.[first+i])||0),gustNow);
    const levels=[
      {min:118,label:"SEVERO",className:"danger",detail:"Viento sostenido superior a 118 km/h"},
      {min:89,label:"INTENSO",className:"danger",detail:"Viento sostenido de 89 a 117 km/h"},
      {min:62,label:"FUERTE",className:"high",detail:"Viento sostenido de 62 a 88 km/h"},
      {min:39,label:"MODERADO",className:"medium",detail:"Viento sostenido de 39 a 61 km/h"},
      {min:20,label:"DÉBIL",className:"low",detail:"Viento sostenido de 20 a 38 km/h"}
    ];
    const level=levels.find(x=>speed>=x.min);
    const active=isNortherly&&speed>=20;
    set("norte-status",!isNortherly?"SIN EVENTO DE NORTE":level?"EVENTO DE NORTE":"VIENTO DEL NORTE");
    set("norte-speed",fmtWind(speed));
    set("norte-gust",fmtWind(Math.max(gustNow,maxGust)));
    set("norte-direction",direction(deg));
    set("norte-level",active?level.label:isNortherly?"BAJO":"SIN ACTIVAR");
    set("norte-detail",active?level.detail:isNortherly?"Componente norte detectada; velocidad sostenida inferior a 20 km/h.":"La dirección actual no corresponde al sector norte (315°–45°).");
    set("norte-window","Racha máxima pronosticada próximas 24 h");
    const panel=$("norte-panel");
    if(panel){panel.classList.remove("low","medium","high","danger","inactive");panel.classList.add(active?level.className:"inactive");}
    set("norte-footnote","Clasificación orientativa basada en velocidad sostenida; racha máxima mostrada por separado. No es alerta oficial ni determina restricciones portuarias.");
  }
  function renderPort(data){
    if(!data)return;
    set("port-status",data.status_label||data.status||"SIN CONFIRMACIÓN");
    set("port-description",data.description||"Información operativa recibida de la fuente configurada.");
    set("port-weather",data.weather_condition||"No reportada");
    set("port-notice",data.notice||"Sin aviso reportado");
    set("port-updated",data.updated_at?new Date(data.updated_at).toLocaleString("es-MX"):"Sin fecha");
    const status=String(data.status||"").toLowerCase();
    const color=status.includes("cerr")||status.includes("restr")?"#e47b75":status.includes("abier")||status.includes("normal")?"#9bd6b1":"#e6b84b";
    const title=$("port-status");if(title)title.style.color=color;
    const orb=document.querySelector(".status-orb");if(orb)orb.style.background=color;
  }
  function renderOfficialAlerts(data){
    const host=$("official-alerts"),tag=$("official-alert-status");if(!host||!tag)return;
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
      const link=document.createElement("a");link.href=item.url||data.source_url||"#";link.target="_blank";link.rel="noopener";link.textContent="Leer publicación original ↗";
      article.append(title,meta,summary,link);host.append(article);
    });
  }
  async function fetchJson(url){
    const response=await fetch(url,{cache:"no-store"});
    if(!response.ok)throw new Error("HTTP "+response.status);
    return response.json();
  }
  async function refresh(){
    const defaultUrl="https://api.open-meteo.com/v1/forecast?latitude=19.1738&longitude=-96.1342&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility&hourly=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_gusts_10m_max&forecast_days=7&timezone=America%2FMexico_City&wind_speed_unit=kmh";
    try{
      const raw=await fetchJson(config.weatherApiUrl||defaultUrl);
      if(config.weatherApiUrl){
        if(raw?.ok===false) throw new Error(raw.error||"Meteored no devolvió datos");
        if(raw?.hourly && raw?.daily){
          setMeteoredSymbolCatalog(raw.symbols);
          const normalized=fromMeteored(raw.hourly);
          normalized.daily=fromMeteored(raw.daily).daily;
          normalized.updated_at=raw.fetched_at||new Date().toISOString();
          normalized.source="Meteored";
          renderWeather(normalized);
        }else{
          renderWeather(fromMeteored(raw));
        }
      }else{
        renderWeather(fromOpenMeteo(raw));
      }
    }catch(error){
      set("connection-label","ERROR AL CARGAR CLIMA");
      const label=$("connection-label");if(label)label.style.color="#e47b75";
      console.error("Weather API:",error);
    }
    if(config.officialAlertsApiUrl){
      try{renderOfficialAlerts(await fetchJson(config.officialAlertsApiUrl));}
      catch(error){set("official-alert-status","FUENTE NO DISPONIBLE");console.error("Official PC alerts:",error);}
    }
    if(config.portStatusApiUrl){
      try{renderPort(await fetchJson(config.portStatusApiUrl));}
      catch(error){console.error("Port status:",error);}
    }
  }
  function tick(){
    const now=new Date();
    const date=$("date-line");
    const clock=$("veracruz-clock");
    if(date)date.textContent=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",weekday:"long",day:"numeric",month:"long"}).format(now);
    if(clock)clock.textContent=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true}).format(now).replace(/\s+/g," ").trim().toLowerCase();
  }
  tick();setInterval(tick,1000);refresh();setInterval(refresh,10*60*1000);
})();