/**
 * CLIMAPUERTO · Estado de navegación del puerto EN VIVO (Cloudflare Worker)
 * Lee la bitácora pública de MEDI-PORT y los estados de CALT en el momento,
 * con caché de 60 s, y responde con CORS el mismo formato que bitacora.json.
 */
const BITACORA_PAGE = "https://www.mediport.com.mx/tableroOperativo/TablerosPublicos/bitacoraBahiaPublica.aspx";
const BITACORA_API = BITACORA_PAGE + "/consultaBitacoraPuertoPublica";
const CALT_API = "https://calt.puertodeveracruz.com.mx/Calt/Publico/EstadoTerminalesManiobras.aspx/obtieneEstadoApi";
const CALT_PAGE = "https://calt.puertodeveracruz.com.mx/Calt/Publico/EstadoTerminalesManiobras.aspx";
const TTL = 60;
const norm = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const UA = "Mozilla/5.0 (compatible; CLIMAPUERTO/1.0)";
async function postJson(url, body, headers = {}) {
  let last;
  for (let i = 1; i <= 2; i++) {
    try {
      const r = await fetch(url, { method:"POST", signal:AbortSignal.timeout(12000),
        headers:{"User-Agent":UA,"Content-Type":"application/json; charset=utf-8","Accept":"application/json",...headers},
        body:JSON.stringify(body) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { last=e; }
  }
  throw last;
}
function movementMs(fecha,hora) {
  const m=String(fecha||"").match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})/);
  if(!m)return 0;
  let y=Number(m[3]);if(y<100)y+=2000;
  const t=String(hora||"").match(/(\d{1,2}):(\d{2})/);
  return Date.UTC(y,Number(m[2])-1,Number(m[1]),(t?Number(t[1]):0)+6,t?Number(t[2]):0)||0;
}
async function readBitacora() {
  const payload=await postJson(BITACORA_API,{pNidApi:1});
  const records=payload?.d?.datos;
  if(Number(payload?.d?.estado)!==1||!Array.isArray(records))throw new Error(payload?.d?.mensaje||"Bitácora inválida");
  const out={bahiaNorte:[],bahiaSur:[]};
  for(const row of records) {
    const bay=norm(row.bahia);
    const item={folio:String(row.folio||""),fecha:String(row.fecha||"").split(" ")[0],hora:String(row.hora||""),evento:String(row.evento||"Movimiento"),motivo:String(row.motivo||"")};
    if(bay.includes("norte"))out.bahiaNorte.push(item);else if(bay.includes("sur"))out.bahiaSur.push(item);
  }
  for(const k of ["bahiaNorte","bahiaSur"])out[k]=out[k].sort((a,b)=>movementMs(b.fecha,b.hora)-movementMs(a.fecha,a.hora)||Number(b.folio||0)-Number(a.folio||0)).slice(0,10);
  return {...out,totalRegistros:records.length};
}
async function readCalt() {
  const payload=await postJson(CALT_API,{},{"Referer":CALT_PAGE});
  const raw=payload?.d?.datos?.dmeteo?.datos;
  const rows=typeof raw==="string"?JSON.parse(raw):raw;
  if(Number(payload?.d?.datos?.dmeteo?.codigo_error)!==0||!Array.isArray(rows))throw new Error("CALT inválido");
  const estados={north:{},south:{}};
  for(const row of rows) {
    const label=norm(row.tipo);
    const bay=label.includes("bahia sur")?"south":label.includes("bahia norte")?"north":null;
    const type=label.includes("menor")?"minor":label.includes("mayor")?"major":null;
    const status=String(row.estado||"").trim();
    if(!bay||!type||!["abierto","cerrado","parcial"].includes(norm(status)))continue;
    const ms=movementMs(row.fecha,row.hora);
    estados[bay][type]={estado:status.charAt(0).toUpperCase()+status.slice(1).toLowerCase(),fecha:String(row.fecha||""),hora:String(row.hora||""),actualizado:ms?new Date(ms).toISOString():null};
  }
  if(["north","south"].some(b=>["minor","major"].some(t=>!estados[b][t])))throw new Error("CALT incompleto");
  return {fuente:"https://calt.puertodeveracruz.com.mx/Calt/",disponible:true,consultado:new Date().toISOString(),estados};
}
export default {
  async fetch(request,env,ctx) {
    const cors={"Access-Control-Allow-Origin":env.ALLOW_ORIGIN||"*","Access-Control-Allow-Methods":"GET, OPTIONS","Vary":"Origin"};
    if(request.method==="OPTIONS")return new Response(null,{headers:cors});
    if(request.method!=="GET")return new Response("Método no permitido",{status:405,headers:cors});
    const cache=caches.default;
    const key=new Request(new URL(request.url).origin+"/puerto-estado");
    const hit=await cache.match(key);
    if(hit){const r=new Response(hit.body,hit);Object.entries(cors).forEach(([k,v])=>r.headers.set(k,v));return r;}
    const [bit,calt]=await Promise.allSettled([readBitacora(),readCalt()]);
    const now=new Date().toISOString();
    const body={fuente:BITACORA_PAGE,consultado:now,actualizado:bit.status==="fulfilled"?now:null,vivo:true,
      disponible:bit.status==="fulfilled"||calt.status==="fulfilled",
      bahiaNorte:bit.status==="fulfilled"?bit.value.bahiaNorte:[],bahiaSur:bit.status==="fulfilled"?bit.value.bahiaSur:[],
      calt:calt.status==="fulfilled"?calt.value:{disponible:false,error:String(calt.reason?.message||calt.reason)},
      errores:[bit,calt].filter(x=>x.status==="rejected").map(x=>String(x.reason?.message||x.reason))};
    const res=new Response(JSON.stringify(body),{status:body.disponible?200:502,
      headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"public, max-age="+(body.disponible?TTL:10),...cors}});
    if(body.disponible)ctx.waitUntil(cache.put(key,res.clone()));
    return res;
  }
};
