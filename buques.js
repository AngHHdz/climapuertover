(() => {
  "use strict";
  const DATA_URL="https://raw.githubusercontent.com/AngHHdz/consultasclimaver/main/buques-autos.json";
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const dateLabel=value=>{
    if(!value)return "Hora de consulta no disponible";
    const date=new Date(value);
    return Number.isNaN(date.getTime())?String(value):date.toLocaleString("es-MX",{timeZone:"America/Mexico_City",dateStyle:"short",timeStyle:"short"});
  };
  const aisUrl=ship=>{
    const id=String(ship.imo||"").trim();
    const mmsi=String(ship.mmsi||"").trim();
    if(/^\d{7}$/.test(id))return "https://www.marinetraffic.com/en/ais/details/ships/imo:"+encodeURIComponent(id);
    if(/^\d{9}$/.test(mmsi))return "https://www.marinetraffic.com/en/ais/details/ships/mmsi:"+encodeURIComponent(mmsi);
    return "https://www.marinetraffic.com/en/ais/search/?term="+encodeURIComponent(ship.buque||"");
  };
  function selectVessel(ship){
    const panel=$("auto-vessel-selected");
    if(!panel)return;
    const imo=/^\d{7}$/.test(String(ship.imo||""))?ship.imo:"Pendiente de confirmar";
    const mmsi=/^\d{9}$/.test(String(ship.mmsi||""))?ship.mmsi:"Pendiente de confirmar";
    panel.innerHTML='<div class="auto-selected-copy"><small>BUQUE SELECCIONADO</small><strong>'+esc(ship.buque||"Buque")+'</strong><span>IMO: '+esc(imo)+' · MMSI: '+esc(mmsi)+'</span></div><a class="auto-selected-link" href="'+esc(aisUrl(ship))+'" target="_blank" rel="noopener">Localizar en MarineTraffic ↗</a>';
    panel.hidden=false;
  }
  async function loadAutomotiveVessels(){
    const list=$("auto-vessel-list"),count=$("auto-vessel-count"),updated=$("auto-vessel-updated");
    if(!list)return;
    try{
      const response=await fetch(DATA_URL+"?v="+Date.now(),{cache:"no-store"});
      if(!response.ok)throw new Error("HTTP "+response.status);
      const data=await response.json();
      if(!Array.isArray(data.buques))throw new Error("Formato de datos inválido");
      count.textContent=String(data.total??data.buques.length);
      updated.textContent=(data.disponible?"Consulta: ":"Última lectura: ")+dateLabel(data.actualizado||data.consultado)+(data.disponible?"":" · fuente temporalmente no disponible");
      if(!data.buques.length){
        list.innerHTML='<div class="auto-vessel-empty">No hay buques con carga automotriz registrados en la última consulta.</div>';
        return;
      }
      list.innerHTML=data.buques.map((ship,index)=>`
        <article class="auto-vessel-card">
          <div class="auto-vessel-table-wrap"><table class="auto-vessel-table" aria-label="Datos operativos de ${esc(ship.buque)}">
            <thead><tr><th>Viaje</th><th>Buque</th><th>Muelle</th><th>Agencia</th><th>Fecha</th><th>Maniobrista</th><th>Descripción Carga</th></tr></thead>
            <tbody><tr><td>${esc(ship.viaje||"—")}</td><td>${esc(ship.buque||"—")}</td><td>${esc(ship.muelle||"—")}</td><td>${esc(ship.agencia||"—")}</td><td>${esc(ship.fecha||"—")}</td><td>${esc(ship.maniobrista||"—")}</td><td>${esc(ship.descripcionCarga||"—")}</td></tr></tbody>
          </table></div>
          <div class="auto-vessel-actions"><span class="auto-vessel-ids">IMO: ${esc(ship.imo||"Sin asignar")} · MMSI: ${esc(ship.mmsi||"Sin asignar")}</span><button type="button" class="auto-vessel-locate" data-vessel-index="${index}">Seleccionar y localizar AIS ↗</button></div>
        </article>`).join("");
      list.querySelectorAll("[data-vessel-index]").forEach(button=>button.addEventListener("click",()=>{
        const ship=data.buques[Number(button.dataset.vesselIndex)];
        selectVessel(ship);
      }));
      if(data.buques.length===1)selectVessel(data.buques[0]);
    }catch(error){
      console.warn("Buques automotrices:",error);
      count.textContent="—";
      updated.textContent="No se pudo actualizar MEDI-PORT";
      list.innerHTML='<div class="auto-vessel-empty">No fue posible consultar el registro de buques. <a href="https://www.mediport.com.mx/mediportV2/Reportes/BuquesAtracados.aspx" target="_blank" rel="noopener">Consultar MEDI-PORT ↗</a></div>';
    }
  }
  loadAutomotiveVessels();
  setInterval(loadAutomotiveVessels,15*60*1000);
})();