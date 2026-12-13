const mongoose = require('mongoose');

// One collection for all three roles. The rider-only fields are simply unused
// for customers and restaurant owners.
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true }, // bcrypt hash, never the plain password
    phone: { type: String, default: '' },
    role: { type: String, enum: ['customer', 'restaurant', 'rider'], required: true },

    // ---- rider only ----
    isAvailable: { type: Boolean, default: false }, // true = free, false = busy / off duty
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    locationUpdatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Never send the password hash to the client
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
