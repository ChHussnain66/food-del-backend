const jwt = require('jsonwebtoken');

// Checks the "Authorization: Bearer <token>" header and puts { id, role } on req.user
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please log in' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: 'Session expired, please log in again' });
  }
}

// Role-based access: allow('restaurant') or allow('customer', 'rider')
function allow(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Not allowed for your role' });
}

// Lets async route handlers throw errors that reach the error handler
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Create an error with an HTTP status code
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = { auth, allow, ah, httpError };
