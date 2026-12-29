// Dónde está el sol en un instante y un lugar dados (aproximación de la NOAA, error menor a 0,5°).
// Sin ubicación se usa el ecuador y la zona horaria del equipo: amanece cerca de las 6 y anochece cerca de las 18.
const RAD = Math.PI / 180;
export function sunAt(date, { lat: LAT, lon: LON } = { lat: 0, lon: -date.getTimezoneOffset() / 4 }) {
  const d = date / 864e5 - 10957.5; // días desde el 1/1/2000 a mediodía UTC
  const g = (357.529 + 0.98560028 * d) * RAD, L = (280.459 + 0.98564736 * d) * RAD;
  const lon = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, tilt = 23.439 * RAD;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(lon), Math.cos(lon)), dec = Math.asin(Math.sin(tilt) * Math.sin(lon));
  const hour = (280.46061837 + 360.98564736629 * d + LON) * RAD - ra, lat = LAT * RAD;
  return {
    altitude: Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour)) / RAD,
    east: -Math.cos(dec) * Math.sin(hour), // 1 = al ras por el este, −1 = por el oeste
  };
}
