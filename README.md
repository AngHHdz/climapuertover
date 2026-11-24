# CLIMAPUERTO

Dashboard meteorológico de Veracruz, con interfaz adaptable y animaciones visuales por condición meteorológica.

## Publicación

El sitio se publica en **Cloudflare Pages** desde la rama `main` de este repositorio.

- URL pública: https://climaptover.pages.dev
- Proyecto Cloudflare Pages: `climaptover`
- Directorio de salida: raíz del repositorio (`/`)
- Comando de compilación: no requerido (sitio estático)

Los cambios enviados a `main` deben activar una nueva publicación automática en Cloudflare Pages.

## Fuente meteorológica

**Meteored Business API** es la única fuente de datos meteorológicos de la interfaz. El navegador consulta el Cloudflare Worker configurado en `config.js`; la API Key de Meteored permanece como secreto en Cloudflare.

El Worker consulta:

- `/api/forecast/v2/hourly/{hash}`: pronóstico horario de Meteored.
- `/api/forecast/v2/daily/{hash}`: pronóstico diario de Meteored.
- `/api/doc/v1/forecast/symbol`: catálogo oficial de símbolos y descripciones.

La aplicación toma las descripciones del catálogo de símbolos de Meteored para mostrar la condición en español y seleccionar las ilustraciones. Los fondos y efectos visuales se eligen a partir de esa misma descripción, el indicador día/noche y el viento.

## Archivos

- `index.html`: estructura del dashboard.
- `styles.css`: diseño panorámico y responsive.
- `app.js`: normalización y renderizado de respuestas Meteored.
- `config.js`: endpoints públicos, sin credenciales.
- `fx.js`: efectos ambientales de fondo.
- `CLIMA/`: ilustraciones de las condiciones meteorológicas.

## Configuración segura

En `config.js` solo deben estar las URL públicas de los Workers. Nunca agregues la API Key de Meteored al repositorio ni al código del navegador.

Endpoint meteorológico:
`https://climapuerto-meteored-veracruz.angel-hernandezzh.workers.dev/weather`

Comprobación del Worker:
`https://climapuerto-meteored-veracruz.angel-hernandezzh.workers.dev/health`

## Estado operativo portuario

El estado de apertura, cierre o restricciones no se infiere de Meteored. Para mostrarlo se necesita conectar una fuente oficial de Capitanía de Puerto o autoridad portuaria. Hasta entonces no debe presentarse como confirmado.

## Localidades futuras

La estructura puede ampliarse para otras localidades usando un hash de ubicación de Meteored por cada destino y manteniendo la API Key exclusivamente en el Worker.
