import { recentDeliveries } from '../services/deliveries.js';
import { webAnalytics } from '../services/webAnalytics.js';
import { db } from '../db/database.js';
import { createAdminToken } from '../middleware/auth.js';

export function loginAdmin(req, res) {
  try {
    const { password } = req.body;
    if (!password || typeof password !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Password is required.'
      });
    }

    const isValid = db.admin.verifyPassword(password);
    if (!isValid) {
      return res.status(401).json({
        success: false,
        error: 'Invalid administrator credentials.'
      });
    }

    const token = createAdminToken();
    return res.status(200).json({
      success: true,
      message: 'Authentication successful.',
      token,
      expiresIn: '24h'
    });
  } catch (err) {
    console.error('[ADMIN LOGIN ERROR]', err);
    return res.status(500).json({
      success: false,
      error: 'An internal authentication error occurred.'
    });
  }
}

export async function getAdminAnalytics(req, res) {
  try {
    res.set('Cache-Control', 'private, no-store');
    const [summary, traffic, deliveries] = await Promise.all([db.analytics.getSummary(), webAnalytics(), recentDeliveries()]);
    return res.status(200).json({
      success: true,
      data: { ...summary, traffic, deliveries }
    });
  } catch (err) {
    console.error('[ADMIN ANALYTICS ERROR]', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve analytics data.'
    });
  }
}
