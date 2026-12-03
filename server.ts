import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return parsed.projectId || '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

// ── Firebase ID Token Verification (RS256 via Google Public x509 Certs) ──
interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache = { certs: {}, expiresAt: 0 };

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certCache.expiresAt && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates: ${res.status}`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  certCache = {
    certs,
    expiresAt: Date.now() + maxAgeSec * 1000,
  };
  return certs;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  if (!token || !FIREBASE_PROJECT_ID) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, signatureB64] = parts;
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const isValidSig = verifier.verify(cert, base64UrlDecode(signatureB64));
    if (!isValidSig) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (!payload.iat || payload.iat > nowSec + 300) return null;
    if (payload.email_verified !== true) return null;

    return {
      uid: payload.sub,
      email: payload.email || '',
      name: payload.name || payload.email || 'Team Member',
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  user?: VerifiedFirebaseUser;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer authentication token.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = await verifyFirebaseIdToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }
  req.user = verified;
  next();
}

// ── Real-Time WebSocket Collaboration & Notification Hub ────────────────
interface ConnectedClient {
  ws: WebSocket;
  workspaceId: string;
  uid: string;
  displayName: string;
  role: string;
  connectedAt: string;
}

const clients = new Set<ConnectedClient>();

function broadcastToWorkspace(workspaceId: string, event: string, payload: unknown) {
  const message = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.workspaceId === workspaceId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(message);
    }
  }
}

function broadcastPresence(workspaceId: string) {
  const activeMap = new Map<
    string,
    { uid: string; displayName: string; role: string; connectedAt: string }
  >();
  for (const c of clients) {
    if (c.workspaceId === workspaceId && c.ws.readyState === WebSocket.OPEN) {
      activeMap.set(c.uid, {
        uid: c.uid,
        displayName: c.displayName,
        role: c.role,
        connectedAt: c.connectedAt,
      });
    }
  }
  broadcastToWorkspace(workspaceId, 'presence:update', {
    workspaceId,
    activeUsers: Array.from(activeMap.values()),
  });
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Real-time cross-platform dispatch & team push broadcast
  app.post('/api/sync/dispatch', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      workspaceId?: unknown;
      postId?: unknown;
      postTitle?: unknown;
      eventType?: unknown;
      targetRole?: unknown;
      platforms?: unknown;
      message?: unknown;
    };

    if (
      typeof body.workspaceId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(body.workspaceId) ||
      typeof body.message !== 'string' ||
      body.message.trim().length === 0 ||
      body.message.length > 280
    ) {
      res.status(400).json({ error: 'Invalid sync dispatch payload.' });
      return;
    }

    const platforms = Array.isArray(body.platforms)
      ? body.platforms.filter(
          (p): p is string =>
            typeof p === 'string' && ['facebook', 'youtube', 'instagram', 'linkedin'].includes(p)
        )
      : [];

    const deliveryReceipts = platforms.map((platform) => ({
      platform,
      syncStatus: 'synced',
      syncedAt: new Date().toISOString(),
    }));

    broadcastToWorkspace(body.workspaceId, 'notification:push', {
      id: crypto.randomUUID(),
      workspaceId: body.workspaceId,
      postId: typeof body.postId === 'string' ? body.postId : '',
      postTitle: typeof body.postTitle === 'string' ? body.postTitle.slice(0, 140) : '',
      eventType: typeof body.eventType === 'string' ? body.eventType : 'sync_alert',
      targetRole: typeof body.targetRole === 'string' ? body.targetRole : 'all',
      actorUid: req.user?.uid,
      actorName: req.user?.name || 'Team Member',
      message: body.message.trim(),
      deliveryReceipts,
    });

    broadcastToWorkspace(body.workspaceId, 'post:synced', {
      postId: typeof body.postId === 'string' ? body.postId : '',
      deliveryReceipts,
    });

    res.json({
      ok: true,
      broadcastCount: Array.from(clients).filter((c) => c.workspaceId === body.workspaceId).length,
      deliveryReceipts,
    });
  });

  // Automated Weekly Report CSV Generator (with CSV injection protection)
  app.post('/api/reports/export', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      workspaceName?: unknown;
      weekLabel?: unknown;
      rows?: Array<{
        title?: unknown;
        authorName?: unknown;
        status?: unknown;
        platforms?: unknown;
        scheduledFor?: unknown;
        views?: unknown;
        likes?: unknown;
        comments?: unknown;
      }>;
    };

    const workspaceName =
      typeof body.workspaceName === 'string' ? body.workspaceName.slice(0, 80) : 'Cadence Studio';
    const weekLabel = typeof body.weekLabel === 'string' ? body.weekLabel.slice(0, 60) : 'Weekly Report';
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 200) : [];

    const header = [
      'Workspace',
      'Period',
      'Post Title',
      'Author',
      'Workflow Status',
      'Target Platforms',
      'Scheduled UTC',
      'Views',
      'Likes',
      'Comments',
    ].join(',');

    const csvLines = rows.map((row) =>
      [
        escapeCsvCell(workspaceName),
        escapeCsvCell(weekLabel),
        escapeCsvCell(row.title ?? ''),
        escapeCsvCell(row.authorName ?? ''),
        escapeCsvCell(row.status ?? ''),
        escapeCsvCell(Array.isArray(row.platforms) ? row.platforms.join(' | ') : ''),
        escapeCsvCell(row.scheduledFor ?? ''),
        escapeCsvCell(Number(row.views) || 0),
        escapeCsvCell(Number(row.likes) || 0),
        escapeCsvCell(Number(row.comments) || 0),
      ].join(',')
    );

    const csvContent = [header, ...csvLines].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="weekly-distribution-report.csv"');
    res.send(csvContent);
  });

  const server = http.createServer(app);

  // Attach WebSocket server to same HTTP server on /ws
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (reqUrl.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const token = reqUrl.searchParams.get('token') || '';
    const workspaceId = reqUrl.searchParams.get('workspaceId') || '';
    const role = reqUrl.searchParams.get('role') || 'content_uploader';
    const displayName = (reqUrl.searchParams.get('displayName') || '').slice(0, 80);

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(workspaceId)) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      const clientRecord: ConnectedClient = {
        ws,
        workspaceId,
        uid: verified.uid,
        displayName: displayName || verified.name,
        role: ['admin', 'managing_editor', 'content_uploader'].includes(role)
          ? role
          : 'content_uploader',
        connectedAt: new Date().toISOString(),
      };
      clients.add(clientRecord);
      broadcastPresence(workspaceId);

      ws.on('message', (raw) => {
        try {
          const parsed = JSON.parse(raw.toString()) as { type?: string; role?: string };
          if (
            parsed.type === 'role:ping' &&
            parsed.role &&
            ['admin', 'managing_editor', 'content_uploader'].includes(parsed.role)
          ) {
            clientRecord.role = parsed.role;
            broadcastPresence(workspaceId);
          }
        } catch {
          // Ignore malformed WS control messages
        }
      });

      ws.on('close', () => {
        clients.delete(clientRecord);
        broadcastPresence(workspaceId);
      });
    });
  });

  // Periodic automated scheduler heartbeat (checks every 30s and emits tick to active clients)
  const schedulerInterval = setInterval(() => {
    const activeWorkspaces = new Set<string>();
    for (const client of clients) {
      if (client.ws.readyState === WebSocket.OPEN) {
        activeWorkspaces.add(client.workspaceId);
      }
    }
    const nowIso = new Date().toISOString();
    for (const wsId of activeWorkspaces) {
      broadcastToWorkspace(wsId, 'scheduler:tick', { serverTimeUtc: nowIso });
    }
  }, 30000);

  server.on('close', () => {
    clearInterval(schedulerInterval);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
