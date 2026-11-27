(() => {
  "use strict";
  const DATA_URL="https://raw.githubusercontent.com/AngHHdz/consultasclimaver/main/buques-autos.json";
  // Miniaturas de ShipSpotting: se muestran únicamente como thumbnail, con fotógrafo y enlace a la ficha original.
  const VESSEL_PHOTOS={
    "9701140":{
      src:"https://cdn2.shipspotting.com/photos/small/1/6/3/3897361.jpg",
      page:"https://www.shipspotting.com/photos/3897361",
      photographer:"Edson de Lima Lucas",
      captured:"06/10/2025"
    },
    "9293624":{
      src:"https://cdn2.shipspotting.com/photos/small/4/3/2/111234.jpg",
      page:"https://www.shipspotting.com/photos/111234",
      photographer:"Gerolf Drebes",
      captured:"25/08/2005"
    }
  };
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
      '<span class="auto-vessel-photo-fallback" hidden>🚢</span></a><small class="auto-vessel-photo-credit">© '+esc(photo.photographer)+' · '+esc(photo.captured)+' · ShipSpotting</small></td>';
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
      const rows=data.buques.map(ship=>{
        const name=String(ship.buque||"—").replace(/\s*\(.*?\)\s*$/,"").trim();
        return '<tr>'+photoCell(ship)+
          '<td data-label="Buque">'+esc(name)+'</td>'+
          '<td data-label="Muelle">'+esc(ship.muelle||"—")+'</td>'+
          '<td data-label="Agencia">'+esc(ship.agencia||"—")+'</td>'+
          '<td data-label="Fecha">'+esc(ship.fecha||"—")+'</td>'+
          '<td data-label="Descripción Carga">'+esc(ship.descripcionCarga||"AUTOMOVILES")+'</td>'+
          '</tr>';
      }).join("");
      list.innerHTML='<div class="auto-vessel-table-wrap"><table class="auto-vessel-table" aria-label="Relación de buques automotrices atracados en el Puerto de Veracruz">'+
        '<thead><tr><th>Fotografía</th><th>Buque</th><th>Muelle</th><th>Agencia</th><th>Fecha</th><th>Descripción Carga</th></tr></thead>'+
        '<tbody>'+rows+'</tbody></table></div>';
    }catch(error){
      console.warn("Buques automotrices:",error);
      count.textContent="—";
      updated.textContent="No se pudo actualizar MEDI-PORT";
      list.innerHTML='<div class="auto-vessel-empty">No fue posible consultar el registro de buques. <a href="https://www.mediport.com.mx/tableroOperativo/TablerosPublicos/atracados.aspx" target="_blank" rel="noopener">Consultar MEDI-PORT ↗</a></div>';
    }
  }
  loadAutomotiveVessels();
  setInterval(loadAutomotiveVessels,15*60*1000);
})();