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
  const STALE_MS=60*60*1000;
  let loading=false;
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
  function photoCell(ship){
    const photo=VESSEL_PHOTOS[String(ship.imo||"")];
    if(!photo)return '<td class="auto-vessel-photo-cell" data-label="Fotografía"><span class="auto-vessel-no-photo" aria-label="Fotografía no disponible">🚢</span></td>';
    const name=String(ship.buque||"Buque").replace(/\s*\(.*?\)\s*$/,"").trim();
    return '<td class="auto-vessel-photo-cell" data-label="Fotografía"><a class="auto-vessel-photo-link" href="'+esc(photo.page)+'" target="_blank" rel="noopener" aria-label="Ver fotografía de '+esc(name)+' en ShipSpotting">'+
      '<img class="auto-vessel-photo" src="'+esc(photo.src)+'" alt="'+esc(name)+' — fotografía histórica" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.parentElement.querySelector(\'.auto-vessel-photo-fallback\').hidden=false">'+
      '<span class="auto-vessel-photo-fallback" hidden>🚢</span></a></td>';
  }
  async function loadAutomotiveVessels(){
    const list=$("auto-vessel-list"),count=$("auto-vessel-count"),updated=$("auto-vessel-updated");
    if(!list||loading)return;
    loading=true;
    try{
      const data=await fetchVessels();
      if(!Array.isArray(data.buques))throw new Error("Formato de datos inválido");
      count.textContent=String(data.total??data.buques.length);
      const ref=Date.parse(data.actualizado||data.consultado||"");
      const age=Number.isFinite(ref)?Date.now()-ref:Infinity;
      const stale=!data.vivo&&(!data.disponible||age>STALE_MS);
      updated.textContent=data.vivo?"En vivo · "+dateLabel(data.actualizado):
        stale?"⚠ Dato desactualizado"+(Number.isFinite(age)?" (hace "+ageLabel(age)+")":"")+" · verifica en MEDI-PORT":
        "Consulta: "+dateLabel(data.actualizado||data.consultado);
      updated.title=data.totalBuquesAtracados?data.total+" de "+data.totalBuquesAtracados+" buques atracados":"";
      if(!data.buques.length){
        list.innerHTML='<div class="auto-vessel-empty">No hay buques con carga automotriz registrados en la última consulta.</div>';
        return;
      }
      const cards=data.buques.map(ship=>{
        const name=String(ship.buque||"—").replace(/\s*\(.*?\)\s*$/,"").trim();
        const photo=VESSEL_PHOTOS[String(ship.imo||"")];
        const image=photo
          ? '<a class="auto-vessel-photo-link" href="'+esc(photo.page)+'" target="_blank" rel="noopener"><img class="auto-vessel-photo" src="'+esc(photo.src)+'" alt="'+esc(name)+'" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="auto-vessel-photo-fallback" hidden>🚢</span></a>'
          : '<span class="auto-vessel-no-photo">🚢</span>';
        return '<article class="auto-vessel-mobile-card">'+
          '<div class="auto-vessel-mobile-identity"><div class="auto-vessel-mobile-photo"><small>FOTOGRAFÍA</small>'+image+'</div>'+
          '<div class="auto-vessel-mobile-name"><small>BUQUE</small><strong>'+esc(name)+'</strong></div></div>'+
          '<div class="auto-vessel-mobile-details">'+
          '<div><small>MUELLE</small><span>'+esc(ship.muelle||"—")+'</span></div>'+
          '<div><small>AGENCIA</small><span>'+esc(ship.agencia||"—")+'</span></div>'+
          '<div><small>FECHA</small><span>'+esc(ship.fecha||"—")+'</span></div>'+
          '<div><small>DESCRIPCIÓN DE CARGA</small><span>'+esc(ship.descripcionCarga||"AUTOMOVILES")+'</span></div>'+
          '</div></article>';
      }).join("");
      const rows=data.buques.map(ship=>{
        const name=String(ship.buque||"—").replace(/\s*\(.*?\)\s*$/,"").trim();
        return '<tr>'+photoCell(ship)+'<td data-label="Buque">'+esc(name)+'</td>'+
          '<td data-label="Muelle">'+esc(ship.muelle||"—")+'</td>'+
          '<td data-label="Agencia">'+esc(ship.agencia||"—")+'</td>'+
          '<td data-label="Fecha">'+esc(ship.fecha||"—")+'</td>'+
          '<td data-label="Descripción Carga">'+esc(ship.descripcionCarga||"AUTOMOVILES")+'</td></tr>';
      }).join("");
      list.innerHTML='<div class="auto-vessel-desktop-table"><div class="auto-vessel-table-wrap"><table class="auto-vessel-table" aria-label="Relación de buques automotrices atracados en el Puerto de Veracruz">'+
        '<thead><tr><th colspan="2">Buque</th><th>Muelle</th><th>Agencia</th><th>Fecha</th><th>Descripción Carga</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>'+
        '<div class="auto-vessel-mobile-list" aria-label="Buques automotrices atracados">'+cards+'</div>';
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