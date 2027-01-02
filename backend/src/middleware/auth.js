import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import TeamMember from '../models/TeamMember.js'

const TEAM_PLANS = ['business', 'enterprise']

const STAFF_PATHS = [
  '/api/invoices',
  '/api/payments',
  '/api/customers',
  '/api/sales',
  '/api/products',
  '/api/checkout/orders',
]

const MANAGER_PATHS = [
  ...STAFF_PATHS,
  '/api/reports',
  '/api/expenses',
  '/api/recurring',
  '/api/reviews',
  '/api/banners',
  '/api/store-coupons',
  '/api/stock-alerts',
  '/api/marketing',
  '/api/subscribers',
  '/api/activity',
]

// Returns the business owner if this request should run on their data
const teamOwner = async (req, user) => {
  const path = req.originalUrl.split('?')[0].toLowerCase()
  const matches = (p) => path === p || path.startsWith(p + '/')
  if (!MANAGER_PATHS.some(matches)) return null

  const membership = await TeamMember.findOne({ user: user._id, status: 'active' })
  if (!membership) return null

  const allowed = membership.role === 'manager' ? MANAGER_PATHS : STAFF_PATHS
  if (!allowed.some(matches)) return null

  const owner = await User.findById(membership.owner)
  if (!owner || owner.status === 'suspended' || !TEAM_PLANS.includes(owner.plan)) return null
  return owner
}

export const protect = async (req, res, next) => {
  const auth = req.headers.authorization
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Not authorized' })
  }
  try {
    const decoded = jwt.verify(auth.split(' ')[1], process.env.JWT_SECRET)
    const user = await User.findById(decoded.id)
    if (!user || user.status === 'suspended') {
      return res.status(401).json({ success: false, message: 'Account suspended or not found' })
    }
    const owner = await teamOwner(req, user)
    req.actor = user // who is really logged in
    req.user = owner || user // whose business data is used
    next()
  } catch {
    res.status(401).json({ success: false, message: 'Token invalid or expired' })
  }
}

export const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permissions' })
  }
  next()
}