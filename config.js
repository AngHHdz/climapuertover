/* CLIMAPUERTO configuration. Open-Meteo is public and does not require an API key. */
window.CLIMAPUERTO_CONFIG = {
  weatherApiUrl: "https://api.open-meteo.com/v1/forecast?latitude=19.208333&longitude=-96.133333&current=temperature_2m%2Capparent_temperature%2Crelative_humidity_2m%2Cis_day%2Cprecipitation%2Crain%2Cshowers%2Ccloud_cover%2Cweather_code%2Cpressure_msl%2Cwind_speed_10m%2Cwind_direction_10m%2Cwind_gusts_10m&hourly=temperature_2m%2Capparent_temperature%2Crelative_humidity_2m%2Cprecipitation_probability%2Cprecipitation%2Cweather_code%2Ccloud_cover%2Cwind_speed_10m%2Cwind_direction_10m%2Cwind_gusts_10m%2Cvisibility%2Cis_day&daily=weather_code%2Ctemperature_2m_max%2Ctemperature_2m_min%2Cprecipitation_sum%2Cprecipitation_probability_max%2Cwind_speed_10m_max%2Cwind_gusts_10m_max&timezone=America%2FMexico_City&forecast_days=5",
  marineApiUrl: "https://marine-api.open-meteo.com/v1/marine?latitude=19.20&longitude=-96.12&current=wave_height%2Cwave_direction%2Cwave_period%2Cswell_wave_height%2Cswell_wave_direction%2Cswell_wave_period&hourly=wave_height%2Cwave_direction%2Cwave_period%2Cswell_wave_height%2Cswell_wave_direction%2Cswell_wave_period&timezone=America%2FMexico_City&forecast_days=3&cell_selection=sea",
  portStatusApiUrl: "",
  // Consulta directa MEDI-PORT mediante Cloudflare Worker (refresco en vivo cada 60 s).
  buquesLiveUrl: "https://climapuerto-buques-autos.angel-hernandezzh.workers.dev/",
  // Estado del puerto en vivo: despliega worker/puerto-estado.js en Cloudflare y pega aquí su URL.
  // Vacío = se usa bitacora.json de GitHub y se marca "Sin confirmar" si la lectura tiene más de 2 h.
  portLiveUrl: "https://climapuerto-estado-puerto.angel-hernandezzh.workers.dev/",
  officialAlertsApiUrl: "https://climapuerto-alertas-veracruz.angel-hernandezzh.workers.dev/alerts"
};
