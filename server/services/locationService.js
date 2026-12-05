const config = require('../config/env');

/**
 * Normalize a location payload (string or object) into the User.location schema shape.
 */
function normalizeLocationInput(input) {
  if (!input) {
    return null;
  }

  if (typeof input === 'string') {
    const cleaned = input.trim();
    const parts = cleaned
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    return {
      city: parts[0] || cleaned,
      state: parts.length >= 3 ? parts[1] : '',
      country: parts.length >= 2 ? parts[parts.length - 1] : '',
      formatted: cleaned,
      coordinates: { lat: null, lng: null },
    };
  }

  if (typeof input === 'object') {
    const city = (input.city || '').trim();
    const state = (input.state || '').trim();
    const country = (input.country || '').trim();
    const formatted = (
      input.formatted ||
      [city, state, country].filter(Boolean).join(', ')
    ).trim();

    const latRaw = input.coordinates?.lat ?? input.lat;
    const lngRaw = input.coordinates?.lng ?? input.lng;

    return {
      city,
      state,
      country,
      formatted,
      coordinates: {
        lat: typeof latRaw === 'number' && !Number.isNaN(latRaw) ? latRaw : null,
        lng: typeof lngRaw === 'number' && !Number.isNaN(lngRaw) ? lngRaw : null,
      },
    };
  }

  return null;
}

/**
 * Optional Google Maps Geocoding helper when GOOGLE_MAPS_API_KEY is configured.
 * Falls back gracefully without throwing if key is absent or network fails.
 */
async function geocodeIfConfigured(locationObj) {
  if (
    !config.googleMapsApiKey ||
    !locationObj?.formatted ||
    (locationObj.coordinates?.lat !== null && locationObj.coordinates?.lng !== null)
  ) {
    return locationObj;
  }

  try {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', locationObj.formatted);
    url.searchParams.set('key', config.googleMapsApiKey);

    const response = await fetch(url.toString());
    if (!response.ok) return locationObj;
    const data = await response.json();

    const first = data?.results?.[0];
    if (first?.geometry?.location) {
      return {
        ...locationObj,
        formatted: first.formatted_address || locationObj.formatted,
        coordinates: {
          lat: first.geometry.location.lat,
          lng: first.geometry.location.lng,
        },
      };
    }
  } catch {
    // Location geocoding is strictly optional; ignore transient external errors
  }

  return locationObj;
}

/**
 * Calculate great-circle distance in kilometers between two { lat, lng } points.
 */
function calculateDistanceKm(coordsA, coordsB) {
  if (
    coordsA?.lat == null ||
    coordsA?.lng == null ||
    coordsB?.lat == null ||
    coordsB?.lng == null
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(coordsB.lat - coordsA.lat);
  const dLng = toRad(coordsB.lng - coordsA.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(coordsA.lat)) *
      Math.cos(toRad(coordsB.lat)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

module.exports = {
  normalizeLocationInput,
  geocodeIfConfigured,
  calculateDistanceKm,
};
