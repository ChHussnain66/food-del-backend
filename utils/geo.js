// Haversine formula: straight-line distance between two GPS points in km
function isValidCoordinates(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth radius in km
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Fee = base fee + distance x rate per km, kept between a minimum and maximum
// Example: Rs 100 + Rs 30 per km -> a 6 km delivery costs Rs 280
function deliveryFee(km) {
  const base = Number(process.env.BASE_FEE ?? 100);
  const rate = Number(process.env.PER_KM_RATE ?? 30);
  const min = Number(process.env.MIN_FEE ?? 100);
  const max = Number(process.env.MAX_FEE ?? 600);
  const fee = Math.min(Math.max(base + km * rate, min), max);
  return Math.round(fee); // whole rupees
}

const round2 = (n) => Math.round(n * 100) / 100;

module.exports = { isValidCoordinates, distanceKm, deliveryFee, round2 };
