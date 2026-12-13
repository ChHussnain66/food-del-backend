const router = require('express').Router();
const User = require('../models/User');
const Order = require('../models/Order');
const { auth, allow, ah } = require('../middleware/auth');
const { ACTIVE } = require('../utils/orderFlow');
const { retryWaitingOrders } = require('../utils/dispatch');

// PATCH /api/riders/availability  { isAvailable: true | false }
router.patch(
  '/availability',
  auth,
  allow('rider'),
  ah(async (req, res) => {
    const isAvailable = !!req.body.isAvailable;
    const current = await Order.findOne({ rider: req.user.id, status: { $in: ACTIVE } });
    if (current) return res.status(400).json({ message: 'Finish your current order first' });

    const user = await User.findByIdAndUpdate(req.user.id, { isAvailable }, { new: true });
    if (isAvailable) await retryWaitingOrders(req.app.get('io')); // maybe an order is waiting
    res.json(user);
  })
);

module.exports = router;
