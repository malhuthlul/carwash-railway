import jwt from 'jsonwebtoken';

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('WARNING: JWT_SECRET is not set. Set it in Railway variables.');
}

export function signIn(res, staff) {
  const token = jwt.sign({ id: staff.id, name: staff.name, role: staff.role }, SECRET, { expiresIn: '14d' });
  res.cookie('session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 14 * 24 * 3600 * 1000,
  });
}

export function requireStaff(req, res, next) {
  try {
    req.staff = jwt.verify(req.cookies.session, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Not signed in' });
  }
}

export function requireOwner(req, res, next) {
  requireStaff(req, res, () => {
    if (req.staff.role !== 'owner') return res.status(403).json({ error: 'Owner only' });
    next();
  });
}
