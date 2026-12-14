/* Boletín "Evento de Norte": se prellena con el pronóstico de la página y se puede corregir antes de descargar. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id), share = $("open-share-weather");
  if (!share) return;
  share.insertAdjacentHTML("afterend", '<button type="button" id="open-boletin">Boletín de Norte</button>');
  document.body.insertAdjacentHTML("beforeend", `
  <section class="share-weather-modal" id="bol-modal" role="dialog" aria-modal="true" aria-label="Boletín de Norte" hidden>
    <div class="share-weather-dialog">
      <div class="share-toolbar"><span>BOLETÍN DE NORTE</span><div><button type="button" id="bol-reset">Recalcular</button><button type="button" id="bol-png">Descargar PNG</button><button type="button" id="bol-close">Cerrar</button></div></div>
      <canvas id="bol-canvas" width="1280" height="760"></canvas>
      <div class="bol-form">
        <label>Título<input id="bol-title"></label>
        <label>Periodo<input id="bol-period"></label>
        <label>Rachas de hasta (km/h)<input id="bol-max" inputmode="numeric"></label>
        <label>Pronóstico: fecha | horario | sostenido | rachas<textarea id="bol-rows" rows="7"></textarea></label>
        <label class="bol-check"><input type="checkbox" id="bol-verified"> Ya verifiqué y ajusté los datos con Meteored y Protección Civil</label>
        <p><a href="https://www.meteored.mx/veracruz" target="_blank" rel="noopener">Abrir Meteored ↗</a> · <a href="https://www.veracruz.gob.mx/proteccioncivil/spcmeteorologia" target="_blank" rel="noopener">Abrir Protección Civil ↗</a></p>
      </div>
    </div>
  </section>`);
  document.head.insertAdjacentHTML("beforeend", "<style>#open-boletin{font-weight:800;color:#ffe27a;padding:4px 0;border-bottom:2px solid currentColor}.bol-form{display:grid;gap:10px;margin-top:14px;text-align:left;font-size:.85rem}.bol-form label{display:grid;gap:4px}.bol-form .bol-check{display:flex;gap:8px}.bol-form input:not([type=checkbox]),.bol-form textarea{width:100%;font:inherit;padding:8px;border-radius:8px;border:0;color:#111;background:#fff;text-shadow:none}#bol-canvas{width:100%;height:auto;background:#fff}</style>");

  const BLOCKS = [[0, 5], [6, 14], [15, 20], [21, 23]];
  const pad = n => String(n).padStart(2, "0");
  const range = values => {
    const lo = Math.round(Math.min(...values) / 5) * 5, hi = Math.round(Math.max(...values) / 5) * 5;
    return lo === hi ? String(hi) : lo + " – " + hi;
  };
  const top = text => Math.max(0, ...(String(text).match(/\d+/g) || []).map(Number));
  function prefill() {
    const hours = window.__CLIMAPUERTO_SHARE?.data?.hourly || [];
    const dates = [...new Set(hours.map(h => String(h.timestamp).slice(0, 10)))].slice(0, 2);
    const at = d => new Date(d + "T12:00:00");
    const rows = [];
    let max = 0;
    dates.forEach(date => BLOCKS.forEach(([a, b]) => {
      const list = hours.filter(h => {
        const hr = Number(String(h.timestamp).slice(11, 13));
        return String(h.timestamp).startsWith(date) && hr >= a && hr <= b && h.gust_kmh != null && h.wind_kmh != null;
      });
      if (!list.length) return;
      max = Math.max(max, ...list.map(h => Number(h.gust_kmh)));
      const day = at(date).toLocaleDateString("es-MX", {weekday: "long"});
      const first = Number(String(list[0].timestamp).slice(11, 13));
      rows.push([day[0].toUpperCase() + day.slice(1) + " " + date.slice(8) + "-" + date.slice(5, 7) + "-" + date.slice(2, 4),
        pad(first) + ":00 – " + pad(b) + ":00", range(list.map(h => Number(h.wind_kmh))), range(list.map(h => Number(h.gust_kmh)))].join(" | "));
    }));
    $("bol-title").value = max >= 50 ? "FRENTE FRÍO – EVENTO DE NORTE" : "PRONÓSTICO DE VIENTO";
    $("bol-period").value = dates.length ? dates.map(d => at(d).toLocaleDateString("es-MX", {day: "numeric", month: "long"})).join(" al ") + " de " + dates[0].slice(0, 4) + " | Veracruz" : "Veracruz";
    $("bol-max").value = max ? Math.round(max / 5) * 5 : "";
    $("bol-rows").value = rows.join("\n");
    $("bol-verified").checked = false;
    draw();
  }

  function draw() {
    const x = $("bol-canvas").getContext("2d"), W = 1280, H = 760, green = "#3f7a32", red = "#e50914";
    const box = (px, py, w, h, color) => { x.fillStyle = color; x.fillRect(px, py, w, h); };
    const text = (v, px, py, size, color = "#111", weight = 500, align = "left", width) => {
      x.font = weight + " " + size + "px Arial,sans-serif"; x.fillStyle = color; x.textAlign = align; x.textBaseline = "middle"; x.fillText(v, px, py, width);
    };
    box(0, 0, W, H, "#fff"); box(0, 0, W, 108, "#efecea"); box(0, H - 24, W, 24, green);
    text($("bol-title").value, 18, 40, 48, green, 700, "left", 1240);
    text($("bol-period").value, 26, 86, 27);
    box(30, 130, 640, 100, "#f6e5a6");
    text("💨", 100, 180, 58, "#777", 400, "center");
    text("RACHAS DE HASTA", 200, 158, 27);
    text(($("bol-max").value || "--") + " km/h", 200, 200, 42, red, 700);

    box(20, 250, 660, 42, green); text("PRONÓSTICO DE VIENTO", 350, 271, 27, "#fff", 700, "center");
    const cols = [20, 188, 350, 516, 680];
    box(20, 292, 660, 40, "#53a024");
    ["Fecha", "Horario (24 h)", "Sostenido", "Rachas"].forEach((v, i) => text(v, (cols[i] + cols[i + 1]) / 2, 312, 22, "#fff", 700, "center"));
    const rows = $("bol-rows").value.split("\n").map(r => r.split("|").map(s => s.trim())).filter(r => r.length === 4).slice(0, 9);
    const rh = Math.min(58, 332 / (rows.length || 1)), peak = Math.max(0, ...rows.map(r => top(r[3])));
    let y = 332, start = y, group = 0;
    rows.forEach((r, i) => {
      box(20, y, 660, rh, group % 2 ? "#eaf1e7" : "#d3e2ce");
      const hot = top(r[3]) >= 70, worst = hot && top(r[3]) === peak;
      text(r[1], 269, y + rh / 2, 22, worst ? red : "#111", worst ? 700 : 500, "center", 155);
      text(r[2] + " km/h", 433, y + rh / 2, 22, worst ? red : "#111", worst ? 700 : 500, "center", 160);
      text(r[3] + " km/h", 598, y + rh / 2, 22, hot ? red : "#111", hot ? 700 : 500, "center", 158);
      box(188, y + rh - 1, 492, 1, "#fff");
      y += rh;
      if (!rows[i + 1] || rows[i + 1][0] !== r[0]) {
        const cut = r[0].lastIndexOf(" "), mid = (start + y) / 2;
        text(r[0].slice(0, cut), 104, mid - 13, 22, "#111", 500, "center", 160);
        text(r[0].slice(cut + 1), 104, mid + 13, 22, "#111", 500, "center", 160);
        box(20, y - 2, 660, 2, "#7a9a70"); start = y; group++;
      }
    });
    [188, 350, 516].forEach(px => box(px, 292, 1, y - 292, "#fff"));

    box(700, 130, 556, 56, green); text("MEDIDAS PREVENTIVAS", 978, 159, 30, "#fff", 700, "center");
    const card = (py, h, icon, lines) => {
      box(700, py, 556, h, "#efefef"); text(icon, 750, py + h / 2, 52, "#111", 400, "center");
      box(802, py + 12, 1, h - 24, "#bbb");
      lines.forEach(([v, color = "#111", weight = 500, size = 21], i) => text(v, 1029, py + h / 2 + (i - (lines.length - 1) / 2) * 26, size, color, weight, "center", 432));
    };
    card(194, 92, "🥽", [["Uso obligatorio de lentes de seguridad."]]);
    card(294, 156, "⚠️", [["SUSPENDER TRABAJOS CON RIESGO A", red, 700, 22], ["LA INTEMPERIE", red, 700, 22], ["Trabajos en altura, que generen chispa y", "#111", 500, 19], ["eléctricos, con viento sostenido mayor a 30 km/h", "#111", 500, 19], ["o con llovizna/lluvia.", "#111", 500, 19]]);
    card(458, 94, "🚧", [["Retirar de los patios conos, señales y"], ["objetos que puedan salir proyectados."]]);
    card(560, 94, "📦", [["Asegurar/trincar baños, tanques, cabinas y"], ["otros elementos susceptibles al viento."]]);
    text("¡Sé parte de la meta, juntos logremos una", 978, 682, 24, green, 700, "center");
    text("operación segura!", 978, 712, 24, green, 700, "center");

    text("Fuente:", 30, 678, 16, "#111", 700);
    const sources = $("bol-verified").checked
      ? ["https://www.meteored.mx/veracruz", "https://www.veracruz.gob.mx/proteccioncivil/spcmeteorologia", "Base: CLIMAPUERTO (Open-Meteo)"]
      : ["CLIMAPUERTO · Pronóstico automático de Open-Meteo"];
    sources.forEach((s, i) => text(s, 30, 698 + i * 17, 15));
  }

  const modal = $("bol-modal");
  const hide = () => { modal.hidden = true; document.body.classList.remove("share-modal-open"); $("open-boletin").focus(); };
  $("open-boletin").addEventListener("click", () => {
    modal.hidden = false; document.body.classList.add("share-modal-open");
    if ($("bol-rows").value) draw(); else prefill();
    $("bol-close").focus();
  });
  $("bol-close").addEventListener("click", hide);
  $("bol-reset").addEventListener("click", prefill);
  modal.querySelector(".bol-form").addEventListener("input", draw);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) hide(); });
  $("bol-png").addEventListener("click", () => {
    draw();
    $("bol-canvas").toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = "boletin-norte-" + new Intl.DateTimeFormat("en-CA", {timeZone: "America/Mexico_City"}).format(new Date()) + ".png";
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, "image/png");
  });
})();
