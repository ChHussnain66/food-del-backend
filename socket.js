// Real-time channel: live rider location + chat (report sections 5.1 and 6.4)
const jwt = require('jsonwebtoken');
const Order = require('./models/Order');
const User = require('./models/User');
const Message = require('./models/Message');
const { ACTIVE } = require('./utils/orderFlow');

// Only the customer and the rider of an order may join its room
const isParty = (order, userId) =>
  String(order.customer) === userId || (order.rider && String(order.rider) === userId);

module.exports = function setupSocket(io) {
  // Every socket connection must send the same JWT the REST API uses
  io.use((socket, next) => {
    try {
      socket.user = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const me = socket.user.id;
    socket.join(`user:${me}`); // personal room for "order:updated" notifications

    // Join the room of one order to receive its rider location + chat
    socket.on('order:join', async (orderId) => {
      try {
        const order = await Order.findById(orderId);
        if (order && isParty(order, me)) socket.join(`order:${orderId}`);
      } catch {
        /* invalid id - ignore */
      }
    });

    socket.on('order:leave', (orderId) => socket.leave(`order:${orderId}`));

    // Rider sends GPS coordinates every few seconds
    socket.on('rider:location', async (data) => {
      try {
        if (socket.user.role !== 'rider') return;
        const { lat, lng } = data || {};
        if (typeof lat !== 'number' || typeof lng !== 'number') return;

        await User.updateOne({ _id: me }, { lat, lng, locationUpdatedAt: new Date() });

        // Broadcast only to the customer of the rider's active, accepted order
        const order = await Order.findOne({ rider: me, riderAccepted: true, status: { $in: ACTIVE } });
        if (order) {
          io.to(`order:${order._id}`).emit('rider:location', {
            orderId: String(order._id),
            lat,
            lng,
            at: Date.now(),
          });
        }
      } catch (err) {
        console.error('rider:location error:', err.message);
      }
    });

    // Chat message tied to one order, only while the order is active
    socket.on('chat:send', async (data, ack = () => {}) => {
      try {
        const text = String(data?.text || '').trim().slice(0, 500);
        if (!text) return ack({ error: 'Empty message' });
        const order = await Order.findById(data.orderId);
        if (!order || !isParty(order, me)) return ack({ error: 'Not your order' });
        if (!ACTIVE.includes(order.status) || !order.rider || !order.riderAccepted) {
          return ack({ error: 'Chat is only open while a rider is delivering this order' });
        }
        const user = await User.findById(me).select('name');
        const msg = await Message.create({ order: order._id, sender: me, senderName: user.name, text });
        io.to(`order:${order._id}`).emit('chat:message', msg);
        ack({ ok: true });
      } catch (err) {
        ack({ error: 'Could not send message' });
      }
    });
  });
};
