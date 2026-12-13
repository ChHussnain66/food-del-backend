// Nearest free rider assignment (report section 6.2)
const Order = require('../models/Order');
const User = require('../models/User');
const { distanceKm } = require('./geo');
const { notifyOrder } = require('./notify');

const STALE_MS = () => Number(process.env.RIDER_STALE_MINUTES || 5) * 60 * 1000;
const OFFER_TIMEOUT_MS = () => Number(process.env.OFFER_TIMEOUT_SECONDS || 60) * 1000;

// Statuses in which an order still needs (or can get) a rider
const NEEDS_RIDER = ['Accepted', 'Preparing', 'Ready'];

/**
 * 1. Collect free riders with a recent location
 * 2. Compute distance from each rider to the restaurant
 * 3. Sort by distance and offer the order to the closest one
 * 4. If nobody is free, do nothing - the retry loop below tries again later
 */
async function assignRider(orderId, io) {
  const order = await Order.findById(orderId).populate('restaurant');
  if (!order || order.rider || !NEEDS_RIDER.includes(order.status)) return null;

  const riders = await User.find({
    role: 'rider',
    isAvailable: true,
    _id: { $nin: order.declinedBy },
    lat: { $ne: null },
    locationUpdatedAt: { $gte: new Date(Date.now() - STALE_MS()) },
  });

  if (riders.length === 0) {
    // Everyone nearby declined? Forget the declines so they get asked again next round.
    if (order.declinedBy.length) await Order.updateOne({ _id: order._id }, { declinedBy: [] });
    return null;
  }

  const sorted = riders
    .map((r) => ({ rider: r, km: distanceKm(r.lat, r.lng, order.restaurant.lat, order.restaurant.lng) }))
    .sort((a, b) => a.km - b.km);

  for (const { rider } of sorted) {
    // "Lock" the rider: this only succeeds if the rider is STILL free, so two
    // orders can never grab the same rider at the same time.
    const locked = await User.findOneAndUpdate(
      { _id: rider._id, isAvailable: true },
      { isAvailable: false },
      { new: true }
    );
    if (!locked) continue; // someone else took this rider, try the next one

    // Attach the rider only if the order is still unassigned
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, rider: null },
      { rider: locked._id, riderAccepted: false, offeredAt: new Date() },
      { new: true }
    );
    if (!updated) {
      await User.updateOne({ _id: locked._id }, { isAvailable: true }); // undo the lock
      return null;
    }
    await notifyOrder(io, updated._id);
    return locked;
  }
  return null;
}

// Rider said no (or did not answer in time): free them and try the next rider
async function declineOffer(orderId, riderId, io) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, rider: riderId, riderAccepted: false },
    { rider: null, offeredAt: null, $addToSet: { declinedBy: riderId } },
    { new: true }
  );
  if (!order) return false;
  await User.updateOne({ _id: riderId }, { isAvailable: true });
  await assignRider(orderId, io);
  await notifyOrder(io, orderId, [riderId]);
  return true;
}

// Try to find riders for all orders that are still waiting
async function retryWaitingOrders(io) {
  const waiting = await Order.find({ rider: null, status: { $in: NEEDS_RIDER } }).sort('createdAt');
  for (const o of waiting) await assignRider(o._id, io);
}

// Every 10 seconds: expire unanswered offers and retry unassigned orders
function startDispatchLoop(io) {
  setInterval(async () => {
    try {
      const expired = await Order.find({
        rider: { $ne: null },
        riderAccepted: false,
        offeredAt: { $lt: new Date(Date.now() - OFFER_TIMEOUT_MS()) },
      });
      for (const o of expired) await declineOffer(o._id, o.rider, io);
      await retryWaitingOrders(io);
    } catch (err) {
      console.error('Dispatch loop error:', err.message);
    }
  }, 10 * 1000);
}

module.exports = { assignRider, declineOffer, retryWaitingOrders, startDispatchLoop };
