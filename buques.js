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
      list.innerHTML=data.buques.map(ship=>`
        <article class="auto-vessel-card">
          <div><div class="auto-vessel-name">${esc(ship.buque||"Buque sin nombre")}</div><div class="auto-vessel-berth">${esc(ship.muelle||"Muelle no indicado")}</div></div>
          <span class="auto-vessel-flag">AUTOMÓVILES</span>
          <div class="auto-vessel-meta">
            <span>Viaje: ${esc(ship.viaje||"—")}</span>
            <span>Bandera: ${esc(ship.pais||"—")}</span>
            <span>Agencia: ${esc(ship.agencia||"—")}</span>
            <span>Atraque: ${esc(ship.fecha||"—")}</span>
            ${ship.trb?'<span>TRB: '+esc(ship.trb)+'</span>':""}
          </div>
        </article>`).join("");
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