// Sample data.
// - `npm run seed` wipes the database and fills it again.
// - server.js also calls seedData() automatically when the database is empty
//   (e.g. the first time it starts on Render), so demo logins always work.
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./db');
const User = require('./models/User');
const Restaurant = require('./models/Restaurant');
const MenuItem = require('./models/MenuItem');
const Order = require('./models/Order');
const Message = require('./models/Message');

async function seedData({ wipe = true } = {}) {
  if (wipe) {
    await Promise.all([User.deleteMany(), Restaurant.deleteMany(), MenuItem.deleteMany(), Order.deleteMany(), Message.deleteMany()]);
  }

  const password = await bcrypt.hash('123456', 10);
  const mk = (name, email, role, extra = {}) => User.create({ name, email, password, role, phone: '0300-0000000', ...extra });

  await mk('Ali Customer', 'customer@test.com', 'customer');
  const owner1 = await mk('Pizza Owner', 'pizza@test.com', 'restaurant');
  const owner2 = await mk('Biryani Owner', 'biryani@test.com', 'restaurant');
  // Riders start "not available"; they go online from the rider page
  await mk('Rider One', 'rider1@test.com', 'rider', { lat: 24.8270, lng: 67.0330 });
  await mk('Rider Two', 'rider2@test.com', 'rider', { lat: 24.8700, lng: 67.0500 });

  // Sample locations in Karachi. openTime === closeTime means open 24 hours.
  const pizza = await Restaurant.create({
    owner: owner1._id, name: 'Pizza Point', description: 'Hot pizzas and sides',
    address: 'Clifton, Karachi', lat: 24.8138, lng: 67.0300, openTime: '00:00', closeTime: '00:00',
  });
  const biryani = await Restaurant.create({
    owner: owner2._id, name: 'Biryani House', description: 'Biryani, karahi and BBQ',
    address: 'Saddar, Karachi', lat: 24.8556, lng: 67.0297, openTime: '00:00', closeTime: '00:00',
  });

  await MenuItem.insertMany([
    { restaurant: pizza._id, name: 'Margherita Pizza', description: 'Cheese and tomato', price: 8.5, category: 'Pizza' },
    { restaurant: pizza._id, name: 'Chicken Tikka Pizza', description: 'Spicy chicken tikka', price: 10, category: 'Pizza' },
    { restaurant: pizza._id, name: 'Garlic Bread', description: '4 pieces', price: 3, category: 'Sides' },
    { restaurant: pizza._id, name: 'Soft Drink', description: '500 ml', price: 1.5, category: 'Drinks' },
    { restaurant: biryani._id, name: 'Chicken Biryani', description: 'Full plate', price: 6, category: 'Rice' },
    { restaurant: biryani._id, name: 'Beef Biryani', description: 'Full plate', price: 7, category: 'Rice' },
    { restaurant: biryani._id, name: 'Chicken Karahi', description: 'Half kg', price: 12, category: 'Curry' },
    { restaurant: biryani._id, name: 'Raita', description: 'Yogurt side', price: 1, category: 'Sides' },
  ]);

  console.log(`Sample data created in database "${mongoose.connection.name}". All passwords are 123456`);
  console.log('  customer@test.com | pizza@test.com, biryani@test.com | rider1@test.com, rider2@test.com');
}

module.exports = { seedData };

// Only runs when called directly: `npm run seed`
if (require.main === module) {
  connectDB()
    .then(() => seedData())
    .then(() => mongoose.disconnect())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
