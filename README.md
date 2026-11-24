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
