# CLIMAPUERTO

Panel web responsive para monitoreo meteorológico de Veracruz y seguimiento del estado operativo portuario.

## Estructura

- `index.html`: interfaz.
- `styles.css`: diseño adaptable.
- `fx.js`: animaciones de fondo (canvas) según el clima: sol, nubes, lluvia, gotas en el cristal, tormenta con relámpagos, niebla, estrellas, viento.
- `app.js`: renderizado, selección de ilustraciones y consumo de endpoints.
- `config.js`: URLs públicas de los servicios intermedios.
- `CLIMA/`: ilustraciones meteorológicas del proyecto.

## Publicación

Este proyecto es estático y puede publicarse con GitHub Pages:

1. En GitHub abre **Settings → Pages**.
2. En **Build and deployment**, selecciona **Deploy from a branch**.
3. Selecciona la rama `main` y la carpeta `/ (root)`.
4. Guarda y espera a que GitHub Pages publique el sitio.

## Integración Meteored

La documentación de Meteored indica que el acceso API requiere registro y proporciona rutas JSON/XML con predicción diaria y horaria. El identificador de afiliado y cualquier credencial deben permanecer en el servidor; nunca se deben incluir en `config.js` ni en JavaScript del navegador.

Documentación: https://www.meteored.mx/documentacion_api/es/manual_latam.pdf

### Proxy requerido

Configura un servicio backend (por ejemplo, Cloudflare Worker) que:

1. Guarde el identificador de afiliado/API como secreto.
2. Consulte la URL JSON de predicción horaria de Veracruz generada desde el panel de usuario Meteored.
3. Normalice la respuesta al contrato que consume este frontend.
4. Permita CORS únicamente desde el dominio publicado.
5. Actualice caché cada 10 minutos y devuelva `Cache-Control` apropiado.

Contrato JSON esperado por `app.js`:

```json
{
  "updated_at": "2026-11-23T12:00:00-06:00",
  "current": {
    "temperature_c": 26,
    "feels_like_c": 24,
    "description": "Nubes y claros",
    "wind_kmh": 18,
    "wind_direction": "Norte",
    "gust_kmh": 28,
    "humidity": 78,
    "pressure_hpa": 1014,
    "visibility_km": 15,
    "precipitation_probability": 20
  },
  "hourly": [
    {"time_label":"13:00","temperature_c":26,"description":"Nubes y claros","wind_kmh":18}
  ],
  "daily": [
    {"day":"Lun","description":"Nubes y claros","max_c":28,"min_c":22}
  ]
}
```

El ejemplo es únicamente el formato de integración, no contiene observaciones reales.

Cuando el Worker esté desplegado, agrega su URL en `config.js` como `weatherApiUrl`.

## Estado operativo del puerto

El estado de apertura, cierre o restricciones debe venir de una fuente oficial autorizada (Capitanía de Puerto / autoridad portuaria). No se deduce automáticamente de la velocidad del viento ni de Meteored.

El endpoint opcional `portStatusApiUrl` debe devolver:

```json
{
  "status": "Sin confirmación",
  "status_label": "SIN CONFIRMACIÓN",
  "description": "No hay comunicado oficial conectado.",
  "weather_condition": "Viento y oleaje por verificar",
  "notice": "Sin aviso oficial",
  "updated_at": "2026-11-23T12:00:00-06:00"
}
```

## Localidades futuras

La estructura permite incorporar otras localidades ampliando la configuración de ubicaciones y pasando el identificador de localidad al proxy, sin exponer credenciales al navegador.


## Avisos de Protección Civil de Veracruz

La sección de avisos consume el feed público del blog de Meteorología SPCVer mediante el Cloudflare Worker `climapuerto-alertas-veracruz`:

- Endpoint: `https://climapuerto-alertas-veracruz.angel-hernandezzh.workers.dev/alerts`
- Fuente: `https://meteorologiaspcver.blogspot.com/`
- Cuenta X: `https://x.com/spcver_met`
- El Worker consulta el feed de publicaciones, identifica entradas sobre Alerta Gris, Aviso Especial, SIAT-VER y eventos de Norte, y devuelve enlaces a la publicación original.
- La etiqueta de aviso reciente considera publicaciones de hasta cinco días; no equivale a una confirmación de vigencia oficial. Revisar siempre el comunicado original y su fecha/fase.
- El endpoint aplica CORS para el sitio estático y caché de cinco minutos.

La cuenta de Protección Civil Estatal también se enlaza desde la interfaz: `https://x.com/PCEstatalVer`. La extracción automatizada se limita al feed público de Meteorología SPCVer; no se interpreta el silencio del feed como ausencia de riesgo.
