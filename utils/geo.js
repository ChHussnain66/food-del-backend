// Haversine formula: straight-line distance between two GPS points in km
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
// Example: base 2.00 + 0.50 per km -> a 6 km delivery costs 5.00
function deliveryFee(km) {
  const base = Number(process.env.BASE_FEE ?? 2);
  const rate = Number(process.env.PER_KM_RATE ?? 0.5);
  const min = Number(process.env.MIN_FEE ?? 2);
  const max = Number(process.env.MAX_FEE ?? 20);
  const fee = Math.min(Math.max(base + km * rate, min), max);
  return round2(fee);
}

const round2 = (n) => Math.round(n * 100) / 100;

module.exports = { distanceKm, deliveryFee, round2 };
