/* Access rules (requirement 3.1.c/d): a page of a user type opens only for a signed-in user of that type. */
const HOME = { admin: '/admin', partner: '/partner', rider: '/rider', customer: '/customer' };

function requireRole(role) {
  return (req, res, next) => {
    const u = req.session.user;
    if (!u) {
      req.say('error', 'Please sign in first.', 'Sign in to open this page.');
      return res.redirect(`/login/${role}`);
    }
    if (u.role !== role) {
      req.say('error', `This page is for ${role}s.`, 'You were taken back to your own home page.');
      return res.redirect(HOME[u.role]);
    }
    next();
  };
}

/* Wraps async route handlers so any database error reaches the friendly error handler. */
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* Reads an integer id from a form; NaN when missing. */
const int = v => (v === undefined || v === null || v === '' ? null : (Number.isInteger(Number(v)) ? Number(v) : null));
const dec = v => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v));
const str = v => (v === undefined || v === null ? null : (String(v).trim() === '' ? null : String(v).trim()));

module.exports = { requireRole, wrap, HOME, int, dec, str };
