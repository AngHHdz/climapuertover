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
      const rows=data.buques.map(ship=>{
        const name=String(ship.buque||"—").replace(/\\s*\\(\\s*Reg\\.\\s*\\d+\\s*\\)/i,"").trim();
        return '<tr>'+
          '<td data-label="Buque">'+esc(name)+'</td>'+
          '<td data-label="Muelle">'+esc(ship.muelle||"—")+'</td>'+
          '<td data-label="Agencia">'+esc(ship.agencia||"—")+'</td>'+
          '<td data-label="Fecha">'+esc(ship.fecha||"—")+'</td>'+
          '<td data-label="Descripción Carga">'+esc(ship.descripcionCarga||"AUTOMOVILES")+'</td>'+
          '</tr>';
      }).join("");
      list.innerHTML='<div class="auto-vessel-table-wrap"><table class="auto-vessel-table" aria-label="Relación de buques automotrices atracados en el Puerto de Veracruz">'+
        '<thead><tr><th>Buque</th><th>Muelle</th><th>Agencia</th><th>Fecha</th><th>Descripción Carga</th></tr></thead>'+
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