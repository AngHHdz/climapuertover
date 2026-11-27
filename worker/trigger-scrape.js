/**
 * CLIMAPUERTO · Disparador confiable del scraper (Cloudflare Worker con Cron Trigger)
 * Llama a workflow_dispatch del repo consultasclimaver cada 10 minutos.
 * Requiere Secret GITHUB_TOKEN con permiso Actions: Read and write.
 */
const REPO="AngHHdz/consultasclimaver";
const WORKFLOW="scrape.yml";
async function dispatch(env) {
  if(!env.GITHUB_TOKEN)throw new Error("Falta configurar el Secret GITHUB_TOKEN");
  const r=await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`,{
    method:"POST",headers:{"Authorization":"Bearer "+env.GITHUB_TOKEN,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"climapuerto-trigger"},
    body:JSON.stringify({ref:"main"})
  });
  if(r.status!==204)throw new Error("GitHub respondió "+r.status+": "+(await r.text()).slice(0,200));
}
export default {
  async scheduled(event,env,ctx){ctx.waitUntil(dispatch(env));},
  async fetch(request,env){
    try{await dispatch(env);return new Response("Workflow disparado",{status:200});}
    catch(e){return new Response(String(e.message||e),{status:500});}
  }
};
