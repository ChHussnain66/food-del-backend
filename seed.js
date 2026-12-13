// Sample data.
// - server.js calls ensureDemoData() on every start: it adds any demo account,
//   restaurant or menu that is MISSING and never deletes anything.
// - `npm run seed` wipes the whole database and creates the demo data fresh.
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./db');
const User = require('./models/User');
const Restaurant = require('./models/Restaurant');
const MenuItem = require('./models/MenuItem');
const Order = require('./models/Order');
const Message = require('./models/Message');

const PASSWORD = '123456';

const USERS = [
  { name: 'Ali Customer', email: 'customer@test.com', role: 'customer' },
  { name: 'Pizza Owner', email: 'pizza@test.com', role: 'restaurant' },
  { name: 'Biryani Owner', email: 'biryani@test.com', role: 'restaurant' },
  { name: 'Rider One', email: 'rider1@test.com', role: 'rider', lat: 24.827, lng: 67.033 },
  { name: 'Rider Two', email: 'rider2@test.com', role: 'rider', lat: 24.87, lng: 67.05 },
];

// Sample locations in Karachi. openTime === closeTime means open 24 hours.
const RESTAURANTS = [
  {
    ownerEmail: 'pizza@test.com',
    data: { name: 'Pizza Point', description: 'Hot pizzas and sides', address: 'Clifton, Karachi', lat: 24.8138, lng: 67.03, openTime: '00:00', closeTime: '00:00' },
    menu: [
      { name: 'Margherita Pizza', description: 'Cheese and tomato', price: 1200, category: 'Pizza' },
      { name: 'Chicken Tikka Pizza', description: 'Spicy chicken tikka', price: 1500, category: 'Pizza' },
      { name: 'Garlic Bread', description: '4 pieces', price: 450, category: 'Sides' },
      { name: 'Soft Drink', description: '500 ml', price: 150, category: 'Drinks' },
    ],
  },
  {
    ownerEmail: 'biryani@test.com',
    data: { name: 'Biryani House', description: 'Biryani, karahi and BBQ', address: 'Saddar, Karachi', lat: 24.8556, lng: 67.0297, openTime: '00:00', closeTime: '00:00' },
    menu: [
      { name: 'Chicken Biryani', description: 'Full plate', price: 450, category: 'Rice' },
      { name: 'Beef Biryani', description: 'Full plate', price: 550, category: 'Rice' },
      { name: 'Chicken Karahi', description: 'Half kg', price: 1400, category: 'Curry' },
      { name: 'Raita', description: 'Yogurt side', price: 80, category: 'Sides' },
    ],
  },
];

// Adds whatever is missing. Safe to run any number of times.
async function ensureDemoData() {
  const hash = await bcrypt.hash(PASSWORD, 10);
  let added = 0;

  for (const u of USERS) {
    const exists = await User.findOne({ email: u.email });
    if (exists) {
      // Make sure the demo account has the right role (e.g. if it was registered by hand)
      if (exists.role !== u.role) await User.updateOne({ _id: exists._id }, { role: u.role });
      continue;
    }
    await User.create({ ...u, password: hash, phone: '0300-0000000' });
    added++;
  }

  for (const r of RESTAURANTS) {
    const owner = await User.findOne({ email: r.ownerEmail });
    let restaurant = await Restaurant.findOne({ owner: owner._id });
    if (!restaurant) {
      restaurant = await Restaurant.create({ ...r.data, owner: owner._id });
      added++;
    }
    if ((await MenuItem.countDocuments({ restaurant: restaurant._id })) === 0) {
      await MenuItem.insertMany(r.menu.map((m) => ({ ...m, restaurant: restaurant._id })));
      added++;
    } else {
      // Older versions used dollar prices: switch demo items to rupees
      for (const m of r.menu) {
        await MenuItem.updateOne({ restaurant: restaurant._id, name: m.name, price: { $lt: 50 } }, { price: m.price });
      }
    }
  }

  console.log(
    added
      ? `Demo data added to database "${mongoose.connection.name}" (password for demo accounts: ${PASSWORD})`
      : `Demo data already present in database "${mongoose.connection.name}"`
  );
}

// Wipe everything and start fresh
async function resetDatabase() {
  await Promise.all([User.deleteMany(), Restaurant.deleteMany(), MenuItem.deleteMany(), Order.deleteMany(), Message.deleteMany()]);
  await ensureDemoData();
  console.log('Logins: customer@test.com | pizza@test.com, biryani@test.com | rider1@test.com, rider2@test.com');
}

module.exports = { ensureDemoData, resetDatabase };

// Only runs when called directly: `npm run seed`
if (require.main === module) {
  connectDB()
    .then(resetDatabase)
    .then(() => mongoose.disconnect())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
