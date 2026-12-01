/* CLIMAPUERTO · Luz del cielo continua
   Oscurece el tablero poco a poco al atardecer, enciende estrellas y luna con la noche cerrada y
   tiñe el horizonte en el atardecer y el amanecer, sin tapar la fotografía del puerto.
   Todo sale de la elevación solar del recinto portuario (CLIMAPUERTO_SOLAR_ELEVATION).
   Vista previa:  ?simular=18:30  (hora de Veracruz de hoy)  ·  ?simular=18:30,fijo para congelarla. */
(() => {
  "use strict";
  const solar = window.CLIMAPUERTO_SOLAR_ELEVATION;
  if (typeof solar !== "function") return;
  const query = new URLSearchParams(location.search).get("simular") || "";
  const sim = query.match(/^(\d{1,2}):(\d{2})/);
  const simStart = Date.now();
  const nowDate = () => {
    if (!sim) return new Date();
    const base = new Date();
    const ms = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), Number(sim[1]) + 6, Number(sim[2]));
    return new Date(/fijo/.test(query) ? ms : ms + (Date.now() - simStart));
  };
  if (sim) window.CLIMAPUERTO_SOLAR_ELEVATION = date => solar(date ? nowDate() : nowDate());
  const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  function skyLight() {
    const date = nowDate();
    const e = solar(date), later = solar(new Date(date.getTime() + 5 * 60000));
    return {e, rising: later > e, night: smooth((3 - e) / 9), dusk: Math.exp(-Math.pow((e + 1.5) / 4, 2))};
  }
  const skyLayer = document.querySelector(".scene-sky"), photo = document.querySelector(".scene-photo");
  if (skyLayer && photo && !document.querySelector(".scene-tone")) {
    const tone = document.createElement("div"); tone.className = "scene-tone"; tone.setAttribute("aria-hidden", "true");
    const glow = document.createElement("div"); glow.className = "scene-glow"; glow.setAttribute("aria-hidden", "true");
    skyLayer.after(tone); photo.after(glow);
  }
  function markContents() {
    const cw = document.querySelector(".current-weather");
    if (cw) document.documentElement.dataset.cw = getComputedStyle(cw).display === "contents" ? "contents" : "box";
  }
  window.addEventListener("resize", markContents);
  let lastDay = null;
  function update() {
    const s = skyLight();
    window.CLIMAPUERTO_SKY = s;
    const root = document.documentElement;
    root.style.setProperty("--night", s.night.toFixed(3));
    root.style.setProperty("--dusk", s.dusk.toFixed(3));
    root.dataset.sunphase = s.rising ? "rising" : "setting";
    root.dataset.night = s.night >= 0.5 ? "1" : "0";
    const day = s.e > -6;
    if (lastDay !== null && day !== lastDay) window.dispatchEvent(new Event("climapuerto:sky"));
    lastDay = day;
  }
  document.documentElement.classList.add("sky-init");
  markContents(); update();
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove("sky-init")));
  if (sim) window.dispatchEvent(new Event("climapuerto:sky"));
  setInterval(update, 30 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
})();
