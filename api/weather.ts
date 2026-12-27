import { createVercelJsonHandler, handleWeather } from './_lib/core';

export default createVercelJsonHandler('GET', async (req) => {
  let lat = req.query?.lat;
  let lon = req.query?.lon;
  if ((lat === undefined || lon === undefined) && req.url) {
    try {
      const parsedUrl = new URL(req.url, 'http://localhost');
      lat = lat ?? parsedUrl.searchParams.get('lat') ?? undefined;
      lon = lon ?? parsedUrl.searchParams.get('lon') ?? undefined;
    } catch {
      // Ignore malformed URL fallback
    }
  }
  const latVal = Array.isArray(lat) ? lat[0] : lat;
  const lonVal = Array.isArray(lon) ? lon[0] : lon;
  return handleWeather(latVal, lonVal);
});
