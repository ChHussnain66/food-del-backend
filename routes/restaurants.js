const router = require('express').Router();
const Restaurant = require('../models/Restaurant');
const MenuItem = require('../models/MenuItem');
const { auth, allow, ah } = require('../middleware/auth');

const withOpen = (r) => ({ ...r.toJSON(), isOpen: r.isOpenNow() });

// GET /api/restaurants  -> customers only see restaurants that are open right now
router.get(
  '/',
  ah(async (req, res) => {
    const all = await Restaurant.find().sort('name');
    res.json(all.filter((r) => r.isOpenNow()).map(withOpen));
  })
);

// ---------- Restaurant owner: own profile ----------

// GET /api/restaurants/mine
router.get(
  '/mine',
  auth,
  allow('restaurant'),
  ah(async (req, res) => {
    const r = await Restaurant.findOne({ owner: req.user.id });
    res.json(r ? withOpen(r) : null);
  })
);

// PUT /api/restaurants/mine  -> create or update profile, location and opening hours
router.put(
  '/mine',
  auth,
  allow('restaurant'),
  ah(async (req, res) => {
    const { name, description, address, lat, lng, openTime, closeTime } = req.body;
    if (!name) return res.status(400).json({ message: 'Name is required' });
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ message: 'Pick the restaurant location on the map' });
    }
    const r = await Restaurant.findOneAndUpdate(
      { owner: req.user.id },
      { owner: req.user.id, name, description, address, lat, lng, openTime, closeTime },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.json(withOpen(r));
  })
);

// ---------- Restaurant owner: menu management ----------

async function myRestaurant(req, res) {
  const r = await Restaurant.findOne({ owner: req.user.id });
  if (!r) res.status(400).json({ message: 'Create your restaurant profile first' });
  return r;
}

// GET /api/restaurants/mine/menu  (includes unavailable items)
router.get(
  '/mine/menu',
  auth,
  allow('restaurant'),
  ah(async (req, res) => {
    const r = await Restaurant.findOne({ owner: req.user.id });
    if (!r) return res.json([]);
    res.json(await MenuItem.find({ restaurant: r._id }).sort('category name'));
  })
);

// POST /api/restaurants/mine/menu
router.post(
  '/mine/menu',
  auth,
  allow('restaurant'),
  ah(async (req, res) => {
    const r = await myRestaurant(req, res);
    if (!r) return;
    const { name, description, price, category, available } = req.body;
    const item = await MenuItem.create({ restaurant: r._id, name, description, price, category, available });
    res.status(201).json(item);
  })
);

// PUT /api/restaurants/mine/menu/:id
router.put(
  '/mine/menu/:id',
  auth,
  allow('restaurant'),
  ah(async (req, res) => {
    const r = await myRestaurant(req, res);
    if (!r) return;
    const { name, description, price, category, available } = req.body;
    const item = await MenuItem.findOneAndUpdate(
      { _id: req.params.id, restaurant: r._id },
      { name, description, price, category, available },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json(item);
  })
);

// DELETE /api/restaurants/mine/menu/:id
router.delete(
  '/mine/menu/:id',
  auth,
  allow('restaurant'),
  ah(async (req, res) => {
    const r = await myRestaurant(req, res);
    if (!r) return;
    const item = await MenuItem.findOneAndDelete({ _id: req.params.id, restaurant: r._id });
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ message: 'Deleted' });
  })
);

// ---------- Public: one restaurant with its menu ----------

// GET /api/restaurants/:id
router.get(
  '/:id',
  ah(async (req, res) => {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ message: 'Restaurant not found' });
    const menu = await MenuItem.find({ restaurant: r._id, available: true }).sort('category name');
    res.json({ restaurant: withOpen(r), menu });
  })
);

module.exports = router;
