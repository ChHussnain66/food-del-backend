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

restaurantSchema.methods.isOpenNow = function (now = new Date()) {
  const current = now.getHours() * 60 + now.getMinutes();
  const open = toMinutes(this.openTime);
  const close = toMinutes(this.closeTime);
  if (open === close) return true; // 24 hours
  if (open < close) return current >= open && current < close;
  return current >= open || current < close; // closes after midnight
};

module.exports = mongoose.model('Restaurant', restaurantSchema);
