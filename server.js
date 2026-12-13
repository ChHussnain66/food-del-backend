require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const connectDB = require('./db');
const mongoose = require('mongoose');
const User = require('./models/User');
const { ensureDemoData } = require('./seed');
const Restaurant = require('./models/Restaurant');
const { Server } = require('socket.io');
const setupSocket = require('./socket');
const { startDispatchLoop } = require('./utils/dispatch');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing. Copy .env.example to .env first.');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json());

// HTTP server shared by Express (REST API) and Socket.IO (real-time)
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
app.set('io', io); // routes use req.app.get('io') to send real-time events
setupSocket(io);

// REST API
// Quick check: open /api/health in the browser to see which database is used
app.get('/api/health', async (req, res) => {
  res.json({
    ok: true,
    version: 3,
    database: mongoose.connection.name,
    users: await User.countDocuments(),
    restaurants: await Restaurant.countDocuments(),
    serverTime: new Date().toLocaleString('en-GB', { timeZone: process.env.TIMEZONE || 'Asia/Karachi' }),
  });
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/restaurants', require('./routes/restaurants'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/riders', require('./routes/riders'));

// Error handler (all thrown errors end up here)
app.use((err, req, res, next) => {
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid id' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: err.message });
  if (err.status) return res.status(err.status).json({ message: err.message });
  console.error(err);
  res.status(500).json({ message: 'Server error' });
});

const PORT = process.env.PORT || 5000;
connectDB().then(async () => {
  try {
    // Remove old indexes that are not in our schemas (e.g. a leftover "username"
    // unique index), then add demo accounts, restaurants and menus if missing.
    for (const model of Object.values(mongoose.models)) await model.syncIndexes();
    await ensureDemoData();
  } catch (err) {
    // Never crash the server because of demo data
    console.error('Could not prepare demo data:', err.message);
  }
  server.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
  startDispatchLoop(io);
});
