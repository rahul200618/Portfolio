import { db } from '../db/database.js';

const startTime = Date.now();

export async function getStats(req, res) {
  try {
    const stats = await db.stats.getStats();
    return res.status(200).json({
      success: true,
      data: stats
    });
  } catch (err) {
    console.error('[STATS ERROR]', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve system statistics.'
    });
  }
}

export async function recordPageVisit(req, res) {
  try {
    const result = await db.analytics.recordVisit();

    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    console.error('[ANALYTICS VISIT ERROR]', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to record page visit.'
    });
  }
}

export function getHealth(req, res) {
  const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000);
  const memory = process.memoryUsage();

  return res.status(200).json({
    status: 'HEALTHY',
    service: 'Rahul-Portfolio-Backend',
    timestamp: new Date().toISOString(),
    uptime: `${uptimeSeconds}s`,
    environment: process.env.NODE_ENV || 'development',
    runtime: {
      node: process.version,
      platform: process.platform,
      arch: process.arch
    },
    memory: {
      rss: `${Math.round(memory.rss / 1024 / 1024)} MB`,
      heapUsed: `${Math.round(memory.heapUsed / 1024 / 1024)} MB`
    }
  });
}

