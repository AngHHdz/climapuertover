# CLIMAPUERTO

Dashboard meteorológico de Veracruz, con interfaz adaptable y animaciones visuales por condición meteorológica.

## Fuente meteorológica

**Meteored Business API** es la única fuente de datos meteorológicos de la interfaz. El navegador consulta el Cloudflare Worker configurado en `config.js`; la API Key de Meteored permanece como secreto en Cloudflare.

El Worker consulta:

- `/api/forecast/v2/hourly/{hash}`: pronóstico horario de Meteored.
- `/api/forecast/v2/daily/{hash}`: pronóstico diario de Meteored.
- `/api/doc/v1/forecast/symbol`: catálogo oficial de símbolos y descripciones.

La aplicación toma las descripciones del catálogo de símbolos de Meteored para mostrar la condición en español y seleccionar las ilustraciones. Los fondos y efectos visuales se eligen a partir de esa misma descripción, el indicador día/noche y el viento. No se usan códigos de condición de Open-Meteo.

## Archivos

- `index.html`: estructura del dashboard.
- `styles.css`: diseño panorámico y responsive.
- `app.js`: normalización y renderizado de respuestas Meteored.
- `config.js`: endpoint público del Worker, sin credenciales.
- `fx.js`: efectos ambientales de fondo.
- `CLIMA/`: ilustraciones de las condiciones meteorológicas.

## Configuración segura

En `config.js` solo debe estar la URL pública del Worker. Nunca agregues la API Key de Meteored al repositorio ni al código del navegador.

Endpoint actual:
`https://climapuerto-meteored-veracruz.angel-hernandezzh.workers.dev/weather`

Comprobación del Worker:
`https://climapuerto-meteored-veracruz.angel-hernandezzh.workers.dev/health`

## Publicación con GitHub Pages

1. Abre **Settings → Pages** en el repositorio.
2. Selecciona **Deploy from a branch**.
3. Elige la rama `main` y la carpeta `/(root)`.
4. Guarda y espera la publicación.

## Estado operativo portuario

El estado de apertura, cierre o restricciones no se infiere de Meteored. Para mostrarlo se necesita conectar una fuente oficial de Capitanía de Puerto o autoridad portuaria. Hasta entonces no debe presentarse como confirmado.

## Localidades futuras

La estructura puede ampliarse para otras localidades usando un hash de ubicación de Meteored por cada destino y manteniendo la API Key exclusivamente en el Worker.
