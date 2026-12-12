(() => {
  "use strict";
  const config = window.CLIMAPUERTO_CONFIG || {};
  // Elevación solar calculada para el recinto portuario de Veracruz (sin depender de is_day del modelo).
  function portSolarElevation(date=new Date()){
    const lat=19.208333, lon=-96.133333, rad=Math.PI/180;
    const dayStart=Date.UTC(date.getUTCFullYear(),0,0);
    const day=Math.floor((Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-dayStart)/86400000);
    const hour=date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
    const gamma=2*Math.PI/365*(day-1+(hour-12)/24);
    const eq=229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
    const decl=0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
    const solarMinutes=((hour*60+eq+4*lon)%1440+1440)%1440;
    const ha=(solarMinutes/4-180)*rad, phi=lat*rad;
    const cosZen=Math.sin(phi)*Math.sin(decl)+Math.cos(phi)*Math.cos(decl)*Math.cos(ha);
    return 90-Math.acos(Math.max(-1,Math.min(1,cosZen)))/rad;
  }
  window.CLIMAPUERTO_SOLAR_ELEVATION=portSolarElevation;
  const isPortDay=(date=new Date())=>portSolarElevation(date)>-0.833;
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\x27/g,"&#39;");
  const set = (id, value) => { const el=$(id); if(el) el.textContent=value ?? "--"; };
  let portLogData={disponible:false,bahiaNorte:[],bahiaSur:[],actualizado:null};
  let portLogLoading=false;
  const PORT_STALE_MS=2*60*60*1000;
  function getBayNavigationStatus(items, type, bay){
    // Un dato viejo nunca se muestra como actual: es mejor "Sin confirmar" que un estado equivocado.
    if(portLogData.stale)return "Sin confirmar";
    // El último movimiento de MEDI-PORT determina el estado; CALT queda como respaldo.
    const eventNorm=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
    const relevant=(items||[]).filter(item=>{
      const event=eventNorm(item.evento);
      return event.includes(type==="minor"?"navegacion menor":"navegacion mayor") &&
        (event.includes("apertura")||event.includes("cierre"));
    });
    // Las fechas de MEDI-PORT/CALT están expresadas en hora local de Veracruz (UTC-6).
    // Compararlas en UTC evita depender de la zona horaria del dispositivo visitante.
    const eventTime=item=>{
      const m=String(item?.fecha||"").match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/);
      if(!m)return 0;
      let year=Number(m[3]);if(year<100)year+=2000;
      const hm=String(item?.hora||"").match(/(\d{1,2}):(\d{2})/);
      return Date.UTC(year,Number(m[2])-1,Number(m[1]),(hm?Number(hm[1]):0)+6,hm?Number(hm[2]):0)||0;
    };
    relevant.sort((a,b)=>eventTime(b)-eventTime(a)||Number(b.folio||0)-Number(a.folio||0));
    const latest=relevant[0];
    const eventMs=latest?eventTime(latest):0;
    const calt=portLogData.calt?.disponible?portLogData.calt?.estados?.[bay]?.[type]:null;
    const caltValue=["Abierto","Cerrado","Parcial"].includes(calt?.estado)?calt.estado:null;
    const caltMs=Date.parse(calt?.actualizado||"")||0;
    // CALT publica el estado operativo vigente. Si su lectura es igual o más reciente
    // que el último movimiento de la bitácora, debe prevalecer sobre el histórico.
    if(caltValue&&caltMs>=eventMs)return caltValue;
    if(latest){
      const event=eventNorm(latest.evento);
      if(event.includes("apertura"))return "Abierto";
      if(event.includes("cierre"))return "Cerrado";
    }
    return caltValue||"Sin dato";
  }
  function renderPortLog(){
    const bays=[{prefix:"north",items:portLogData.bahiaNorte},{prefix:"south",items:portLogData.bahiaSur}];
    for(const bay of bays){
      for(const type of ["minor","major"]){
        const value=getBayNavigationStatus(bay.items,type,bay.prefix==="north"?"north":"south");
        const main=$(bay.prefix+"-"+type+"-status");
        const share=$("share-"+bay.prefix+"-"+type);
        if(main){
          main.className="port-status-value "+(value==="Cerrado"?"is-closed":value==="Abierto"?"is-open":value==="Parcial"?"is-partial":"is-unknown");
          const symbol=value==="Cerrado"?"🔒":value==="Abierto"?"✓":value==="Parcial"?"◐":"—";
          main.innerHTML='<span class="port-status-label">'+value+'</span><span class="port-status-icon" aria-hidden="true">'+symbol+'</span>';
        }
        if(share)share.textContent=value+(value==="Cerrado"?" 🔒":value==="Abierto"?" ✓":value==="Parcial"?" ◐":"");
      }
    }
  }
  async function initPortLog(){
    if(portLogLoading)return;
    portLogLoading=true;
    try{
      let data=null;
      // 1) En vivo (Worker): MEDI-PORT + CALT consultados en el momento.
      if(config.portLiveUrl){
        try{
          const r=await fetch(config.portLiveUrl,{cache:"no-store",signal:AbortSignal.timeout(15000)});
          if(r.ok){const j=await r.json();if(j?.disponible)data=j;}
        }catch(error){console.warn("Estado del puerto en vivo no disponible:",error);}
      }
      // 2) Respaldo: bitacora.json publicado por GitHub Actions.
      if(!data){
        const response=await fetch("https://raw.githubusercontent.com/AngHHdz/consultasclimaver/main/bitacora.json?ts="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw new Error("HTTP "+response.status);
        data=await response.json();
      }
      portLogData={...data,disponible:Boolean(data.disponible)};
      // Antigüedad de la última lectura EXITOSA (no de la última vez que se intentó).
      const ref=Date.parse(data.actualizado||data.consultado||"");
      portLogData.stale=!data.vivo&&(!Number.isFinite(ref)||Date.now()-ref>PORT_STALE_MS);
      const strip=document.querySelector(".port-status-strip");
      if(strip){
        const t=Number.isFinite(ref)?new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",day:"2-digit",month:"2-digit",hour:"numeric",minute:"2-digit",hour12:true}).format(new Date(ref)):"sin fecha";
        strip.title=(data.vivo?"En vivo":portLogData.stale?"Dato desactualizado (sin confirmar)":"Dato de respaldo")+" · última lectura "+t+" (Veracruz)";
      }
    }catch(error){
      console.warn("Bitácora Mediport no disponible:",error);
      // Sin ninguna fuente: no se puede afirmar nada.
      portLogData={...portLogData,disponible:false,stale:true,error:error.message};
    }finally{
      portLogLoading=false;
      renderPortLog();
    }
  }

  const weatherCodes = {0:"Despejado",1:"Principalmente despejado",2:"Nubes y claros",3:"Nublado",45:"Niebla",48:"Niebla",51:"Llovizna ligera",53:"Llovizna",55:"Llovizna intensa",56:"Llovizna helada",57:"Llovizna helada intensa",61:"Lluvia ligera",63:"Lluvia",65:"Lluvia intensa",66:"Lluvia helada",67:"Lluvia helada intensa",71:"Nieve ligera",73:"Nieve",75:"Nieve intensa",77:"Granos de nieve",80:"Chubascos",81:"Chubascos",82:"Chubascos intensos",85:"Chubascos de nieve",86:"Chubascos de nieve intensos",95:"Tormenta eléctrica",96:"Tormenta con granizo",99:"Tormenta intensa con granizo"};
  const num=v=>v==null||v===""?NaN:Number(v);
  const WIND_KMH=30,GUST_KMH=50,COLD_C=18,COLD_FEEL_C=16,COLD_TEMP_LIMIT_C=22,HOT_C=33,HOT_FEEL_C=36,HOT_TEMP_LIMIT_C=30;
  // La temperatura real define la estación térmica; la sensación solo ajusta en condiciones cercanas al umbral.
  function classify(description,{wind=0,gust=0,temp=null,feels=null}={}){
    const text=String(description||"").toLocaleLowerCase("es-MX");
    const t=num(temp),f=num(feels);
    const storm=/torment|eléctric|granizo/.test(text);
    const snow=/nieve|aguanieve/.test(text);
    const rain=storm||snow||/lluv|llovizna|chubasc|precipit/.test(text);
    const fog=/niebla|neblina/.test(text);
    const sky=/parcialmente|nubes y claros|intervalos/.test(text)?"partly":/mayormente|nublado|cubierto|nuboso/.test(text)?"cloudy":"clear";
    const windy=wind>=WIND_KMH||gust>=GUST_KMH;
    // No activar "frío" solo porque la sensación térmica baje si la temperatura ambiente sigue templada.
    const cold=snow||(Number.isFinite(t)&&(t<=COLD_C||(t<=COLD_TEMP_LIMIT_C&&Number.isFinite(f)&&f<=COLD_FEEL_C)));
    // El calor por sensación se considera únicamente si la temperatura real ya es elevada.
    const hot=!cold&&Number.isFinite(t)&&(t>=HOT_C||(t>=HOT_TEMP_LIMIT_C&&Number.isFinite(f)&&f>=HOT_FEEL_C));
    return {storm,snow,rain,fog,sky,windy,cold,hot};
  }
  function weatherImage(description,windKmh=0,isDay=true,gustKmh=0,temp=null,feels=null){
    const c=classify(description,{wind:Number(windKmh)||0,gust:Number(gustKmh)||0,temp,feels});
    const t=String(description||"").toLowerCase();
    const name=/granizo/.test(t)?"14_granizo":c.storm?"09_tormenta":/aguanieve|helada/.test(t)?"13_aguanieve":c.snow?"07_nieve":c.rain?"08_lluvia":c.fog?"16_neblina":
      c.sky==="partly"?(isDay?"06_sol_nubes":"05_luna_nubes"):c.sky==="cloudy"?(/mayormente/.test(t)?"03_nublado":"04_muy_nublado"):c.windy?"19_viento":isDay?"01_sol":"02_luna_estrellas";
    return "ICONS/"+name+".png";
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
  const isRainCode=code=>(code>=51&&code<=67)||(code>=80&&code<=82);
  const isDryCode=code=>code<=3||code===45||code===48;
  const rainByMm=mm=>mm<0.5?"Llovizna":mm<2.5?"Lluvia ligera":mm<7.6?"Lluvia":"Lluvia intensa";
  // Ajusta la condición según precipitación y porcentaje de nubosidad del mismo instante.
  const skyLabel=c=>c<10?"Despejado":c<30?"Principalmente despejado":c<55?"Nubes y claros":c<75?"Parcialmente nublado":c<90?"Mayormente nublado":"Nublado";
  function refine(rawCode,mm,cloud){
    const code=num(rawCode),hasCloud=Number.isFinite(cloud);
    if(isRainCode(code)&&Number.isFinite(mm)&&mm<=0.05&&hasCloud)return skyLabel(cloud);
    if(isDryCode(code)&&Number.isFinite(mm)&&mm>0.05)return rainByMm(mm);
    if(code<=3&&hasCloud)return skyLabel(cloud);
    return describe(rawCode);
  }
  function refineDaily(rawCode,sum,prob){
    const code=num(rawCode);
    if(isRainCode(code)&&Number.isFinite(sum)&&sum<0.1)return "Nublado";
    if(isDryCode(code)&&sum>=1&&prob>=40)return sum<5?"Lluvia ligera":sum<20?"Lluvia":"Lluvia intensa";
    return describe(rawCode);
  }
  function describeObserved(current){
    const mm=Number.isFinite(num(current.precipitation))?num(current.precipitation):num(current.rain)+num(current.showers);
    return refine(current.weather_code,mm,num(current.cloud_cover));
  }
  function toSpanishCondition(value){const text=String(value||"Condición variable").trim();return text.charAt(0).toLocaleUpperCase("es-MX")+text.slice(1);}
  function fromOpenMeteo(raw){
    const c=raw.current||{},h=raw.hourly||{},d=raw.daily||{};
    const hourly=(h.time||[]).map((time,i)=>({
      timestamp:time,
      time_label:new Date(time).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"}),
      temperature_c:h.temperature_2m?.[i],
      feels_like_c:h.apparent_temperature?.[i],
      humidity:h.relative_humidity_2m?.[i],
      precipitation_probability:h.precipitation_probability?.[i],
      visibility_km:h.visibility?.[i]==null?null:h.visibility[i]/1000,
      wind_direction:direction(h.wind_direction_10m?.[i]),
      wind_kmh:h.wind_speed_10m?.[i],
      gust_kmh:h.wind_gusts_10m?.[i],
      is_day:h.is_day?.[i]??1,
      precipitation_mm:h.precipitation?.[i],
      description:refine(h.weather_code?.[i],num(h.precipitation?.[i]),num(h.cloud_cover?.[i]))
    })).filter(item=>String(item.timestamp).slice(0,13)>=String(c.time||"").slice(0,13));
    const daily=(d.time||[]).map((date,i)=>({
      date,
      day:new Date(date+"T12:00:00").toLocaleDateString("es-MX",{weekday:"short",day:"numeric"}),
      max_c:d.temperature_2m_max?.[i],
      min_c:d.temperature_2m_min?.[i],
      max_wind_kmh:d.wind_speed_10m_max?.[i],
      max_gust_kmh:d.wind_gusts_10m_max?.[i],
      precipitation_sum:d.precipitation_sum?.[i],
      precipitation_probability:d.precipitation_probability_max?.[i],
      description:refineDaily(d.weather_code?.[i],num(d.precipitation_sum?.[i]),num(d.precipitation_probability_max?.[i]))
    }));
    const nearestIndex=(h.time||[]).findIndex(t=>t>=c.time);
    const hi=nearestIndex>=0?nearestIndex:0;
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
      visibility_km:h.visibility?.[hi]==null?null:h.visibility[hi]/1000,
      precipitation_mm:c.precipitation,
      precipitation_probability:h.precipitation_probability?.[hi],
      description:describeObserved(c),
      weather_code:c.weather_code,
      cloud_cover:c.cloud_cover,
      rain_mm:c.rain,
      showers_mm:c.showers
    };
    return {current,hourly,daily,updated_at:new Date().toISOString(),observation_at:c.time||null,source:"Open-Meteo",rawHourly:h};
  }
  function applyWeatherTheme(current, description) {
    const board=$("weather-board");
    if(!board)return;
    // Paleta del cielo: el cambio día→noche ocurre con el sol 6° bajo el horizonte, cuando la capa de
    // oscuridad gradual (cielo.js) ya es casi total, para que no se note el salto.
    const isDay=((window.CLIMAPUERTO_SOLAR_ELEVATION||portSolarElevation)())>-6;
    const wind=Number(current.wind_kmh??current.wind_speed)||0;
    const gust=Number(current.gust_kmh??current.wind_gust)||0;
    const dir=String(current.wind_direction||"").trim().toUpperCase();
    const northerly=/^(N|NNE|NNO|NNW|NE|NO|NW|NORTE|NORESTE|NOROESTE)$/.test(dir);
    const c=classify(description,{wind,gust,temp:current.temperature_c??current.temperature,feels:current.feels_like_c??current.feels_like});
    const n=isDay?"day":"night";
    // Base (cielo/precipitación) + modificadores combinables: viento, frío, calor.
    let theme;
    if(c.storm)theme="storm-"+n;
    else if(c.rain)theme="rain-"+n;
    else if(c.fog)theme="fog-"+n;
    else if(c.sky==="cloudy")theme="cloudy-"+n;
    else if(c.sky==="partly")theme=isDay?"partly-cloudy-day":"cloudy-night";
    else theme="clear-"+n;
    const windLevel=!c.windy?0:((northerly&&(wind>=39||gust>=55))||wind>=45||gust>=70)?2:1;
    const hotVisible=c.hot&&isDay&&!c.rain&&!c.fog&&c.sky!=="cloudy";
    for(const el of [board,document.body]){
      el.dataset.weather=theme;
      if(windLevel)el.dataset.wind=windLevel;else delete el.dataset.wind;
      if(c.cold)el.dataset.cold="1";else delete el.dataset.cold;
      if(hotVisible)el.dataset.hot="1";else delete el.dataset.hot;
    }
    // La fotografía base del puerto es única; el ambiente cambia con filtros CSS
    // para mantener continuidad visual y evitar descargas externas variables.
    const photo="url(\"FONDO.png?v=weather-background-20261125\")";
    document.documentElement.style.setProperty("--weather-photo",photo);
    board.style.setProperty("--weather-photo",photo);
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.content=theme.includes("night")?"#091525":theme.includes("storm")?"#101b2a":theme.includes("rain")?"#1b2a3b":"#203d53";
  }

  function renderWeather(data){
    const current=data.current||data;
    const description=toSpanishCondition(current.description||current.condition||current.weather_description||"Condición no especificada");
    const wind=current.wind_kmh??current.wind_speed;
    const isDay=isPortDay();
    const temp=current.temperature_c??current.temperature;
    const tEl=$("temperature");if(tEl)tEl.innerHTML=(temp==null?"--":Math.round(Number(temp)))+"<sup>°C</sup>";
    const today=(data.daily||[])[0]||{};
    set("hl","Máx "+fmtTemp(today.max_c??today.max)+" · Mín "+fmtTemp(today.min_c??today.min));
    set("condition",description);
    set("feels","Sensación térmica: "+fmtTemp(current.feels_like_c??current.feels_like));
    renderGustNotice(data.hourly||[]);
    const timeFmt=value=>value?new Date(value).toLocaleString("es-MX",{timeZone:"America/Mexico_City",dateStyle:"short",timeStyle:"medium"}):"Sin dato";
    set("weather-fetched","Consulta realizada: "+timeFmt(data.updated_at));
    set("weather-observed","Observación meteorológica: "+timeFmt(data.observation_at||current.time));
    set("share-temp-value",fmtTemp(temp,""));
    set("share-title",description);
    set("share-feels","Sensación térmica: "+fmtTemp(current.feels_like_c??current.feels_like));
    set("share-range","Máx. "+fmtTemp(today.max_c??today.max)+" · Mín. "+fmtTemp(today.min_c??today.min));
    set("share-wind",fmtWind(wind));
    set("share-direction","Dirección "+(current.wind_direction||direction(current.wind_direction_deg)));
    set("share-humidity",fmt(current.humidity,"%"));
    const gustLast=fmtWind(current.gust_kmh??current.wind_gust);
    const gustMaxToday=fmtWind(today.max_gust_kmh??current.gust_kmh??current.wind_gust);
    set("share-gust",gustMaxToday);
    set("share-gust-last",gustLast);
    set("share-date",new Date().toLocaleDateString("es-MX",{timeZone:"America/Mexico_City",weekday:"long",day:"numeric",month:"long",year:"numeric"}));
    set("share-fetched","Consulta realizada: "+timeFmt(data.updated_at));
    set("share-observed","Observación meteorológica: "+timeFmt(data.observation_at||current.time));
    set("wind",fmtWind(wind));
    set("wind-dir",current.wind_direction||direction(current.wind_direction_deg));
    set("gust",fmtWind(current.gust_kmh??current.wind_gust));
    set("gust-inline",gustMaxToday);
    set("gust-last",gustLast);
    set("humidity",fmt(current.humidity,"%"));
    set("pressure",fmt(current.pressure_hpa??current.pressure," hPa"));
    set("visibility",fmt(current.visibility_km??current.visibility," km"));
    set("rain",current.precipitation_probability!=null?current.precipitation_probability+"%":fmt(current.precipitation_mm," mm"));
    window.__CLIMAPUERTO_LAST_WEATHER={current,description};
    renderSun();
    window.__CLIMAPUERTO_SHARE={data,current,description,today};
    applyWeatherTheme(current,description);
    const hero=$("weather-image");
    if(hero){const next=weatherImage(description,Number(wind)||0,isDay,Number(current.gust_kmh??current.wind_gust)||0,current.temperature_c??current.temperature,current.feels_like_c??current.feels_like);hero.alt=description;if(hero.dataset.k!==next){hero.dataset.k=next;hero.classList.remove("pop");void hero.offsetWidth;hero.classList.add("pop");}hero.src=next;hero.onerror=()=>{hero.onerror=null;hero.src="CLIMA/NUBES%20Y%20CLAROS.png";};}
    const shareMascot=$("share-mascot");
    if(shareMascot&&hero)shareMascot.src=hero.src;
    renderHourlyGusts(data.hourly||[]);
    renderDaily(data.daily||[],temp,data.hourly||[]);
    set("connection-label","EN LÍNEA · OPEN-METEO");
    const label=$("connection-label");if(label)label.style.color="#9bd6b1";
  }
  const WET=/lluv|llovizna|chubasc|torment|aguanieve|nieve/;
  // Alinea los iconos horarios con el amanecer y atardecer calculados para el puerto.
  function hourIsDay(item){
    const raw=String(item.timestamp||"");
    const d=new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)?raw:raw+"-06:00");
    return Number.isNaN(d.getTime())?item.is_day!==0:isPortDay(d);
  }
  function hourText(item){
    const m=String(item.timestamp||"").match(/T(\d{2}):/);
    if(m){const h=Number(m[1]);return (h%12||12)+(h<12?"a.m.":"p.m.");}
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
  function renderHourlyGusts(items){
    const host=$("hourly-gust-chart"),status=$("hourly-gust-summary");
    if(!host)return;
    const list=(items||[]).slice(0,24).filter(item=>Number.isFinite(Number(item.gust_kmh??item.wind_gust)));
    if(!list.length){host.innerHTML='<div class="empty-state">Pronóstico de rachas no disponible.</div>';if(status)status.textContent="Sin datos horarios";return;}
    const values=list.map(item=>Number(item.gust_kmh??item.wind_gust)),peak=Math.max(...values),peakIndex=values.indexOf(peak);
    const color=value=>value>=50?"#ef7b72":value>=30?"#f0c04a":"#7fd1a0";
    const hour=item=>{const match=String(item.timestamp||"").match(/T(\d{2}):/);return match?match[1]:String(item.time_label||"--").slice(0,2);};
    if(status)status.textContent="Máxima prevista: "+fmtWind(peak)+" · "+hour(list[peakIndex])+":00 h";
    const scale=Math.max(40,Math.ceil(peak/10)*10);
    host.innerHTML=list.map((item,i)=>{const value=values[i],height=Math.max(5,value/scale*100),label=hour(item);return '<div class="gust-hour" title="'+label+':00 · '+Math.round(value)+' km/h"><span class="gust-hour-value">'+Math.round(value)+'</span><div class="gust-hour-track"><i style="height:'+height+'%;background:'+color(value)+'"></i></div><span class="gust-hour-label">'+label+'</span></div>';}).join("");
  }
  function renderDaily(items,nowTemp,hours){
    const host=$("daily"),panel=$("wx-hours");if(!host||!panel)return;
    const list=(items||[]).slice(0,7);
    host.innerHTML=list.map((d,i)=>{
      const desc=d.description||"Condición variable";
      return '<button type="button" data-date="'+esc(d.date)+'" title="'+esc(desc)+'"><img src="'+weatherImage(desc)+'" alt="'+esc(desc)+'"><b>'+fmtTemp(d.max_c)+' <i>'+fmtTemp(d.min_c)+'</i></b><span>'+(i?esc(d.day):"Hoy")+'</span><small class="'+(d.max_gust_kmh>=50?"r":d.max_gust_kmh>=30?"y":"")+'">Rachas '+fmtWind(d.max_gust_kmh)+'</small></button>';
    }).join("");
    const show=()=>{
      const date=host.dataset.sel||"";
      host.querySelectorAll("button").forEach(b=>b.setAttribute("aria-expanded",String(b.dataset.date===date)));
      const rows=(hours||[]).filter(x=>String(x.timestamp).slice(0,10)===date);
      panel.hidden=!rows.length;
      panel.innerHTML=rows.map(x=>'<div><span>'+hourText(x)+'</span><img src="'+weatherImage(x.description,x.wind_kmh,hourIsDay(x),x.gust_kmh,x.temperature_c,x.feels_like_c)+'" alt="'+esc(x.description)+'"><b>'+fmtTemp(x.temperature_c)+'</b><small>Viento '+fmtWind(x.wind_kmh)+'</small><small>Rachas '+fmtWind(x.gust_kmh)+'</small></div>').join("");
    };
    host.onclick=e=>{const b=e.target.closest("button");if(!b)return;host.dataset.sel=host.dataset.sel===b.dataset.date?"":b.dataset.date;show();};
    show();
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
    const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error("HTTP "+response.status);
    return response.json();
  }
  const WEATHER_CACHE_KEY="climapuerto-weather-cache-v1";
  async function fetchWeatherResilient(url){
    let lastError;
    const retryDelays=[1000,2200,4000];
    for(let attempt=0;attempt<4;attempt++){
      try{
        const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(20000)});
        if(!response.ok)throw new Error("Open-Meteo HTTP "+response.status);
        const data=await response.json();
        if(data?.error)throw new Error(data.reason||"Open-Meteo devolvió un error");
        if(!data?.current||!data?.hourly||!data?.daily)throw new Error("Respuesta incompleta de Open-Meteo.");
        const savedAt=Date.now();
        try{localStorage.setItem(WEATHER_CACHE_KEY,JSON.stringify({savedAt,data,source:"Open-Meteo"}));}catch(storageError){}
        return {data,stale:false,savedAt,source:"Open-Meteo"};
      }catch(error){
        lastError=error;
        // 503/429 indican saturación o límite del proveedor: activar respaldo sin esperar todos los reintentos.
        if(/HTTP 503|HTTP 429|overloaded|service unavailable/i.test(String(error)))break;
        if(attempt<retryDelays.length)await new Promise(resolve=>setTimeout(resolve,retryDelays[attempt]));
      }
    }
    // Fuente secundaria: Worker privado de Cloudflare. Centraliza la cuota y comparte caché entre visitantes.
    try{
      const backupResponse=await fetch("https://climapuerto-weather-fallback.angel-hernandezzh.workers.dev/api/weather",{cache:"no-store",signal:AbortSignal.timeout(15000)});
      const backupPayload=await backupResponse.json();
      if(!backupResponse.ok||backupPayload?.error)throw new Error(backupPayload?.reason||"Tomorrow.io HTTP "+backupResponse.status);
      const meta=backupPayload._meta||{};
      const data={...backupPayload};delete data._meta;
      const savedAt=Number(meta.savedAt)||Date.now();
      try{localStorage.setItem(WEATHER_CACHE_KEY,JSON.stringify({savedAt,data,source:"Tomorrow.io"}));}catch(storageError){}
      return {data,stale:Boolean(meta.stale),savedAt,source:"Tomorrow.io",error:lastError};
    }catch(backupError){
      lastError=new Error("Open-Meteo: "+String(lastError||"sin respuesta")+" | Tomorrow.io: "+String(backupError));
    }
    try{
      const cached=JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY)||"null");
      const age=Date.now()-Number(cached?.savedAt||0);
      if(cached?.data?.current&&cached?.data?.hourly&&cached?.data?.daily&&age>=0&&age<=6*60*60*1000){
        return {data:cached.data,stale:true,savedAt:cached.savedAt,source:cached.source||"Open-Meteo",error:lastError};
      }
    }catch(storageError){}
    throw lastError||new Error("No fue posible consultar ninguna fuente meteorológica.");
  }
  async function refresh(){
    try{
      if(!config.weatherApiUrl) throw new Error("No está configurada la URL de Open-Meteo.");
      const result=await fetchWeatherResilient(config.weatherApiUrl);
      renderWeather(fromOpenMeteo(result.data));
      const label=$("connection-label");
      if(result.source==="Tomorrow.io"){
        const ageMinutes=Math.max(1,Math.round((Date.now()-result.savedAt)/60000));
        set("connection-label",result.stale?"RESPALDO · TOMORROW.IO · "+ageMinutes+" min":"EN LÍNEA · TOMORROW.IO");
        if(label)label.style.color="#4d9db8";
      }else if(result.stale){
        const ageMinutes=Math.max(1,Math.round((Date.now()-result.savedAt)/60000));
        set("connection-label","DATOS ANTERIORES · "+ageMinutes+" min");
        if(label)label.style.color="#b87935";
        console.warn("Las fuentes meteorológicas no respondieron; se muestran datos guardados de hace "+ageMinutes+" minutos.",result.error);
      }
    }catch(error){
      set("connection-label","ERROR AL CARGAR CLIMA");
      const label=$("connection-label");if(label)label.style.color="#e47b75";
      console.error("Open-Meteo:",error);
    }
    if(config.officialAlertsApiUrl&&$("official-alerts")){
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
    const localDate=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(now);
    if(date)date.textContent=localDate;
    if(clock)clock.textContent=new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true}).format(now).replace(/\s+/g," ").trim().toLowerCase();
    const clockDate=$("veracruz-date");if(clockDate)clockDate.textContent=localDate;
  }

  function initMobileMapLoading(){
    const frame=document.querySelector(".wind-map-preview iframe[data-src]");
    if(!frame)return;
    if(!window.matchMedia("(max-width: 680px)").matches){
      const load=()=>{if(!frame.hasAttribute("src"))frame.setAttribute("src",frame.dataset.src);};
      if("IntersectionObserver" in window){
        const observer=new IntersectionObserver(entries=>{
          if(entries.some(entry=>entry.isIntersecting)){load();observer.disconnect();}
        },{rootMargin:"180px"});
        observer.observe(frame);
      }else load();
    }
  }

  const hm=d=>d?d.toLocaleTimeString("es-MX",{timeZone:"America/Mexico_City",hour:"2-digit",minute:"2-digit",hour12:false}):"--";
  function sunTimes(){
    const ymd=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date());
    const start=Date.parse(ymd+"T00:00:00-06:00");let up,down,prev=isPortDay(new Date(start));
    for(let m=1;m<1440;m++){const d=new Date(start+m*60000),day=isPortDay(d);if(day&&!prev)up=d;if(!day&&prev)down=d;prev=day;}
    return {up,down};
  }
  function renderSun(){const s=sunTimes();set("sunrise",hm(s.up));set("sunset",hm(s.down));}
  const loadImg=src=>new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=src;});
  async function drawShare(){
    const cv=$("share-canvas"),s=window.__CLIMAPUERTO_SHARE;if(!cv)return false;
    const x=cv.getContext("2d"),W=1200,H=900;
    const text=(v,px,py,size,align="left",weight=600,color="#fff")=>{x.font=weight+" "+size+"px Manrope,Arial,sans-serif";x.textAlign=align;x.fillStyle=color;x.fillText(v,px,py);};
    const img=(i,px,py,w)=>{if(i){const r=i.naturalHeight/i.naturalWidth;x.drawImage(i,px,py+(w-w*r)/2,w,w*r);}};
    x.clearRect(0,0,W,H);
    if(!s){x.fillStyle="#1d5f93";x.fillRect(0,0,W,H);text("Sin datos del clima todavía",W/2,H/2,36,"center");return false;}
    await document.fonts.ready;
    const {data,current:c,description,today}=s,days=(data.daily||[]).slice(0,7),day=isPortDay();
    const icon=weatherImage(description,c.wind_kmh,day,c.gust_kmh,c.temperature_c,c.feels_like_c);
    const [bg,pin,main,...icons]=await Promise.all(["FONDO.png","ICONS/Ubicacion.png",icon,...days.map(d=>weatherImage(d.description))].map(loadImg));
    if(bg){const k=Math.max(W/bg.naturalWidth,H/bg.naturalHeight);x.drawImage(bg,(W-bg.naturalWidth*k)/2,(H-bg.naturalHeight*k)/2,bg.naturalWidth*k,bg.naturalHeight*k);}
    x.fillStyle=day?"rgba(12,92,140,.72)":"rgba(6,17,40,.82)";x.fillRect(0,0,W,H);
    img(pin,40,32,56);text("Veracruz",108,75,46,"left",800);
    text(new Date().toLocaleDateString("es-MX",{timeZone:"America/Mexico_City",weekday:"long",day:"numeric",month:"long",year:"numeric"}),40,140,24);
    text("Hora local "+($("veracruz-clock")?.textContent||""),40,176,22);
    text(fmtTemp(c.temperature_c),40,340,140,"left",700);
    text("Sensación "+fmtTemp(c.feels_like_c),40,395,28);
    text("Máx "+fmtTemp(today.max_c)+" · Mín "+fmtTemp(today.min_c),40,437,26);
    img(main,440,60,320);text(description,600,437,34,"center",700);
    const sun=sunTimes();
    [["Amanecer",hm(sun.up)],["Atardecer",hm(sun.down)],["Humedad",fmt(c.humidity,"%")],["Viento",fmtWind(c.wind_kmh)],["Dirección",c.wind_direction],["Rachas ahora",fmtWind(c.gust_kmh)],["Racha máx. hoy",fmtWind(today.max_gust_kmh)],["Presión",fmt(c.pressure_hpa," hPa")]]
      .forEach(([k,v],i)=>{const y=80+i*50;text(k,850,y,22,"left",500);text(v,1160,y,24,"right",800);});
    x.fillStyle="rgba(255,255,255,.15)";x.fillRect(30,480,1140,260);
    const step=1140/(days.length||1);
    days.forEach((d,i)=>{const m=30+step*(i+.5);img(icons[i],m-48,495,96);text(fmtTemp(d.max_c)+" / "+fmtTemp(d.min_c),m,630,24,"center",800);text(i?d.day:"Hoy",m,668,22,"center");text("Rachas "+fmtWind(d.max_gust_kmh),m,710,17,"center",500);});
    [["Bahía Norte",portLogData.bahiaNorte,"north"],["Bahía Sur",portLogData.bahiaSur,"south"]].forEach(([n,items,k],i)=>{
      text(n+"  ·  Menor: "+getBayNavigationStatus(items,"minor",k)+"  ·  Mayor: "+getBayNavigationStatus(items,"major",k),40,790+i*36,24);});
    text("Observación: "+String(data.observation_at||"--").replace("T"," ")+" · Fuente: "+(data.source||"Open-Meteo")+" / MEDI-PORT",40,875,18,"left",500);
    return true;
  }
  function initShareWeather(){
    const modal=$("share-weather-modal"),open=$("open-share-weather"),close=$("close-share-weather"),download=$("download-share-png");
    if(!modal||!open)return;
    const hide=()=>{modal.hidden=true;document.body.classList.remove("share-modal-open");open.focus();};
    open.addEventListener("click",()=>{modal.hidden=false;document.body.classList.add("share-modal-open");close?.focus();drawShare();});
    close?.addEventListener("click",hide);
    modal.querySelectorAll("[data-close-share]").forEach(el=>el.addEventListener("click",hide));
    download?.addEventListener("click",async()=>{
      if(!await drawShare())return;
      $("share-canvas").toBlob(blob=>{
        if(!blob)return;
        const url=URL.createObjectURL(blob),link=document.createElement("a");
        link.href=url;link.download="CLIMAPUERTO-resumen-"+new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City"}).format(new Date())+".png";
        link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
      },"image/png");
    });
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)hide();});
  }

  initShareWeather();
  // Recalcula el tema cada minuto para que amanecer/atardecer no dependan del ciclo de actualización meteorológica.
  const reapplyTheme=()=>{const last=window.__CLIMAPUERTO_LAST_WEATHER;if(last)applyWeatherTheme(last.current,last.description);};
  setInterval(reapplyTheme,60*1000);
  window.addEventListener("climapuerto:sky",reapplyTheme);
  initPortLog();
  setInterval(initPortLog,10*60*1000);
  initMobileMapLoading();
  tick();setInterval(tick,1000);refresh();setInterval(refresh,5*60*1000);
  // Al volver a la pestaña, solicita datos recientes si han pasado más de 2 minutos.
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
})();