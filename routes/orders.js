const router = require('express').Router();
const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const MenuItem = require('../models/MenuItem');
const Message = require('../models/Message');
const User = require('../models/User');
const { auth, allow, ah, httpError } = require('../middleware/auth');
const { isValidCoordinates, distanceKm, deliveryFee, round2 } = require('../utils/geo');
const { ACTIVE, canTransition } = require('../utils/orderFlow');
const { assignRider, declineOffer, retryWaitingOrders } = require('../utils/dispatch');
const { notifyOrder } = require('../utils/notify');

router.use(auth);

// POST /api/orders/quote  -> delivery fee shown BEFORE the customer confirms
router.post(
  '/quote',
  ah(async (req, res) => {
    const { restaurantId, lat, lng } = req.body;
    const r = await Restaurant.findById(restaurantId);
    if (!r) return res.status(404).json({ message: 'Restaurant not found' });
    if (!isValidCoordinates(lat, lng)) {
      return res.status(400).json({ message: 'Delivery coordinates must be valid latitude and longitude values' });
    }
    const km = distanceKm(r.lat, r.lng, lat, lng);
    res.json({ distanceKm: round2(km), deliveryFee: deliveryFee(km) });
  })
);

// POST /api/orders  -> customer places an order
router.post(
  '/',
  allow('customer'),
  ah(async (req, res) => {
    const { restaurantId, items, deliveryAddress, lat, lng } = req.body;
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ message: 'Cart is empty' });
    if (!isValidCoordinates(lat, lng)) {
      return res.status(400).json({ message: 'Delivery coordinates must be valid latitude and longitude values' });
    }
    if (items.some((item) =>
      !item || typeof item.menuItemId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1
    )) {
      return res.status(400).json({ message: 'Cart items must include a menu item and a positive whole-number quantity' });
    }

    const r = await Restaurant.findById(restaurantId);
    if (!r) return res.status(404).json({ message: 'Restaurant not found' });
    if (!r.isOpenNow()) return res.status(400).json({ message: 'Sorry, this restaurant is closed now' });

    // Prices always come from the database, never from the browser
    const menuItems = await MenuItem.find({
      _id: { $in: items.map((i) => i.menuItemId) },
      restaurant: r._id,
      available: true,
    });
    const orderItems = items.map((i) => {
      const m = menuItems.find((x) => String(x._id) === String(i.menuItemId));
      if (!m) throw httpError(400, 'An item in your cart is no longer available');
      return { menuItem: m._id, name: m.name, price: m.price, quantity: i.quantity };
    });

    const subtotal = round2(orderItems.reduce((sum, i) => sum + i.price * i.quantity, 0));
    const km = distanceKm(r.lat, r.lng, lat, lng);
    const fee = deliveryFee(km);

    const order = await Order.create({
      customer: req.user.id,
      restaurant: r._id,
      items: orderItems,
      deliveryAddress,
      deliveryLat: lat,
      deliveryLng: lng,
      distanceKm: round2(km),
      subtotal,
      deliveryFee: fee,
      total: round2(subtotal + fee),
      history: [{ status: 'Placed', at: new Date() }],
    });

    await notifyOrder(req.app.get('io'), order._id);
    res.status(201).json(order);
  })
);

// GET /api/orders/mine  -> my orders (meaning depends on role)
router.get(
  '/mine',
  ah(async (req, res) => {
    let filter;
    if (req.user.role === 'customer') filter = { customer: req.user.id };
    else if (req.user.role === 'rider') filter = { rider: req.user.id };
    else {
      const r = await Restaurant.findOne({ owner: req.user.id });
      if (!r) return res.json([]);
      filter = { restaurant: r._id };
    }
    const orders = await Order.find(filter)
      .sort('-createdAt')
      .limit(50)
      .populate('restaurant', 'name address lat lng')
      .populate('customer', 'name phone')
      .populate('rider', 'name phone');
    res.json(orders);
  })
);

// Load an order and check that this user is part of it
async function loadOrder(req) {
  const order = await Order.findById(req.params.id)
    .populate('restaurant', 'name address lat lng owner')
    .populate('customer', 'name phone')
    .populate('rider', 'name phone lat lng');
  if (!order) throw httpError(404, 'Order not found');
  const me = req.user.id;
  const isCustomer = String(order.customer._id) === me;
  const isRider = order.rider && String(order.rider._id) === me;
  const isOwner = String(order.restaurant.owner) === me;
  if (!isCustomer && !isRider && !isOwner) throw httpError(403, 'Not your order');
  return { order, isCustomer, isRider, isOwner };
}

// GET /api/orders/:id
router.get(
  '/:id',
  ah(async (req, res) => {
    const { order, isOwner } = await loadOrder(req);
    const data = order.toJSON();

    // Privacy: rider location is only shared during an active delivery,
    // and not with the restaurant.
    let riderLocation = null;
    if (data.rider) {
      if (ACTIVE.includes(order.status) && order.riderAccepted && !isOwner && data.rider.lat != null) {
        riderLocation = { lat: data.rider.lat, lng: data.rider.lng };
      }
      delete data.rider.lat;
      delete data.rider.lng;
    }
    res.json({ ...data, riderLocation });
  })
);

// PATCH /api/orders/:id/status  { status }
router.patch(
  '/:id/status',
  ah(async (req, res) => {
    const io = req.app.get('io');
    const { status } = req.body;
    const { order, isCustomer, isRider, isOwner } = await loadOrder(req);
    const role = req.user.role;

    if (role === 'customer' && !isCustomer) throw httpError(403, 'Not your order');
    if (role === 'restaurant' && !isOwner) throw httpError(403, 'Not your order');
    if (role === 'rider' && (!isRider || !order.riderAccepted)) throw httpError(403, 'Accept the order first');

    if (!canTransition(role, order.status, status)) {
      throw httpError(400, `Cannot change order from ${order.status} to ${status}`);
    }

    // Only update if nobody changed the status in the meantime
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status },
      { status, $push: { history: { status, at: new Date() } } },
      { new: true }
    );
    if (!updated) throw httpError(409, 'Order was just changed by someone else, please refresh');

    // Restaurant accepted -> start looking for the nearest free rider
    if (status === 'Accepted') await assignRider(updated._id, io);

    // Finished or cancelled -> the rider is free again
    if (['Delivered', 'Cancelled'].includes(status) && updated.rider) {
      await User.updateOne({ _id: updated.rider }, { isAvailable: true });
      await retryWaitingOrders(io); // this rider may now take a waiting order
    }

    await notifyOrder(io, updated._id);
    res.json(updated);
  })
);

// POST /api/orders/:id/accept  -> rider accepts the offered order
router.post(
  '/:id/accept',
  allow('rider'),
  ah(async (req, res) => {
    const updated = await Order.findOneAndUpdate(
      { _id: req.params.id, rider: req.user.id, riderAccepted: false, status: { $in: ACTIVE } },
      { riderAccepted: true },
      { new: true }
    );
    if (!updated) throw httpError(400, 'This offer is no longer available');
    await notifyOrder(req.app.get('io'), updated._id);
    res.json(updated);
  })
);

// POST /api/orders/:id/decline  -> rider declines, next nearest rider gets it
router.post(
  '/:id/decline',
  allow('rider'),
  ah(async (req, res) => {
    const ok = await declineOffer(req.params.id, req.user.id, req.app.get('io'));
    if (!ok) throw httpError(400, 'This offer is no longer available');
    res.json({ message: 'Declined' });
  })
);

// GET /api/orders/:id/messages  -> chat history (customer and rider only)
router.get(
  '/:id/messages',
  ah(async (req, res) => {
    const { order, isCustomer, isRider } = await loadOrder(req);
    if (!isCustomer && !isRider) throw httpError(403, 'Chat is between customer and rider');
    res.json(await Message.find({ order: order._id }).sort('createdAt'));
  })
);

module.exports = router;
