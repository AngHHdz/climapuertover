/**
 * CLIMAPUERTO · Buques automotrices atracados EN VIVO (Cloudflare Worker)
 * Consulta la API pública de MEDI-PORT en el momento (caché de 2 min) y responde con CORS el mismo formato
 * que buques-autos.json. Así la página no depende del cron de GitHub Actions (que puede retrasarse horas).
 *
 * Despliegue: Cloudflare → Workers & Pages → Create → pega este archivo → Deploy.
 * (Opcional) Variable ALLOW_ORIGIN = https://anghhdz.github.io
 * Luego pega la URL del worker en config.js → buquesLiveUrl.
 */
const PAGE = "https://www.mediport.com.mx/tableroOperativo/TablerosPublicos/atracados.aspx";
const API = "https://www.mediport.com.mx/tableroOperativo/Tableros/buquesAtracados.aspx/consultaBuquesAtracados";
const TTL = 45;
const CAR_TEXT = /autom[oó]vil|veh[ií]cul|\bautos?\b|camioneta|ro-?ro/i;
const isAutomotive = r => String(r.carga) === "21" || CAR_TEXT.test(String(r.descripcion_carga || ""));
const clean = v => String(v ?? "").trim();

export default {
  async fetch(request, env, ctx) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOW_ORIGIN || "https://climaptover.pages.dev", "Access-Control-Allow-Methods": "GET, OPTIONS", "Vary": "Origin" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const origin = request.headers.get("Origin") || "";
    const allowed = env.ALLOW_ORIGIN || "https://climaptover.pages.dev";
    if (origin && allowed !== "*" && origin !== allowed) return new Response("Origen no permitido", { status: 403, headers: cors });
    if (request.method !== "GET") return new Response("Método no permitido", { status: 405, headers: cors });

    const cache = caches.default;
    const key = new Request(new URL(request.url).origin + "/buques-autos");
    const hit = await cache.match(key);
    if (hit) { const r = new Response(hit.body, hit); Object.entries(cors).forEach(([k, v]) => r.headers.set(k, v)); return r; }

    try {
      let payload, lastError;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const up = await fetch(API, {
            method: "POST",
            headers: {
              "User-Agent": "Mozilla/5.0 (compatible; CLIMAPUERTO/1.0)",
              "Content-Type": "application/json; charset=utf-8",
              "Accept": "application/json, text/javascript, */*; q=0.01",
              "X-Requested-With": "XMLHttpRequest",
              "Origin": "https://www.mediport.com.mx",
              "Referer": PAGE
            },
            body: JSON.stringify({ pNidApi: 1 }),
            signal: AbortSignal.timeout(12000)
          });
          if (!up.ok) throw new Error("MEDI-PORT HTTP " + up.status);
          payload = await up.json();
          if (Number(payload?.d?.estado) !== 1 || !Array.isArray(payload?.d?.datos))
            throw new Error(payload?.d?.mensaje || "Respuesta sin registros válidos");
          break;
        } catch (error) {
          lastError = error;
          if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 1500));
        }
      }
      if (!payload) throw lastError || new Error("MEDI-PORT sin respuesta");
      const records = payload?.d?.datos;
      if (Number(payload?.d?.estado) !== 1 || !Array.isArray(records))
        throw new Error(payload?.d?.mensaje || "Respuesta sin registros válidos");

      const buques = records.filter(isAutomotive).map(r => ({
        viaje: clean(r.viaje), buque: clean(r.buque).replace(/\s*\( Reg\.\s*\d+\s*\)/i, ""),
        muelle: clean(r.muelle), agencia: clean(r.naviera), fecha: clean(r.atraque),
        maniobrista: clean(r.maniobrista), descripcionCarga: clean(r.descripcion_carga) || "AUTOMOVILES",
        eta: clean(r.eta), etf: clean(r.etf), eslora: clean(r.eslora), calado: clean(r.calado), imo: clean(r.imo)
      })).filter(r => r.viaje && r.buque);

      const now = new Date().toISOString();
      const body = JSON.stringify({ fuente: PAGE, consultado: now, actualizado: now, disponible: true, vivo: true,
        total: buques.length, totalBuquesAtracados: records.length, buques });
      const res = new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=" + TTL, ...cors } });
      ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (err) {
      return new Response(JSON.stringify({ disponible: false, error: String(err.message || err) }),
        { status: 502, headers: { "Content-Type": "application/json", ...cors } });
    }
  }
};
