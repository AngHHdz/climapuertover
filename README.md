# CLIMAPUERTO

Dashboard meteorológico del Puerto de Veracruz, con interfaz adaptable, ilustraciones locales y animaciones visuales por condición meteorológica.

## Publicación

El sitio se publica en **Cloudflare Pages** desde la rama `main` de este repositorio.

- URL pública: https://climaptover.pages.dev
- Proyecto Cloudflare Pages: `climaptover`
- Directorio de salida: raíz del repositorio (`/`)
- Comando de compilación: no requerido (sitio estático)

Los cambios enviados a `main` deben activar una nueva publicación automática en Cloudflare Pages.

## Fuente meteorológica

**Open-Meteo** es la fuente meteorológica de CLIMAPUERTO. El navegador consulta directamente su API pública, sin API Key ni intermediarios meteorológicos propietarios.

Se solicitan datos para el Puerto de Veracruz mediante coordenadas aproximadas (19.2000, -96.1400), zona horaria `America/Mexico_City` y pronóstico de cinco días.

Variables utilizadas:

- Condiciones actuales: temperatura, sensación térmica, humedad, precipitación, código meteorológico, presión, viento, dirección y rachas.
- Pronóstico horario: temperatura, sensación térmica, humedad, probabilidad y acumulado de precipitación, condición meteorológica, viento, dirección, rachas, visibilidad e indicador día/noche.
- Pronóstico diario: condición meteorológica, temperaturas máxima y mínima, precipitación y viento máximo.

La interfaz traduce los códigos meteorológicos de WMO a descripciones en español y selecciona las ilustraciones locales de `CLIMA/`.

**Atribución:** datos meteorológicos proporcionados por [Open-Meteo](https://open-meteo.com/). Consulta sus [términos](https://open-meteo.com/en/terms) para conocer las condiciones de uso, especialmente si el proyecto se utiliza comercialmente.

## Actualización y disponibilidad

- El navegador actualiza los datos cada 10 minutos mientras la página está abierta.
- No se realiza una búsqueda de localidad en cada actualización: las coordenadas están configuradas directamente.
- Si la API falla, se registra el error en la consola y la interfaz informa que no pudo actualizar el clima.

## Archivos principales

- `index.html`: estructura del dashboard.
- `styles.css`: diseño panorámico y responsive.
- `app.js`: consulta, normalización y renderizado de Open-Meteo.
- `config.js`: URL pública de Open-Meteo y endpoints opcionales.
- `fx.js`: efectos ambientales de fondo.
- `CLIMA/`: ilustraciones de las condiciones meteorológicas.

## Seguridad

Open-Meteo no requiere API Key para este endpoint. No agregues credenciales al código del navegador.

## Estado operativo portuario

El estado de apertura, cierre o restricciones no se infiere de los datos meteorológicos. Para mostrarlo se necesita conectar una fuente oficial de Capitanía de Puerto o autoridad portuaria. Hasta entonces no debe presentarse como confirmado.

## Localidades futuras

La estructura puede ampliarse para otras localidades agregando sus coordenadas y parámetros meteorológicos correspondientes.

## Operación portuaria: fuentes, Workers y actualización

| Dato | Fuente en vivo (Worker) | Respaldo |
|---|---|---|
| Estado de navegación | `worker/puerto-estado.js` → `portLiveUrl` | `bitacora.json` (repo `consultasclimaver`) |
| Buques automotrices | `worker/buques-autos.js` → `buquesLiveUrl` | `buques-autos.json` (repo `consultasclimaver`) |

- Los Workers consultan MEDI-PORT/CALT en el momento (caché de 1–2 min). Si no están configurados o fallan, la página usa el JSON de GitHub.
- Un respaldo con más de 2 h (estado del puerto) o 1 h (buques) **no se presenta como actual**: se muestra "Sin confirmar" / "⚠ Dato desactualizado".
- Los cron de GitHub Actions pueden retrasarse horas. `worker/trigger-scrape.js` (Cron Trigger de Cloudflare) lanza el workflow cada 10 min de forma puntual.
- **Fotos de buques:** se resuelven por IMO: tabla curada en `buques.js` y, si no existe, Wikimedia Commons (categoría `IMO <n>` o búsqueda que contenga el IMO). Se guardan en `localStorage` y enlazan a su ficha con autor y licencia. Sin IMO o sin foto verificada se muestra 🚢.

## Cielo según la hora (cielo.js)
- La oscuridad, las estrellas, la luna y el resplandor del atardecer/amanecer se calculan con la elevación del sol en el puerto (no con `is_day` de la API).
- El tablero oscurece poco a poco desde que el sol baja (≈3° sobre el horizonte) hasta la noche cerrada (6° bajo el horizonte); en ese rango el texto y las tarjetas pasan a la paleta nocturna. La fotografía del puerto se mantiene visible.
- Vista previa de cualquier hora: `index.html?simular=18:30` (sigue avanzando) o `?simular=18:30,fijo` (congelada). Hora de Veracruz.
