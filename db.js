const dns = require('dns');
const mongoose = require('mongoose');

// Connects to MongoDB (local or Atlas) with clear error messages.
async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is missing in .env');

  // Atlas "mongodb+srv://" links need a DNS SRV lookup. Some internet providers'
  // DNS servers refuse these, so add Google + Cloudflare DNS as a fallback.
  if (uri.startsWith('mongodb+srv://')) {
    dns.setServers([...new Set([...dns.getServers(), '8.8.8.8', '1.1.1.1'])]);
  }

  console.log('Connecting to MongoDB...');
  try {
    // Always use our own database ("fooddel"), even if the link has no database
    // name, so we never mix with other projects' collections in "test".
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, dbName: process.env.DB_NAME || 'fooddel' });
    console.log(`MongoDB connected (database: ${mongoose.connection.name})`);
  } catch (err) {
    console.error('\nCould not connect to MongoDB:', err.message);
    if (/querySrv|ENOTFOUND|ECONNREFUSED/.test(err.message)) {
      console.error('-> DNS problem: check your internet, or try another network / mobile hotspot.');
    }
    if (/Server selection timed out|whitelist|IP/i.test(err.message)) {
      console.error('-> In MongoDB Atlas open "Network Access" and add your IP address');
      console.error('   (or 0.0.0.0/0 to allow all, fine for a student project).');
    }
    if (/auth|password/i.test(err.message)) {
      console.error('-> Wrong username or password. Check "Database Access" in Atlas.');
    }
    process.exit(1);
  }
}

module.exports = connectDB;
