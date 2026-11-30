(() => {
  "use strict";
  const DATA_URL="https://raw.githubusercontent.com/AngHHdz/consultasclimaver/main/buques-autos.json";
  // Miniaturas de ShipSpotting: se muestran únicamente como thumbnail, con fotógrafo y enlace a la ficha original.
  const VESSEL_PHOTOS={
    "9701140":{
      src:"https://www.shipspotting.com/photos/small/1/6/3/3897361.jpg",
      page:"https://www.shipspotting.com/photos/3897361"
    },
    "9293624":{
      src:"https://www.shipspotting.com/photos/small/4/3/2/111234.jpg",
      page:"https://www.shipspotting.com/photos/111234"
    },
    "9748289":{
      src:"https://res.cloudinary.com/vesseljoin/image/upload/v1624873748/Vessels_images/636017767_9748289_82800e5d-57f2-4738-f2e1-32a70b23c9d3_09.jpeg",
      page:"https://www.shipspotting.com/photos/3434200"
    }
  };
  /* ── Fotos por IMO ──
     1) Tabla curada (VESSEL_PHOTOS). 2) Wikimedia Commons: categoría "IMO <n>" y, si no existe, búsqueda
     que debe contener el IMO. Se guarda en localStorage (aciertos 7 días, fallos 6 h) y se enlaza a la
     ficha original para cumplir atribución. Sin IMO o sin foto verificada: ícono 🚢 (nunca una foto adivinada). */
  /* Para añadir una foto de ShipSpotting basta una línea: IMO → ID de la foto (el número de la URL
     https://www.shipspotting.com/photos/3897361). La miniatura se deduce del ID; si ShipSpotting
     publicó la foto en otro host, usa {src:"…",page:"…"} como en los ejemplos de arriba.
     ShipSpotting no permite consultas automáticas, por eso esta tabla se mantiene a mano. */
  const SHIPSPOTTING_IDS={};
  const SS_THUMB=id=>{const d=String(id);return "https://www.shipspotting.com/photos/small/"+d.slice(-1)+"/"+d.slice(-2,-1)+"/"+d.slice(-3,-2)+"/"+d+".jpg";};
  function curatedPhoto(imo){
    const key=String(imo||"").trim();
    if(VESSEL_PHOTOS[key])return {...VESSEL_PHOTOS[key],credit:"ShipSpotting"};
    const id=SHIPSPOTTING_IDS[key];
    if(/^\d{4,9}$/.test(String(id||"")))return {src:SS_THUMB(id),page:"https://www.shipspotting.com/photos/"+id,credit:"ShipSpotting"};
    return null;
  }
  const galleryUrl=imo=>"https://www.shipspotting.com/photos/gallery?imo="+encodeURIComponent(imo);
  const cleanName=v=>String(v||"Buque").replace(/\s*\(.*?\)\s*$/,"").trim()||"Buque";
  const COMMONS="https://commons.wikimedia.org/w/api.php";
  const HIT_TTL=24*3600*1000,MISS_TTL=60*60*1000;   // la foto se vuelve a buscar cada día (cada hora si no había)
  const photoMemo=new Map();
  const photoMemoAt=new Map();
  const stripTags=v=>String(v||"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
  const validImo=v=>/^\d{7}$/.test(String(v||"").trim());

  // Fotografías locales servidas por el propio sitio (Cloudflare Pages).
  // No se consulta la API de GitHub ni raw.githubusercontent.com: esas URLs requieren
  // autenticación cuando el repositorio es privado. Los archivos de /BUQUES se publican
  // junto con la web y se detectan por IMO y extensión.
  const LOCAL_IMAGE_EXTENSIONS=["jpeg","jpg","png","webp","avif"];
  const LOCAL_CHECK_TTL=10*60*1000;
  const localPhotoMemo=new Map();
  const localPhotoMemoAt=new Map();
  function testLocalImage(url){
    return new Promise(resolve=>{
      const image=new Image();
      image.onload=()=>resolve(true);
      image.onerror=()=>resolve(false);
      image.src=url;
    });
  }
  async function localPhoto(imo){
    if(!validImo(imo))return null;
    const key=String(imo).trim(),now=Date.now();
    if(localPhotoMemo.has(key)&&now-(localPhotoMemoAt.get(key)||0)<LOCAL_CHECK_TTL)
      return localPhotoMemo.get(key);
    for(const ext of LOCAL_IMAGE_EXTENSIONS){
      const src="/BUQUES/"+key+"."+ext+"?v="+Math.floor(now/LOCAL_CHECK_TTL);
      if(await testLocalImage(src)){
        const photo={src,page:"/#buques-automotrices",credit:"Fotografía local"};
        localPhotoMemo.set(key,photo);localPhotoMemoAt.set(key,Date.now());
        return photo;
      }
    }
    localPhotoMemo.delete(key);localPhotoMemoAt.set(key,Date.now());
    return null;
  }
  function cacheRead(imo){
    try{const v=JSON.parse(localStorage.getItem("cp-photo-"+imo)||"null");
      if(v&&Date.now()-v.ts<(v.src?HIT_TTL:MISS_TTL))return v;}catch{}
    return null;
  }
  function cacheWrite(imo,value){try{localStorage.setItem("cp-photo-"+imo,JSON.stringify({...value,ts:Date.now()}));}catch{}}
  async function commonsPages(params){
    const url=new URL(COMMONS);
    Object.entries({action:"query",format:"json",origin:"*",prop:"imageinfo",iiprop:"url|extmetadata|mime",iiurlwidth:360,...params}).forEach(([k,v])=>url.searchParams.set(k,v));
    const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error("Commons HTTP "+response.status);
    const data=await response.json();
    return Object.values(data?.query?.pages||{}).sort((a,b)=>(a.index||0)-(b.index||0));
  }
  function pickCommons(pages,imo,mustMention){
    for(const page of pages){
      const info=page.imageinfo?.[0];
      if(!info?.thumburl||!/^image\/(jpeg|png|webp)$/.test(info.mime||""))continue;
      const meta=info.extmetadata||{};
      if(mustMention){
        const text=stripTags([page.title,meta.ObjectName?.value,meta.ImageDescription?.value,meta.Categories?.value].join(" "));
        if(!new RegExp("(^|\\D)"+imo+"(\\D|$)").test(text))continue;
      }
      const author=stripTags(meta.Artist?.value).slice(0,60),license=stripTags(meta.LicenseShortName?.value);
      return {src:info.thumburl,page:info.descriptionurl,credit:[author,license,"Wikimedia Commons"].filter(Boolean).join(" · ")};
    }
    return null;
  }
  // Wikidata: el buque tiene el IMO (P458) y, si existe, su imagen principal (P18) vive en Commons.
  async function wikidataPhoto(imo){
    const api=params=>{const u=new URL("https://www.wikidata.org/w/api.php");Object.entries({format:"json",origin:"*",...params}).forEach(([k,v])=>u.searchParams.set(k,v));return u;};
    const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error("Wikidata HTTP "+r.status);return r.json();};
    const hit=(await get(api({action:"query",list:"search",srsearch:"haswbstatement:P458="+imo,srlimit:1}))).query?.search?.[0];
    if(!hit?.title)return null;
    const claims=(await get(api({action:"wbgetclaims",entity:hit.title,property:"P18"}))).claims?.P18||[];
    for(const claim of claims){
      const file=claim.mainsnak?.datavalue?.value;
      if(!file)continue;
      const photo=pickCommons(await commonsPages({titles:"File:"+file}),imo,false);
      if(photo)return photo;
    }
    return null;
  }
  async function lookupPhoto(imo){
    const local=await localPhoto(imo);
    if(local)return local;
    const curated=curatedPhoto(imo);
    if(curated)return curated;
    const cached=cacheRead(imo);
    if(cached)return cached.src?cached:null;
    let found=null;
    try{
      found=pickCommons(await commonsPages({generator:"categorymembers",gcmtitle:"Category:IMO "+imo,gcmtype:"file",gcmlimit:8}),imo,false);
      if(!found)found=pickCommons(await commonsPages({generator:"search",gsrnamespace:6,gsrsearch:'"'+imo+'"',gsrlimit:10}),imo,true);
      if(!found)found=await wikidataPhoto(imo);
    }catch(error){console.warn("Foto por IMO "+imo+":",error);return null;}   // error de red: no se cachea el fallo
    cacheWrite(imo,found||{});
    return found;
  }
  function resolvePhoto(imo){
    const now=Date.now();
    if(photoMemo.has(imo)&&now-(photoMemoAt.get(imo)||0)<HIT_TTL)return photoMemo.get(imo);
    const task=lookupPhoto(imo).then(photo=>{if(!photo)photoMemo.delete(imo);return photo;});
    photoMemo.set(imo,task);photoMemoAt.set(imo,now);
    return task;
  }
  // Visor ampliado dentro de la misma página; nunca navegar al alojamiento de la imagen.
  let photoViewer;
  function ensurePhotoViewer(){
    if(photoViewer)return photoViewer;
    const overlay=document.createElement("div");
    overlay.className="auto-vessel-lightbox";
    overlay.hidden=true;
    overlay.setAttribute("role","dialog");
    overlay.setAttribute("aria-modal","true");
    overlay.setAttribute("aria-label","Fotografía ampliada del buque");
    overlay.innerHTML='<button type="button" class="auto-vessel-lightbox-close" aria-label="Cerrar fotografía">×</button><img class="auto-vessel-lightbox-image" alt=""><div class="auto-vessel-lightbox-caption"></div>';
    document.body.appendChild(overlay);
    const close=()=>{overlay.hidden=true;document.body.classList.remove("auto-vessel-lightbox-open");};
    overlay.addEventListener("click",event=>{if(event.target===overlay||event.target.closest(".auto-vessel-lightbox-close"))close();});
    document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!overlay.hidden)close();});
    photoViewer={overlay,close};
    return photoViewer;
  }
  function openPhotoViewer(photo,name){
    const viewer=ensurePhotoViewer();
    const image=viewer.overlay.querySelector(".auto-vessel-lightbox-image");
    image.src=photo.src;image.alt=name+" — fotografía ampliada";
    viewer.overlay.querySelector(".auto-vessel-lightbox-caption").textContent=name;
    viewer.overlay.hidden=false;
    document.body.classList.add("auto-vessel-lightbox-open");
    viewer.overlay.querySelector(".auto-vessel-lightbox-close").focus();
  }
  function photoLink(photo,name){
    const button=document.createElement("button");
    button.type="button";
    button.className="auto-vessel-photo-link";
    button.title="Ampliar fotografía de "+name;
    button.setAttribute("aria-label","Ampliar fotografía de "+name);
    const img=document.createElement("img");
    img.className="auto-vessel-photo";img.src=photo.src;img.alt=name+" — fotografía";img.loading="lazy";img.referrerPolicy="no-referrer";
    button.appendChild(img);
    button.addEventListener("click",()=>openPhotoViewer(photo,name));
    return {a:button,img};
  }
  // Rellena los 🚢 pendientes con la foto de su IMO (una consulta por IMO, aunque aparezca en tabla y tarjetas).
  async function hydratePhotos(root){
    const slots=[...root.querySelectorAll("[data-photo-imo]")];
    for(const imo of new Set(slots.map(el=>el.dataset.photoImo))){
      const photo=await resolvePhoto(imo);
      if(!photo)continue;
      for(const slot of slots.filter(el=>el.dataset.photoImo===imo&&el.isConnected)){
        const {a,img}=photoLink(photo,slot.dataset.photoName||"Buque");
        img.addEventListener("error",()=>a.replaceWith(slot),{once:true});
        slot.replaceWith(a);
      }
    }
  }
  const STALE_MS=60*60*1000;
  let loading=false,lastSignature="";
  const ageLabel=ms=>{const m=Math.max(1,Math.round(ms/60000));return m<60?m+" min":Math.floor(m/60)+" h "+String(m%60).padStart(2,"0")+" min";};
  // 1) En vivo (Worker) si está configurado; 2) respaldo: JSON publicado por GitHub Actions.
  async function fetchVessels(){
    const live=(window.CLIMAPUERTO_CONFIG||{}).buquesLiveUrl;
    if(live){
      try{
        const r=await fetch(live,{cache:"no-store",signal:AbortSignal.timeout(12000)});
        if(r.ok){const d=await r.json();if(d.disponible&&Array.isArray(d.buques))return d;}
      }catch(error){console.warn("Buques en vivo no disponible:",error);}
    }
    const response=await fetch(DATA_URL+"?v="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new Error("HTTP "+response.status);
    return response.json();
  }
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const dateLabel=value=>{
    if(!value)return "Hora de consulta no disponible";
    const date=new Date(value);
    return Number.isNaN(date.getTime())?String(value):date.toLocaleString("es-MX",{timeZone:"America/Mexico_City",dateStyle:"short",timeStyle:"short"});
  };
  // Foto verificada por IMO, o ícono que abre la galería de ESE IMO en ShipSpotting (nunca una foto adivinada).
  function photoMarkup(ship,cls){
    const name=cleanName(ship.buque),imo=validImo(ship.imo)?String(ship.imo).trim():"";
    if(imo)return '<span class="auto-vessel-no-photo" data-photo-imo="'+esc(imo)+'" data-photo-name="'+esc(name)+'" aria-label="Buscando fotografía del buque">🚢</span>';
    return '<span class="auto-vessel-no-photo" aria-label="Fotografía no disponible">🚢</span>';
  }
  const photoCell=ship=>'<td class="auto-vessel-photo-cell" data-label="Fotografía">'+photoMarkup(ship)+'</td>';
  const nameCell=ship=>'<td class="auto-vessel-name-cell" data-label="Buque" title="'+esc(cleanName(ship.buque))+'"><strong>'+esc(cleanName(ship.buque))+'</strong></td>'+
    '<td class="auto-vessel-imo-cell" data-label="IMO">' +(validImo(ship.imo)?esc(String(ship.imo).trim()):"—")+'</td>';
  const txtCell=(label,value)=>'<td data-label="'+label+'" title="'+esc(value||"") +'">'+esc(value||"—")+'</td>';
  // Convierte fechas de MEDI-PORT (dd/mm/yyyy hh:mm) y formatos ISO a timestamp.
  function dockingTimestamp(value){
    const text=String(value||"").trim();
    const match=text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
    if(match){
      const [,day,month,year,hour="0",minute="0"]=match;
      return new Date(Number(year),Number(month)-1,Number(day),Number(hour),Number(minute)).getTime();
    }
    const parsed=Date.parse(text);
    return Number.isNaN(parsed)?NaN:parsed;
  }
  // Fecha y hora en una sola línea.
  const dateCell=text=>'<td class="auto-vessel-date-cell" data-label="Fecha" title="'+esc(text||"")+'"><span>'+esc(text||"—")+'</span></td>';
  async function loadAutomotiveVessels(){
    const list=$("auto-vessel-list"),count=$("auto-vessel-count"),updated=$("auto-vessel-updated");
    if(!list||loading)return;
    loading=true;
    try{
      const data=await fetchVessels();
      if(!Array.isArray(data.buques))throw new Error("Formato de datos inválido");
      // El atraque más reciente aparece primero; las fechas no reconocidas quedan al final.
      const vessels=[...data.buques].sort((a,b)=>{
        const ta=dockingTimestamp(a.fecha),tb=dockingTimestamp(b.fecha);
        if(!Number.isFinite(ta)&&!Number.isFinite(tb))return 0;
        if(!Number.isFinite(ta))return 1;
        if(!Number.isFinite(tb))return -1;
        return tb-ta;
      });
      count.textContent=String(data.total??vessels.length);
      const ref=Date.parse(data.actualizado||data.consultado||"");
      const age=Number.isFinite(ref)?Date.now()-ref:Infinity;
      const stale=!data.vivo&&(!data.disponible||age>STALE_MS);
      updated.textContent=data.vivo?"En vivo · "+dateLabel(data.actualizado):
        stale?"⚠ Dato desactualizado"+(Number.isFinite(age)?" (hace "+ageLabel(age)+")":"")+" · verifica en MEDI-PORT":
        "Consulta: "+dateLabel(data.actualizado||data.consultado);
      updated.title=data.totalBuquesAtracados?data.total+" de "+data.totalBuquesAtracados+" buques atracados":"";
      const signature=JSON.stringify(vessels.map(v=>[v.viaje,v.buque,v.imo,v.muelle,v.agencia,v.fecha,v.descripcionCarga]));
      if(signature===lastSignature&&list.querySelector(".auto-vessel-table"))return;   // sin cambios: las fotos no se reinician
      lastSignature=signature;
      if(!vessels.length){
        list.innerHTML='<div class="auto-vessel-empty">No hay Buques RoRo registrados en la última consulta.</div>';
        return;
      }
      const cards=vessels.map(ship=>{
        const name=cleanName(ship.buque);
        const image=photoMarkup(ship);
        return '<article class="auto-vessel-mobile-card">'+
          '<div class="auto-vessel-mobile-identity"><div class="auto-vessel-mobile-photo"><small>FOTOGRAFÍA</small>'+image+'</div>'+
          '<div class="auto-vessel-mobile-name"><small>BUQUE</small><strong>'+esc(name)+'</strong>'+(validImo(ship.imo)?'<em>IMO '+esc(String(ship.imo).trim())+'</em>':'')+'</div></div>'+
          '<div class="auto-vessel-mobile-details">'+
          '<div><small>MUELLE</small><span>'+esc(ship.muelle||"—")+'</span></div>'+
          '<div><small>AGENCIA</small><span>'+esc(ship.agencia||"—")+'</span></div>'+
          '<div><small>FECHA</small><span>'+esc(ship.fecha||"—")+'</span></div>'+
          '<div><small>DESCRIPCIÓN DE CARGA</small><span>'+esc(ship.descripcionCarga||"AUTOMOVILES")+'</span></div>'+
          '</div></article>';
      }).join("");
      const rows=vessels.map(ship=>'<tr>'+photoCell(ship)+nameCell(ship)+
        txtCell("Muelle",ship.muelle)+txtCell("Agencia",ship.agencia)+dateCell(ship.fecha)+
        txtCell("Descripción Carga",ship.descripcionCarga||"AUTOMOVILES")+'</tr>').join("");
      list.innerHTML='<div class="auto-vessel-desktop-table"><div class="auto-vessel-table-wrap"><table class="auto-vessel-table" aria-label="Relación de Buques RoRo atracados en el Puerto de Veracruz"><colgroup><col class="c-photo"><col class="c-name"><col class="c-imo"><col class="c-dock"><col class="c-agency"><col class="c-date"><col class="c-cargo"></colgroup>'+
        '<thead><tr><th colspan="2">Buque</th><th>IMO</th><th>Muelle</th><th>Agencia</th><th>Fecha</th><th>Descripción Carga</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>'+
        '<div class="auto-vessel-mobile-list" aria-label="Buques RoRo atracados">'+cards+'</div>';
      hydratePhotos(list).catch(error=>console.warn("Fotos de buques:",error));
    }catch(error){
      console.warn("Buques automotrices:",error);
      count.textContent="—";
      updated.textContent="No se pudo actualizar MEDI-PORT";
      if(!list.children.length||list.querySelector(".auto-vessel-empty"))list.innerHTML='<div class="auto-vessel-empty">No fue posible consultar el registro de buques. <a href="https://www.mediport.com.mx/tableroOperativo/TablerosPublicos/atracados.aspx" target="_blank" rel="noopener">Consultar MEDI-PORT ↗</a></div>';
    }finally{loading=false;}
  }
  loadAutomotiveVessels();
  setInterval(()=>{if(!document.hidden)loadAutomotiveVessels();},60*1000);
})();