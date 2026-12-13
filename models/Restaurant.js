const mongoose = require('mongoose');

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/; // "HH:MM"

const restaurantSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    address: { type: String, default: '' },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    // Same opening hours every day (kept simple). If openTime === closeTime the
    // restaurant is open 24 hours. Overnight hours like 18:00 - 02:00 also work.
    openTime: { type: String, default: '09:00', match: TIME },
    closeTime: { type: String, default: '22:00', match: TIME },
  },
  { timestamps: true }
);

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

// Current minutes since midnight in the restaurant's time zone.
// Servers like Render run on UTC, so we convert to local time (Pakistan by default).
function localMinutes(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: process.env.TIMEZONE || 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return get('hour') * 60 + get('minute');
}

restaurantSchema.methods.isOpenNow = function (now = new Date()) {
  const current = localMinutes(now);
  const open = toMinutes(this.openTime);
  const close = toMinutes(this.closeTime);
  if (open === close) return true; // 24 hours
  if (open < close) return current >= open && current < close;
  return current >= open || current < close; // closes after midnight
};

module.exports = mongoose.model('Restaurant', restaurantSchema);
