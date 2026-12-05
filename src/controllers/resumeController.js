import fs from 'fs';
import path from 'path';
import { db } from '../db/database.js';
import { config } from '../config/index.js';

function findLatestResumePath() {
  const searchDirs = [config.paths.public, config.paths.root];
  const candidates = [];

  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      for (const entry of fs.readdirSync(dir)) {
        const lower = entry.toLowerCase();
        if (lower.endsWith('.pdf') && lower.includes('resume')) {
          const fullPath = path.join(dir, entry);
          const stats = fs.statSync(fullPath);
          candidates.push({ name: entry, path: fullPath, mtimeMs: stats.mtimeMs });
        }
      }
    } catch (_) {}
  }

  // Prefer newest modification time, breaking ties by versioned filename descending (e.g. 4.4 > 4.3)
  candidates.sort((a, b) => {
    if (Math.abs(b.mtimeMs - a.mtimeMs) > 1000) return b.mtimeMs - a.mtimeMs;
    return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' });
  });

  return candidates[0]?.path || null;
}

export function downloadResume(req, res) {
  try {
    // Record resume download in analytics
    const totalDownloads = db.analytics.recordDownload('resume');
    console.log(`[RESUME DOWNLOAD] Resume downloaded. Total downloads: ${totalDownloads}`);

    const resumePath = findLatestResumePath();

    if (!resumePath) {
      return res.status(404).json({
        success: false,
        error: 'Resume PDF file not found on server.'
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="Rahul_A_Resume.pdf"');
    return res.sendFile(resumePath);
  } catch (err) {
    console.error('[RESUME DOWNLOAD ERROR]', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to process resume download.'
    });
  }
}

