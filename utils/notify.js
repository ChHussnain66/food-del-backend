const Order = require('../models/Order');

// Tell everyone involved in an order that it changed. Each logged-in user
// joins a socket room called "user:<id>", so we just emit to those rooms.
// The pages then re-fetch the order from the API.
async function notifyOrder(io, orderId, extraUserIds = []) {
  const order = await Order.findById(orderId).populate('restaurant', 'owner');
  if (!order) return;
  const ids = [order.customer, order.restaurant?.owner, order.rider, ...extraUserIds]
    .filter(Boolean)
    .map(String);
  const payload = { orderId: String(order._id), status: order.status };
  new Set(ids).forEach((id) => io.to(`user:${id}`).emit('order:updated', payload));
}

module.exports = { notifyOrder };
