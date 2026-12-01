/* CLIMAPUERTO — animaciones de fondo según el clima (canvas). Lee data-weather de #weather-board. */
(() => {
  "use strict";
  const board = document.getElementById("weather-board"), cv = document.getElementById("fx");
  if (!board || !cv || !cv.getContext) return;
  const ctx = cv.getContext("2d"), R = Math.random, TAU = Math.PI * 2;
  const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  // sun/moon: intensidad · clouds: cantidad · tone: color nube · ca: opacidad nube · sp: velocidad
  const T = {
    "clear-day":{sun:1,clouds:3,tone:"255,255,255",ca:.32,sp:.1},
    "partly-cloudy-day":{sun:.75,clouds:7,tone:"255,255,255",ca:.5,sp:.16},
    "cloudy-day":{clouds:10,tone:"214,222,232",ca:.55,sp:.18},
    "rain-day":{clouds:10,tone:"150,164,180",ca:.55,sp:.22,rain:1,glass:1},
    "storm-day":{clouds:11,tone:"92,104,122",ca:.7,sp:.34,rain:1.7,glass:1,storm:1},
    "fog-day":{fog:1,clouds:2,tone:"220,228,232",ca:.25,sp:.1},
    "clear-night":{stars:1.3,moon:1,clouds:3,tone:"120,140,185",ca:.2,sp:.08},
    "cloudy-night":{stars:.5,moon:.5,clouds:8,tone:"105,124,162",ca:.42,sp:.13},
    "rain-night":{clouds:10,tone:"80,98,130",ca:.5,sp:.22,rain:1,glass:1},
    "storm-night":{clouds:11,tone:"62,76,104",ca:.65,sp:.34,rain:1.7,glass:1,storm:1},
    "fog-night":{fog:1,stars:.2,clouds:2,tone:"110,126,150",ca:.25,sp:.1},
    "norte-day":{clouds:9,tone:"170,190,200",ca:.5,sp:.9,wind:1,rain:.35},
    "norte-night":{clouds:9,tone:"96,118,140",ca:.45,sp:.8,wind:1,rain:.3,stars:.3}
  };

  let W = 0, H = 0, dpr = 1, cfg = T["clear-day"], name = "", dust = [], raf = 0, prev = 0, t = 0;
  let clouds = [], rain = [], glass = [], stars = [], streaks = [], fogs = [], shoot = null;
  let cloudImg = null, flash = 0, bolt = null, boltLife = 0, nextBolt = 3;

  const mk = (w, h, fn) => { const c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d")); return c; };
  const cloudSprite = rgb => mk(420, 190, g => {
    [[90,105,62],[170,80,76],[255,88,72],[330,108,56],[210,112,78],[130,118,52],[290,118,62]].forEach(([x,y,r]) => {
      const gr = g.createRadialGradient(x,y,r*.1,x,y,r);
      gr.addColorStop(0,`rgba(${rgb},.9)`); gr.addColorStop(.6,`rgba(${rgb},.45)`); gr.addColorStop(1,`rgba(${rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x,y,r,0,TAU); g.fill();
    });
  });
  const fogImg = mk(600, 240, g => {
    g.translate(300,120); g.scale(1,.4);
    const gr = g.createRadialGradient(0,0,10,0,0,300);
    gr.addColorStop(0,"rgba(236,243,246,.9)"); gr.addColorStop(.5,"rgba(236,243,246,.35)"); gr.addColorStop(1,"rgba(236,243,246,0)");
    g.fillStyle = gr; g.fillRect(-300,-300,600,600);
  });

  const sl = () => cfg.slant || .2;
  const mkDrop = init => ({x:R()*(W+H*sl()+120)-H*sl(), y:init?R()*H:-30, l:12+R()*20, v:650+R()*600, z:R()<.4?1:0});
  // Base del clima + modificadores combinables (viento, frío, calor) leídos de data-*.
  function compose(n) {
    const b = T[n] || T["clear-day"], c = Object.assign({slant:.2}, b), w = +board.dataset.wind || 0;
    if (w) { c.wind = w; c.sp = (b.sp || .1) * (w > 1 ? 4 : 2.4); c.slant = w > 1 ? .75 : .45; c.clouds = (b.clouds || 0) + (w > 1 ? 3 : 2); }
    if (board.dataset.cold === "1") {
      c.dust = 1; c.ca = (b.ca || .3) + .12;
      c.tone = b.rain ? "132,152,182" : (b.stars || b.moon) ? "110,132,180" : "196,214,236";
      if (b.sun) c.sun = b.sun * .6;
    }
    if (board.dataset.hot === "1" && b.sun) c.sun = Math.min(1.3, b.sun * 1.25);
    // Cielo nocturno disponible también en los temas de día: se muestra según la oscuridad gradual.
    const nightTheme = T[String(n).replace("partly-cloudy-day","cloudy-night").replace("-day","-night")];
    c.starsNight = c.stars || (nightTheme && nightTheme.stars) || 0;
    c.moonNight = c.moon || (nightTheme && nightTheme.moon) || 0;
    return c;
  }
  const mkGlass = init => ({x:R()*W, y:R()*H*.92, r:1.6+R()*4.2, fade:init?1:0, sl:0, vy:0, y0:0, wait:2+R()*16});
  const mkStreak = init => ({x:init?R()*W:-220, y:R()*H, l:70+R()*180, v:380+R()*520, a:.08+R()*.2, ph:R()*TAU});

  function setup() {
    cloudImg = cloudSprite(cfg.tone || "255,255,255");
    const k = Math.max(.55, Math.min(1.4, W / 1200));
    clouds = []; for (let i = 0, n = Math.round((cfg.clouds||0)*k); i < n; i++) clouds.push({x:R()*(W+500)-250, y:(R()*.62-.08)*H, s:.7+R()*1.1, v:.35+R()*.9, a:.45+R()*.55});
    // Estrellas con semilla fija: no cambian de lugar al reconstruir la escena.
    let seed = 7919; const SR = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    stars = []; if (cfg.starsNight) for (let i = 0, n = Math.round(W*H/7500*cfg.starsNight); i < n; i++) stars.push({x:SR()*W, y:SR()*H*.8, r:.4+SR()*1.2, ph:SR()*TAU, sp:.6+SR()*1.8});
    rain = []; if (cfg.rain && !reduce) for (let i = 0, n = Math.min(560, Math.round(W*H/4200*cfg.rain)); i < n; i++) rain.push(mkDrop(true));
    glass = []; if (cfg.glass && !reduce) for (let i = 0, n = Math.round(W*H/20000); i < n; i++) glass.push(mkGlass(true));
    streaks = []; if (cfg.wind && !reduce) for (let i = 0, n = Math.round(W/28*(cfg.wind>1?1.6:1)); i < n; i++) streaks.push(mkStreak(true));
    dust = []; if (cfg.dust && !reduce) for (let i = 0, n = Math.round(W*H/9000); i < n; i++) dust.push({x:R()*W, y:R()*H, r:.6+R()*1.4, v:6+R()*14, ph:R()*TAU});
    fogs = []; if (cfg.fog) for (let i = 0; i < 6; i++) fogs.push({x:R()*W, y:H*(.2+R()*.75), s:.8+R()*.9, v:.3+R()*.8, a:.16+R()*.16});
    shoot = null; flash = 0; bolt = null; boltLife = 0; nextBolt = 2 + R()*5;
  }

  const sky = () => W < 760 ? {x:W*.76, y:H*.09} : {x:W*.52, y:H*.2};

  function drawSun(intensity=cfg.sun) {
    const {x,y} = sky(), s = intensity, pulse = 1 + Math.sin(t*.8)*.04;
    ctx.globalCompositeOperation = "lighter";
    let g = ctx.createRadialGradient(x,y,0,x,y,Math.max(W,H)*.55);
    g.addColorStop(0,`rgba(255,226,150,${.55*s})`); g.addColorStop(.15,`rgba(255,200,110,${.28*s})`); g.addColorStop(1,"rgba(255,180,90,0)");
    ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
    ctx.save(); ctx.translate(x,y); ctx.rotate(t*.04);
    const L = Math.max(W,H)*.45, lg = ctx.createLinearGradient(0,0,0,-L);
    lg.addColorStop(0,`rgba(255,235,170,${.085*s})`); lg.addColorStop(1,"rgba(255,235,170,0)");
    ctx.fillStyle = lg;
    for (let i = 0; i < 14; i++) { ctx.rotate(TAU/14); ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-16,-L); ctx.lineTo(16,-L); ctx.closePath(); ctx.fill(); }
    ctx.restore(); ctx.globalCompositeOperation = "source-over";
    g = ctx.createRadialGradient(x,y,0,x,y,44*pulse);
    g.addColorStop(0,`rgba(255,250,225,${.95*s})`); g.addColorStop(.7,`rgba(255,226,150,${.8*s})`); g.addColorStop(1,"rgba(255,210,120,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x,y,44*pulse,0,TAU); ctx.fill();
  }
  function drawMoon(fade = 1) {
    const {x,y} = sky(), s = (cfg.moon || cfg.moonNight) * fade;
    let g = ctx.createRadialGradient(x,y,10,x,y,170);
    g.addColorStop(0,`rgba(190,210,255,${.3*s})`); g.addColorStop(1,"rgba(190,210,255,0)");
    ctx.fillStyle = g; ctx.fillRect(x-170,y-170,340,340);
    g = ctx.createRadialGradient(x-8,y-8,2,x,y,32);
    g.addColorStop(0,`rgba(255,255,248,${.95*s})`); g.addColorStop(1,`rgba(214,224,245,${.9*s})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x,y,30,0,TAU); ctx.fill();
    ctx.fillStyle = `rgba(160,175,205,${.22*s})`;
    [[-9,-4,6],[8,7,4.5],[4,-12,3.5]].forEach(([dx,dy,r]) => { ctx.beginPath(); ctx.arc(x+dx,y+dy,r,0,TAU); ctx.fill(); });
  }
  function drawStars(dt, fade = 1) {
    ctx.fillStyle = "#fff";
    for (const s of stars) { ctx.globalAlpha = (.3 + .7*(.5+.5*Math.sin(t*s.sp+s.ph))) * fade; ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (!reduce) {
      if (!shoot && R() < dt*.08) shoot = {x:W*(.25+R()*.6), y:H*R()*.25, life:0};
      if (shoot) {
        shoot.life += dt; shoot.x -= 520*dt; shoot.y += 260*dt;
        const a = Math.max(0, 1 - shoot.life/.9);
        ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.6; ctx.beginPath();
        ctx.moveTo(shoot.x,shoot.y); ctx.lineTo(shoot.x+90,shoot.y-45); ctx.stroke();
        if (a <= 0) shoot = null;
      }
    }
  }
  function drawClouds(dt) {
    for (const c of clouds) {
      c.x += c.v*cfg.sp*60*dt; if (c.x > W + 40) c.x = -420*c.s - 40;
      ctx.globalAlpha = Math.min(1, cfg.ca*c.a); ctx.drawImage(cloudImg, c.x, c.y, 420*c.s, 190*c.s);
    }
    ctx.globalAlpha = 1;
  }
  function drawFog(dt) {
    for (const f of fogs) {
      f.x += f.v*18*dt; const w = W*.9*f.s; if (f.x > W) f.x = -w;
      ctx.globalAlpha = f.a; ctx.drawImage(fogImg, f.x, f.y - H*.17, w, H*.34);
    }
    ctx.globalAlpha = 1;
  }
  function drawRain(dt) {
    ctx.lineCap = "round";
    for (const z of [0,1]) {
      ctx.beginPath(); ctx.lineWidth = z ? 1.4 : .9;
      ctx.strokeStyle = z ? "rgba(215,232,248,.5)" : "rgba(200,220,240,.25)";
      for (const d of rain) if (d.z === z) { ctx.moveTo(d.x,d.y); ctx.lineTo(d.x + d.l*sl(), d.y + d.l); }
      ctx.stroke();
    }
    for (const d of rain) { d.y += d.v*dt; d.x += d.v*sl()*dt; if (d.y > H + 30) Object.assign(d, mkDrop(false)); }
  }
  function drawGlass(dt) {
    for (let i = 0; i < glass.length; i++) {
      const d = glass[i]; d.fade = Math.min(1, d.fade + dt*.6);
      if (!d.sl) {
        d.wait -= dt;
        if (d.wait <= 0) { if (d.r > 2.6) { d.sl = 1; d.vy = 22 + R()*40; d.y0 = d.y; } else { glass[i] = mkGlass(false); continue; } }
      } else {
        if (R() < dt*.9) d.vy = R() < .4 ? 5 : 30 + R()*50;
        d.y += d.vy*dt; d.y0 = Math.max(d.y0, d.y - 120);
        if (d.y > H + 10) { glass[i] = mkGlass(false); continue; }
      }
      ctx.globalAlpha = d.fade;
      if (d.sl) { ctx.strokeStyle = "rgba(255,255,255,.07)"; ctx.lineWidth = d.r*.8; ctx.beginPath(); ctx.moveTo(d.x,d.y0); ctx.lineTo(d.x,d.y); ctx.stroke(); }
      ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.arc(d.x,d.y,d.r,0,TAU); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = .8; ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.arc(d.x-d.r*.3, d.y-d.r*.35, d.r*.28, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawStreaks(dt) {
    ctx.lineWidth = 1.2; ctx.lineCap = "round";
    for (const s of streaks) {
      s.x += s.v*dt; if (s.x > W) Object.assign(s, mkStreak(false));
      ctx.strokeStyle = `rgba(235,245,255,${s.a})`; ctx.beginPath(); ctx.moveTo(s.x,s.y);
      ctx.quadraticCurveTo(s.x + s.l*.5, s.y + Math.sin(t*3 + s.ph)*6, s.x + s.l, s.y); ctx.stroke();
    }
  }
  function drawDust(dt) {
    ctx.fillStyle = "rgba(235,246,255,.55)";
    for (const d of dust) {
      d.y += d.v*dt; d.x += Math.sin(t*.6 + d.ph)*10*dt; if (d.y > H) { d.y = -4; d.x = R()*W; }
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill();
    }
  }
  function makeBolt() {
    const path = (x, y, n, bias) => { const p = [[x,y]]; for (let i = 0; i < n; i++) { x += (R()-.5)*60 + bias; y += H*(.05 + R()*.05); p.push([x,y]); } return p; };
    const main = path(W*(.15 + R()*.55), -10, 10, (R()-.5)*20);
    bolt = [{p:main, w:2.6}];
    for (let k = 0; k < 2; k++) { const [bx,by] = main[2 + Math.floor(R()*6)]; bolt.push({p:path(bx,by,3+Math.floor(R()*3),(R()<.5?-1:1)*25), w:1.3}); }
    bolt.re = 0; boltLife = .24; flash = 1;
  }
  function drawLightning(dt) {
    nextBolt -= dt; if (nextBolt <= 0) { makeBolt(); nextBolt = 4 + R()*9; }
    if (boltLife > 0 && bolt) {
      boltLife -= dt; const k = Math.max(0, boltLife/.24);
      ctx.save(); ctx.lineJoin = "round"; ctx.shadowColor = "rgba(150,190,255,.95)"; ctx.shadowBlur = 22;
      ctx.strokeStyle = `rgba(240,246,255,${.5 + .5*k})`;
      for (const b of bolt) { ctx.lineWidth = b.w; ctx.beginPath(); b.p.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.stroke(); }
      ctx.restore();
      if (boltLife < .12 && !bolt.re) { bolt.re = 1; flash = Math.max(flash, .55); }
    }
    if (flash > .01) { ctx.fillStyle = `rgba(185,208,255,${flash*.3})`; ctx.fillRect(0,0,W,H); flash *= Math.pow(.02, dt); }
  }

  function draw(dt) {
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
    // Con la oscuridad gradual: estrellas desde el crepúsculo, luna con la noche ya cerrada.
    const L = window.CLIMAPUERTO_SKY || { night: (cfg.stars || cfg.moon) ? 1 : 0 };
    const starFade = cfg.stars ? 1 : Math.max(0, Math.min(1, (L.night - .35) / .5));
    const moonFade = cfg.moon ? 1 : Math.max(0, Math.min(1, (L.night - .5) / .4));
    if (stars.length && starFade > .01) drawStars(dt, starFade);
    if ((cfg.moon || cfg.moonNight) && moonFade > .01) drawMoon(moonFade);
    const solarElevation=window.CLIMAPUERTO_SOLAR_ELEVATION?window.CLIMAPUERTO_SOLAR_ELEVATION(new Date()):6;
    // El resplandor solar se desvanece desde la hora dorada hasta desaparecer bajo el horizonte.
    const twilight=Math.max(0,Math.min(1,(solarElevation+6)/8));
    const sunIntensity=(cfg.sun||0)*twilight;
    if (sunIntensity>.012) drawSun(sunIntensity);
    drawClouds(dt);
    if (cfg.fog) drawFog(dt);
    // Lluvia global: se dibuja en el overlay fijo de viewport.
    if (glass.length) drawGlass(dt);
    // Viento global: se dibuja en el overlay fijo de viewport.
    if (dust.length) drawDust(dt);
    if (cfg.storm && !reduce) drawLightning(dt);
  }

  function loop(ts) { raf = requestAnimationFrame(loop); const dt = Math.min(.05, Math.max(0, (ts - prev)/1000)); prev = ts; t += dt; draw(dt); }
  const start = () => { if (reduce) { draw(0); return; } if (!raf) { prev = performance.now(); raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());

  function resize() {
    const r = board.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr);
    setup(); if (reduce) draw(0);
  }
  const keyOf = () => [board.dataset.weather, board.dataset.wind || 0, board.dataset.cold || 0, board.dataset.hot || 0].join("|");
  function apply(instant) {
    const k = keyOf(); if (k === name) return;
    name = k; cfg = compose(board.dataset.weather);
    if (instant || reduce) { setup(); if (reduce) draw(0); return; }
    cv.classList.add("swap");
    setTimeout(() => { setup(); cv.classList.remove("swap"); }, 420);
  }

  apply(true);
  let rt = 0;
  new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(resize, 120); }).observe(board);
  new MutationObserver(() => apply()).observe(board, {attributes:true, attributeFilter:["data-weather","data-wind","data-cold","data-hot"]});
  resize(); start();
})();

/* CLIMAPUERTO · CAPA GLOBAL DE VIENTO Y LLUVIA
   Solo partículas atmosféricas: no mueve el sol ni las nubes del panel. */
(() => {
  "use strict";
  const board=document.getElementById("weather-board"); if(!board) return;
  const canvas=document.createElement("canvas"); canvas.id="clima-global-atmosphere";
  canvas.setAttribute("aria-hidden","true");
  Object.assign(canvas.style,{position:"fixed",inset:"0",width:"100vw",height:"100vh",zIndex:"900",pointerEvents:"none",opacity:"1",mixBlendMode:"normal"});
  document.body.appendChild(canvas); const ctx=canvas.getContext("2d"); if(!ctx) return;
  const R=Math.random; let W=0,H=0,D=1,raf=0,last=0,t=0,wind=[],rain=[],mode="",reduce=!!(matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
  const state=()=>{const weather=board.dataset.weather||"clear-day",windLevel=+(board.dataset.wind||0),north=weather==="norte-day"||weather==="norte-night";return {weather,windy:north||windLevel>0,rainy:/rain|storm/.test(weather)||north,strong:/storm/.test(weather),windLevel};};
  const setup=()=>{const s=state();mode=[s.weather,s.windLevel].join("|");const wc=s.windy&&!reduce?Math.round(W/(s.strong?15:24)):0,rc=s.rainy&&!reduce?Math.min(420,Math.round(W*H/(s.strong?3200:5200))):0;wind=Array.from({length:wc},()=>({x:R()*W,y:R()*H,len:35+R()*105,speed:(s.strong?210:125)+R()*180,amp:2+R()*7,phase:R()*6.283,alpha:.13+R()*.19,width:.8+R()*.8}));rain=Array.from({length:rc},()=>({x:R()*(W+180)-90,y:R()*H,len:9+R()*(s.strong?18:13),speed:(s.strong?650:430)+R()*320,width:.8+R()*.8,alpha:.17+R()*.2}));};
  const resize=()=>{W=Math.max(1,innerWidth);H=Math.max(1,innerHeight);D=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(W*D);canvas.height=Math.round(H*D);ctx.setTransform(D,0,0,D,0,0);setup();};
  const draw=dt=>{ctx.clearRect(0,0,W,H);const s=state();if(s.windy&&!reduce){for(const p of wind){p.x+=p.speed*dt;p.y+=Math.sin(t*1.25+p.phase)*13*dt;if(p.x>W+p.len){p.x=-p.len;p.y=R()*H;}const g=ctx.createLinearGradient(p.x,p.y,p.x+p.len,p.y);g.addColorStop(0,"rgba(104,143,164,0)");g.addColorStop(.35,"rgba(112,151,173,"+p.alpha+")");g.addColorStop(.75,"rgba(153,181,196,"+(p.alpha*.8)+")");g.addColorStop(1,"rgba(104,143,164,0)");ctx.strokeStyle=g;ctx.lineWidth=p.width;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.bezierCurveTo(p.x+p.len*.28,p.y-p.amp,p.x+p.len*.7,p.y+p.amp,p.x+p.len,p.y);ctx.stroke();}}
    if(s.rainy&&!reduce){ctx.lineCap="round";for(const p of rain){p.y+=p.speed*dt;p.x+=p.speed*dt*(s.strong?.19:.11);if(p.y>H+25){p.y=-p.len-R()*50;p.x=R()*(W+120)-60;}if(p.x>W+30)p.x=-30;ctx.strokeStyle="rgba(91,133,158,"+p.alpha+")";ctx.lineWidth=p.width;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+(s.strong?5:3),p.y+p.len);ctx.stroke();}}};
  const loop=ts=>{raf=requestAnimationFrame(loop);const dt=Math.min(.04,Math.max(0,(ts-last)/1000));last=ts;t+=dt;const s=state(),next=[s.weather,s.windLevel].join("|");if(next!==mode)setup();draw(dt);};
  const start=()=>{if(reduce){draw(0);return;}if(!raf){last=performance.now();raf=requestAnimationFrame(loop);}};
  const stop=()=>{cancelAnimationFrame(raf);raf=0;};
  new ResizeObserver(resize).observe(document.documentElement);
  new MutationObserver(()=>{const s=state(),next=[s.weather,s.windLevel].join("|");if(next!==mode)setup();}).observe(board,{attributes:true,attributeFilter:["data-weather","data-wind"]});
  document.addEventListener("visibilitychange",()=>document.hidden?stop():start());resize();start();
})();