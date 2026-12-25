import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config/index.js';
import { initialProjects, initialSkills } from './seedData.js';

const dataDir = config.paths.data;

// Ensure data directory exists
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Helper for atomic file writes to prevent data corruption
function safeWriteJsonSync(filePath, data) {
  const tempPath = `${filePath}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  try {
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempPath, filePath);
    return true;
  } catch (err) {
    if (fs.existsSync(tempPath)) {
      try { fs.unlinkSync(tempPath); } catch (_) {}
    }
    // On serverless read-only filesystems (like Vercel Lambda), safely bypass disk writes
    if (err.code === 'EROFS') {
      console.warn(`[STORAGE NOTICE] Serverless read-only environment detected. File write bypassed for ${path.basename(filePath)}`);
      return;
    }
    throw err;
  }
}

function safeReadJsonSync(filePath, defaultValue) {
  if (!fs.existsSync(filePath)) {
    safeWriteJsonSync(filePath, defaultValue);
    return defaultValue;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Error reading ${filePath}, falling back to default:`, err.message);
    return defaultValue;
  }
}

// File Paths
const PROJECTS_FILE = path.join(dataDir, 'projects.json');
const SKILLS_FILE = path.join(dataDir, 'skills.json');


// Initialize Files with Seed Data if Missing
safeReadJsonSync(PROJECTS_FILE, initialProjects);
safeReadJsonSync(SKILLS_FILE, initialSkills);

// Keep aggregate counts separate from the old demo analytics and visitor logs.
const COUNTERS_FILE = path.join(dataDir, 'activity-counts.json');
const emptyCounts = {totalVisits:0, resumeDownloads:0};

async function activityCounts(increment) {
  try {
    if (!process.env.VERCEL) {
      const data = fs.existsSync(COUNTERS_FILE)
        ? JSON.parse(fs.readFileSync(COUNTERS_FILE,'utf8')) : {...emptyCounts};
      if (!Object.keys(emptyCounts).every(k=>Number.isSafeInteger(data[k]) && data[k]>=0)) return null;
      if (increment) {
        data[increment]++;
        if (!safeWriteJsonSync(COUNTERS_FILE,data)) return null;
      }
      return data;
    }

    // Serverless deployments have no durable local filesystem.
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
    if (!url || !token || !url.startsWith('https://')) return null;
    const command = increment ? ['HINCRBY','portfolio:activity',increment,1]
      : ['HMGET','portfolio:activity','totalVisits','resumeDownloads'];
    const response = await fetch(url,{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify(command),signal:AbortSignal.timeout(2500),redirect:'error'
    });
    if (!response.ok) return null;
    const {result} = await response.json();
    if (increment) return Number.isSafeInteger(result) ? {[increment]:result} : null;
    if (!Array.isArray(result) || result.length!==2) return null;
    const values=result.map(Number);
    if (!values.every(n=>Number.isSafeInteger(n)&&n>=0)) return null;
    return {totalVisits:values[0],resumeDownloads:values[1]};
  } catch {
    return null;
  }
}

export const db = {
  projects: {
    getAll: ({ category, search } = {}) => {
      let list = safeReadJsonSync(PROJECTS_FILE, initialProjects);
      if (category && category !== 'all') {
        list = list.filter(p => p.category === category || p.subCategory === category);
      }
      if (search) {
        const q = search.toLowerCase();
        list = list.filter(p =>
          p.title.toLowerCase().includes(q) ||
          p.tagline.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.techStack && p.techStack.some(t => t.toLowerCase().includes(q)))
        );
      }
      return list;
    },
    getById: (id) => {
      const list = safeReadJsonSync(PROJECTS_FILE, initialProjects);
      return list.find(p => p.id === id) || null;
    },
    create: (projectData) => {
      const list = safeReadJsonSync(PROJECTS_FILE, initialProjects);
      const newProject = {
        id: projectData.id || `proj_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        title: projectData.title,
        tagline: projectData.tagline || '',
        category: projectData.category || 'capstone',
        subCategory: projectData.subCategory || 'fullstack',
        featured: !!projectData.featured,
        description: projectData.description || '',
        highlights: Array.isArray(projectData.highlights) ? projectData.highlights : [],
        techStack: Array.isArray(projectData.techStack) ? projectData.techStack : [],
        links: projectData.links || {},
        image: projectData.image || '',
        status: projectData.status || 'Active',
        createdAt: new Date().toISOString()
      };
      list.unshift(newProject);
      safeWriteJsonSync(PROJECTS_FILE, list);
      return newProject;
    },
    update: (id, updates) => {
      const list = safeReadJsonSync(PROJECTS_FILE, initialProjects);
      const idx = list.findIndex(p => p.id === id);
      if (idx === -1) return null;
      list[idx] = { ...list[idx], ...updates, updatedAt: new Date().toISOString() };
      safeWriteJsonSync(PROJECTS_FILE, list);
      return list[idx];
    },
    delete: (id) => {
      let list = safeReadJsonSync(PROJECTS_FILE, initialProjects);
      const origLen = list.length;
      list = list.filter(p => p.id !== id);
      if (list.length !== origLen) {
        safeWriteJsonSync(PROJECTS_FILE, list);
        return true;
      }
      return false;
    }
  },

  skills: {
    getAll: () => safeReadJsonSync(SKILLS_FILE, initialSkills),
    saveAll: (skillsArray) => {
      safeWriteJsonSync(SKILLS_FILE, skillsArray);
      return skillsArray;
    }
  },

  analytics: {
    recordVisit: () => activityCounts('totalVisits'),
    recordDownload: () => activityCounts('resumeDownloads'),
    getSummary: async () => (await activityCounts()) || { totalVisits: null, resumeDownloads: null }
  },

  stats: {
    getStats: async () => {
      const projects = safeReadJsonSync(PROJECTS_FILE, initialProjects);
      const analytics = await activityCounts();
      const productionCount = projects.filter(p => p.category === 'production').length;
      
      return {
        totalProjects: projects.length,
        productionAppsShipped: productionCount || 9,
        liveVisitorCount: analytics?.totalVisits ?? null,
        resumeDownloads: analytics?.resumeDownloads ?? null,
        cybersecurityAudits: 6,
        primaryDomain: "Cybersecurity (VAPT & Ethical Hacking)",
        status: "Available for Opportunities · 2026",
        serverTimestamp: new Date().toISOString()
      };
    }
  },

  admin: {
    verifyPassword(input) {
      const { secretKey, defaultPassword } = config.admin;
      if (!secretKey || !defaultPassword || typeof input !== 'string') return false;
      const digest = value => crypto.createHash('sha256').update(value).digest();
      return crypto.timingSafeEqual(digest(input), digest(defaultPassword));
    }
  }
};
