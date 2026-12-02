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
    const img=f=>"CLIMA/"+encodeURIComponent(f);
    if(!isDay){
      if(c.storm)return "CLIMA/04_tormenta_nocturna.png";
      if(c.rain)return "CLIMA/03_lluvia_nocturna.png";
      if(c.fog)return "CLIMA/06_niebla_nocturna.png";
      if(c.cold)return "CLIMA/05_madrugada_fria.png";
      if(c.sky!=="clear")return "CLIMA/02_nubes_y_claros_nocturno.png";
      return "CLIMA/01_noche_despejada.png";
    }
    if(c.storm)return img("LLUVIA CON TORMENTA ELECTRICA.png");
    if(c.snow)return img("FRIO.png");
    if(c.rain)return img(c.windy?"AIRE Y LLUVIA.png":"LLUVIA.png");
    if(c.fog)return img(c.windy?"NUBLADO CON AIRE.png":"NUBLADO.png");
    if(c.cold)return img("FRIO.png");
    if(c.sky==="cloudy")return img(c.windy?"NUBLADO CON AIRE.png":"NUBLADO.png");
    if(c.windy)return img("SOLEADO CON AIRE.png");
    if(c.hot)return img("CALOR.png");
    return img(c.sky==="partly"?"NUBES Y CLAROS.png":"SOLEADO.png");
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
    set("wind-dir","Dirección "+(current.wind_direction||direction(current.wind_direction_deg)));
    set("gust",fmtWind(current.gust_kmh??current.wind_gust));
    set("gust-inline",gustMaxToday);
    set("gust-last",gustLast);
    set("humidity",fmt(current.humidity,"%"));
    set("pressure",fmt(current.pressure_hpa??current.pressure," hPa"));
    set("visibility",fmt(current.visibility_km??current.visibility," km"));
    set("rain",current.precipitation_probability!=null?current.precipitation_probability+"%":fmt(current.precipitation_mm," mm"));
    window.__CLIMAPUERTO_LAST_WEATHER={current,description};
    applyWeatherTheme(current,description);
    const hero=$("weather-image");
    if(hero){const next=weatherImage(description,Number(wind)||0,isDay,Number(current.gust_kmh??current.wind_gust)||0,current.temperature_c??current.temperature,current.feels_like_c??current.feels_like);hero.alt=description;if(hero.dataset.k!==next){hero.dataset.k=next;hero.classList.remove("pop");void hero.offsetWidth;hero.classList.add("pop");}hero.src=next;hero.onerror=()=>{hero.onerror=null;hero.src="CLIMA/NUBES%20Y%20CLAROS.png";};}
    const shareMascot=$("share-mascot");
    if(shareMascot&&hero)shareMascot.src=hero.src;
    renderHourly(data.hourly||[]);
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
  function renderHourly(items){
    const host=$("hourly");if(!host)return;
    if(!items.length){host.innerHTML='<div class="empty-state">Pronóstico horario no disponible.</div>';return;}
    host.innerHTML=items.slice(0,12).map((item,i)=>{
      const desc=toSpanishCondition(item.description||item.condition||"");
      const icon=weatherImage(desc,Number(item.wind_kmh)||0,hourIsDay(item),Number(item.gust_kmh??item.wind_gust)||0,item.temperature_c,item.feels_like_c);
      const label=i===0?"Ahora":hourText(item);
      return '<div class="hour-card'+(i===0?' is-now':'')+'"><span>'+label+'</span><img src="'+icon+'" alt="" title="'+desc+'" loading="lazy"><b>'+fmtTemp(item.temperature_c??item.temperature)+'</b><small>'+fmtWind(item.wind_kmh,"")+'<em> km/h</em></small></div>';
    }).join("");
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
  function renderDaily(items,nowTemp,hourlyItems){
    const host=$("daily");if(!host)return;
    const list=(items||[]).slice(0,7),hours=hourlyItems||[];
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
      const parts=String(item.day||item.date||"Día").replace(/[.,]/g,"").split(/\\s+/);
      const name=i===0?"Hoy":parts[0].charAt(0).toUpperCase()+parts[0].slice(1),dn=i===0?"":(parts[1]||"");
      const wind=Number(item.max_wind_kmh??item.wind_kmh),gust=Number(item.max_gust_kmh??item.gust_kmh);
      const windLabel=Number.isFinite(wind)&&wind>0?'Viento máx. '+fmtWind(wind):'',gustLabel=Number.isFinite(gust)&&gust>0?'Rachas máx. '+fmtWind(gust):'';
      const windInfo=windLabel||gustLabel?'<small class="day-wind-info">'+[windLabel,gustLabel].filter(Boolean).join(' · ')+'</small>':'';
      const date=String(item.date||""),dayHours=date?hours.filter(hour=>String(hour.timestamp||"").slice(0,10)===date):[];
      const expandable=i>0&&dayHours.length>0;
      const hourMarkup=dayHours.map(hour=>{
        const hourDesc=toSpanishCondition(hour.description||"Condición variable");
        const icon=weatherImage(hourDesc,Number(hour.wind_kmh)||0,hourIsDay(hour),Number(hour.gust_kmh)||0,hour.temperature_c,hour.feels_like_c);
        const rain=Number(hour.precipitation_probability);
        return '<div class="day-hour-card"><span class="day-hour-time">'+hourText(hour)+'</span><img src="'+icon+'" alt="" loading="lazy"><b>'+fmtTemp(hour.temperature_c)+'</b><small>Viento '+fmtWind(hour.wind_kmh)+' · Rachas '+fmtWind(hour.gust_kmh)+'</small>'+(Number.isFinite(rain)?'<small>Prob. lluvia '+Math.round(rain)+'%</small>':'')+'</div>';
      }).join("");
      const row='<div class="day-row'+(expandable?' is-expandable':'')+'"'+(expandable?' role="button" tabindex="0" aria-expanded="false" aria-controls="daily-hours-'+i+'" title="Mostrar pronóstico por hora"':'')+'><b class="d">'+name+(dn?'<small>'+dn+'</small>':'')+'</b><img src="'+weatherImage(desc,Number(item.max_wind_kmh??0),item.is_day!==false,Number(item.max_gust_kmh??0),mx,mx)+'" alt="" title="'+desc+'" loading="lazy"><span class="lo">'+fmtTemp(mn)+'</span><div class="range"><i style="left:'+left.toFixed(1)+'%;width:'+width.toFixed(1)+'%"></i>'+dot+'</div><span class="hi">'+fmtTemp(mx)+'</span>'+windInfo+(expandable?'<span class="day-expand-indicator" aria-hidden="true">⌄</span>':'')+'</div>';
      return '<section class="day-forecast-item'+(expandable?' can-expand':'')+'">'+row+(expandable?'<div class="day-hourly-panel" id="daily-hours-'+i+'" hidden><div class="day-hourly-heading">Pronóstico por hora · '+esc(item.day||date)+'</div><div class="day-hourly-grid">'+hourMarkup+'</div></div>':'')+'</section>';
    }).join("");
    if(!host.dataset.expandBound){
      const toggle=row=>{
        if(!row||!row.classList.contains("is-expandable"))return;
        const panel=$(row.getAttribute("aria-controls"));if(!panel)return;
        const open=row.getAttribute("aria-expanded")==="true";
        row.setAttribute("aria-expanded",String(!open));panel.hidden=open;
        row.closest(".day-forecast-item")?.classList.toggle("is-open",!open);
      };
      host.addEventListener("click",event=>toggle(event.target.closest(".day-row.is-expandable")));
      host.addEventListener("keydown",event=>{
        const row=event.target.closest(".day-row.is-expandable");
        if(row&&(event.key==="Enter"||event.key===" ")){event.preventDefault();toggle(row);}
      });
      host.dataset.expandBound="1";
    }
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
  const marineDirection=degrees=>{
    if(!Number.isFinite(Number(degrees)))return "--";
    const names=["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSO","SO","OSO","O","ONO","NO","NNO"];
    return names[Math.round(Number(degrees)/22.5)%16]+" · "+Math.round(Number(degrees))+"°";
  };
  function seaState(height){
    const h=Number(height);
    if(!Number.isFinite(h))return "Sin dato";
    if(h<0.1)return "Mar llana";
    if(h<0.5)return "Mar rizada";
    if(h<1.25)return "Marejadilla";
    if(h<2.5)return "Marejada";
    if(h<4)return "Fuerte marejada";
    if(h<6)return "Mar gruesa";
    if(h<9)return "Mar muy gruesa";
    return "Mar arbolada";
  }
  function renderMarine(data){
    const c=data.current||{},h=data.hourly||{},times=h.time||[];
    const wave=Number(c.wave_height),swell=Number(c.swell_wave_height),period=Number(c.wave_period),dir=Number(c.wave_direction);
    set("marine-wave",Number.isFinite(wave)?wave.toFixed(1)+" m":"-- m");
    set("marine-swell",Number.isFinite(swell)?swell.toFixed(1)+" m":"-- m");
    set("marine-direction",marineDirection(dir));
    set("marine-period",Number.isFinite(period)?period.toFixed(0)+" s":"-- s");
    set("marine-state",seaState(wave));
    const stamp=c.time?new Date(c.time).toLocaleTimeString("es-MX",{timeZone:"America/Mexico_City",hour:"2-digit",minute:"2-digit"}):"";
    set("marine-updated",stamp?"Actualizado: "+stamp+" · Veracruz":"Datos marinos actualizados");
    const host=$("marine-hourly");
    if(host){
      let start=times.findIndex(t=>t>=String(c.time||"").slice(0,13));
      if(start<0)start=0;
      const indices=Array.from({length:6},(_,i)=>start+i).filter(i=>i<times.length);
      host.innerHTML=indices.map(i=>{
        const v=Number(h.wave_height?.[i]),t=new Date(times[i]).toLocaleTimeString("es-MX",{timeZone:"America/Mexico_City",hour:"numeric"});
        return '<div><small>'+t+'</small><b>'+(Number.isFinite(v)?v.toFixed(1)+' m':'--')+'</b></div>';
      }).join("");
    }
  }
  async function refreshMarine(){
    if(!config.marineApiUrl)return;
    try{
      const data=await fetchJson(config.marineApiUrl);
      if(data?.error)throw new Error(data.reason||"Marine API devolvió un error");
      if(!data?.current||!data?.hourly)throw new Error("Respuesta marina incompleta");
      renderMarine(data);
    }catch(error){
      set("marine-state","No disponible");
      set("marine-updated","No se pudieron consultar los datos marinos");
      console.warn("Open-Meteo Marine:",error);
    }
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

  function initShareWeather(){
    const modal=$("share-weather-modal"),open=$("open-share-weather"),close=$("close-share-weather"),download=$("download-share-png");
    if(!modal||!open)return;
    const hide=()=>{modal.hidden=true;document.body.classList.remove("share-modal-open");open.focus();};
    open.addEventListener("click",()=>{modal.hidden=false;document.body.classList.add("share-modal-open");close?.focus();});
    close?.addEventListener("click",hide);
    modal.querySelectorAll("[data-close-share]").forEach(el=>el.addEventListener("click",hide));

    download?.addEventListener("click",async()=>{
      const button=download;
      const original=button.textContent;
      button.disabled=true;button.textContent="Generando PNG…";
      try{
        await document.fonts.ready;
        const W=720,H=680,canvas=document.createElement("canvas");
        canvas.width=W;canvas.height=H;
        const ctx=canvas.getContext("2d");
        const round=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);};
        const text=(value,x,y,size,color="#fff",weight=500,font="Manrope,Arial,sans-serif",align="left")=>{
          ctx.fillStyle=color;ctx.font=weight+" "+size+"px "+font;ctx.textAlign=align;ctx.fillText(value||"--",x,y);
        };
        ctx.save();round(0,0,W,H,24);ctx.clip();
        const bg=ctx.createLinearGradient(0,0,W,H);
        bg.addColorStop(0,"#ffffff");bg.addColorStop(.52,"#f0f7f7");bg.addColorStop(1,"#e8f1f2");
        ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
        const glow=ctx.createRadialGradient(545,65,8,545,65,390);
        glow.addColorStop(0,"rgba(169,218,222,.34)");glow.addColorStop(1,"rgba(169,218,222,0)");
        ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
        const shade=ctx.createLinearGradient(0,0,0,H);
        shade.addColorStop(0,"rgba(255,255,255,0)");shade.addColorStop(1,"rgba(91,125,139,.05)");
        ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
        ctx.restore();
        ctx.strokeStyle="rgba(190,213,220,.9)";ctx.lineWidth=1;round(.5,.5,W-1,H-1,24);ctx.stroke();

        text("CLIMAPUERTO",40,50,14,"#29485a",800);
        text("⌖ Veracruz, Veracruz, México · Puerto de Veracruz",40,77,12,"#607987",600);
        const date=$("share-date")?.textContent||"";
        text(date,W-40,42,11,"#607987",700,"Manrope,Arial,sans-serif","right");
        text("Hora local · "+($("veracruz-clock")?.textContent||"--"),W-40,62,10,"#718894",600,"Manrope,Arial,sans-serif","right");

        const temp=($("share-temp-value")?.textContent||"--").trim();
        text(temp,40,210,126,"#29485a",700,'"Barlow Condensed", "Arial Narrow", Arial');
        const tempWidth=ctx.measureText(temp).width;
        text("°C",40+tempWidth+4,146,39,"#29485a",500,"Manrope,Arial,sans-serif");
        text($("share-title")?.textContent||"Condiciones actuales",40,273,31,"#29485a",800,'"Barlow Condensed", "Arial Narrow", Arial');
        text($("share-feels")?.textContent||"",40,301,14,"#526e7d",600);
        text($("share-range")?.textContent||"",40,330,12,"#718894",600);

        const mascot=$("share-mascot");
        if(mascot?.complete&&mascot.naturalWidth){
          const maxW=235,maxH=245,ratio=Math.min(maxW/mascot.naturalWidth,maxH/mascot.naturalHeight);
          const mw=mascot.naturalWidth*ratio,mh=mascot.naturalHeight*ratio;
          ctx.drawImage(mascot,W-40-mw,91+(245-mh)/2,mw,mh);
        }

        const metrics=[
          ["VIENTO",$("share-wind")?.textContent,$("share-direction")?.textContent],
          ["HUMEDAD",$("share-humidity")?.textContent,"Humedad relativa"],
          ["ÚLTIMA ACTUALIZACIÓN",$("share-gust-last")?.textContent,"Rachas máx. hoy: "+($("share-gust")?.textContent||"--")]
        ];
        const gap=10,margin=40,boxW=(W-margin*2-gap*2)/3,boxY=352,boxH=96;
        metrics.forEach((m,i)=>{
          const x=margin+i*(boxW+gap);
          ctx.fillStyle="rgba(255,255,255,.88)";ctx.strokeStyle="rgba(211,227,231,.95)";ctx.lineWidth=1;
          round(x,boxY,boxW,boxH,14);ctx.fill();ctx.stroke();
          text(m[0],x+16,boxY+24,9,"#607987",800);
          text(m[1]||"--",x+16,boxY+57,23,"#29485a",800);
          text(m[2]||"",x+16,boxY+80,10,"#607987",600);
        });
        text($("share-fetched")?.textContent||"",40,477,10,"#607987",600);
        text($("share-observed")?.textContent||"",303,477,10,"#607987",600);
        ctx.strokeStyle="rgba(196,215,221,.9)";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(40,493);ctx.lineTo(W-40,493);ctx.stroke();
        text("Fuente: OPEN-METEO · CLIMAPUERTO",40,514,10,"#718894",700);
        const statusY=548;
        text("ESTADO DE NAVEGACIÓN",40,statusY,11,"#29485a",800);
        const bayRows=[
          ["BAHÍA NORTE",getBayNavigationStatus(portLogData.bahiaNorte,"minor","north"),getBayNavigationStatus(portLogData.bahiaNorte,"major","north")],
          ["BAHÍA SUR",getBayNavigationStatus(portLogData.bahiaSur,"minor","south"),getBayNavigationStatus(portLogData.bahiaSur,"major","south")]
        ];
        const cols=[40,270,500];
        text("BAHÍA",cols[0],statusY+26,9,"#607987",800);
        text("NAVEGACIÓN MENOR",cols[1],statusY+26,9,"#607987",800);
        text("NAVEGACIÓN MAYOR",cols[2],statusY+26,9,"#607987",800);
        bayRows.forEach((row,index)=>{
          const y=statusY+50+index*28;
          text(row[0],cols[0],y,12,"#29485a",800);
          const stateText=value=>value+(value==="Cerrado"?"  🔒":value==="Abierto"?"  ✓":"");
          text(stateText(row[1]),cols[1],y,13,row[1]==="Cerrado"?"#bd5c50":"#25845e",700);
          text(stateText(row[2]),cols[2],y,13,row[2]==="Cerrado"?"#bd5c50":"#25845e",700);
        });
        text(portLogData.obsoleta?"MEDI-PORT · ÚLTIMA LECTURA ANTERIOR":"Fuente: MEDI-PORT",40,650,8,"#718894",700);

        const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
        if(!blob)throw new Error("No se pudo generar la imagen");
        const url=URL.createObjectURL(blob),link=document.createElement("a");
        link.href=url;link.download="CLIMAPUERTO-resumen-"+new Date().toISOString().slice(0,10)+".png";
        document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
      }catch(error){console.error("PNG:",error);alert("No se pudo generar la imagen PNG. Inténtalo de nuevo.");}
      finally{button.disabled=false;button.textContent=original;}
    });
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!modal.hidden)hide();});
  }

  initShareWeather();
  refreshMarine();setInterval(refreshMarine,30*60*1000);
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