/* CLIMAPUERTO configuration. Open-Meteo is public and does not require an API key. */
window.CLIMAPUERTO_CONFIG = {
  weatherApiUrl: "https://api.open-meteo.com/v1/forecast?latitude=19.208333&longitude=-96.133333&current=temperature_2m%2Capparent_temperature%2Crelative_humidity_2m%2Cis_day%2Cprecipitation%2Crain%2Cshowers%2Ccloud_cover%2Cweather_code%2Cpressure_msl%2Cwind_speed_10m%2Cwind_direction_10m%2Cwind_gusts_10m&hourly=temperature_2m%2Capparent_temperature%2Crelative_humidity_2m%2Cprecipitation_probability%2Cprecipitation%2Cweather_code%2Ccloud_cover%2Cwind_speed_10m%2Cwind_direction_10m%2Cwind_gusts_10m%2Cvisibility%2Cis_day&daily=weather_code%2Ctemperature_2m_max%2Ctemperature_2m_min%2Cprecipitation_sum%2Cprecipitation_probability_max%2Cwind_speed_10m_max%2Cwind_gusts_10m_max&timezone=America%2FMexico_City&forecast_days=5",
  portStatusApiUrl: "",
  officialAlertsApiUrl: "https://climapuerto-alertas-veracruz.angel-hernandezzh.workers.dev/alerts"
};
