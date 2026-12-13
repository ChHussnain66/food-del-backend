const mongoose = require('mongoose');
const { STATUSES } = require('../utils/orderFlow');

const { ObjectId } = mongoose.Schema.Types;

const orderItemSchema = new mongoose.Schema(
  {
    menuItem: { type: ObjectId, ref: 'MenuItem' },
    name: String,
    price: Number, // price at the time of the order
    quantity: { type: Number, min: 1 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    customer: { type: ObjectId, ref: 'User', required: true },
    restaurant: { type: ObjectId, ref: 'Restaurant', required: true },

    // Rider assignment
    rider: { type: ObjectId, ref: 'User', default: null },
    riderAccepted: { type: Boolean, default: false }, // false while the order is only "offered"
    offeredAt: { type: Date, default: null },
    declinedBy: [{ type: ObjectId, ref: 'User' }], // riders who said no (skip them next time)

    items: [orderItemSchema],
    status: { type: String, enum: STATUSES, default: 'Placed' },

    deliveryAddress: { type: String, default: '' },
    deliveryLat: { type: Number, required: true },
    deliveryLng: { type: Number, required: true },

    distanceKm: Number,
    subtotal: Number,
    deliveryFee: Number,
    total: Number,

    // Every status change with its time
    history: [{ status: String, at: Date, _id: false }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
