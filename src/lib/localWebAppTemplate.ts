import JSZip from 'jszip';

function buildArtTrackIco(): Uint8Array {
  const size = 32;
  const headerSize = 6;
  const entrySize = 16;
  const bmpHeaderSize = 40;
  const xorSize = size * size * 4;
  const andRowBytes = 4; // 32 pixels = 4 bytes per row (already 32-bit aligned)
  const andSize = size * andRowBytes;
  const totalSize = headerSize + entrySize + bmpHeaderSize + xorSize + andSize;

  const buf = new Uint8Array(totalSize);
  const view = new DataView(buf.buffer);

  // ICONDIR
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, 1, true); // 1 image

  // ICONDIRENTRY
  buf[6] = size; // width
  buf[7] = size; // height
  buf[8] = 0; // palette colors
  buf[9] = 0; // reserved
  view.setUint16(10, 1, true); // planes
  view.setUint16(12, 32, true); // bpp
  view.setUint32(14, bmpHeaderSize + xorSize + andSize, true); // bytesInRes
  view.setUint32(18, headerSize + entrySize, true); // imageOffset

  // BITMAPINFOHEADER
  const hOff = headerSize + entrySize;
  view.setUint32(hOff + 0, bmpHeaderSize, true);
  view.setInt32(hOff + 4, size, true);
  view.setInt32(hOff + 8, size * 2, true); // height * 2 (XOR + AND)
  view.setUint16(hOff + 12, 1, true); // planes
  view.setUint16(hOff + 14, 32, true); // bpp
  view.setUint32(hOff + 16, 0, true); // BI_RGB
  view.setUint32(hOff + 20, xorSize + andSize, true);

  // Draw 32x32 rounded dark vinyl emblem with #E5482B terracotta label
  const xorOff = hOff + bmpHeaderSize;
  const andOff = xorOff + xorSize;
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    const bmpY = size - 1 - y; // BMP pixels are bottom-up
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Rounded square outer boundary
      const ax = Math.max(Math.abs(dx) - 10.5, 0);
      const ay = Math.max(Math.abs(dy) - 10.5, 0);
      const cornerDist = Math.sqrt(ax * ax + ay * ay);

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (cornerDist <= 4.5) {
        a = cornerDist > 3.6 ? Math.round(255 * Math.max(0, (4.5 - cornerDist) / 0.9)) : 255;
        // Dark slate background #0B0D10
        r = 11;
        g = 13;
        b = 16;

        if (dist <= 11.8) {
          // Vinyl body #1B2028 with subtle groove rings
          const groove = Math.sin(dist * 2.4) > 0.35 ? 6 : 0;
          r = 24 + groove;
          g = 28 + groove;
          b = 36 + groove;
        }
        if (dist <= 5.4 && dist > 1.7) {
          // Terracotta label #E5482B
          r = 229;
          g = 72;
          b = 43;
        }
        if (dist <= 1.7) {
          // Center spindle hole #F3F4F6
          r = 243;
          g = 244;
          b = 246;
        }
      }

      const pOff = xorOff + (bmpY * size + x) * 4;
      buf[pOff + 0] = b;
      buf[pOff + 1] = g;
      buf[pOff + 2] = r;
      buf[pOff + 3] = a;

      if (a === 0) {
        const maskByte = andOff + bmpY * andRowBytes + (x >> 3);
        buf[maskByte] |= 1 << (7 - (x & 7));
      }
    }
  }

  return buf;
}

function buildArtTrackPng(): Uint8Array {
  const size = 32;
  const rawRowBytes = 1 + size * 4;
  const raw = new Uint8Array(size * rawRowBytes);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * rawRowBytes;
    raw[rowStart] = 0; // PNG filter type 0
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const ax = Math.max(Math.abs(dx) - 10.5, 0);
      const ay = Math.max(Math.abs(dy) - 10.5, 0);
      const cornerDist = Math.sqrt(ax * ax + ay * ay);

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      if (cornerDist <= 4.5) {
        a = cornerDist > 3.6 ? Math.round(255 * Math.max(0, (4.5 - cornerDist) / 0.9)) : 255;
        r = 11;
        g = 13;
        b = 16;
        if (dist <= 11.8) {
          const groove = Math.sin(dist * 2.4) > 0.35 ? 6 : 0;
          r = 24 + groove;
          g = 28 + groove;
          b = 36 + groove;
        }
        if (dist <= 5.4 && dist > 1.7) {
          r = 229;
          g = 72;
          b = 43;
        }
        if (dist <= 1.7) {
          r = 243;
          g = 244;
          b = 246;
        }
      }
      const p = rowStart + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }

  // Adler-32
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < raw.length; i++) {
    s1 = (s1 + raw[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = ((s2 << 16) | s1) >>> 0;

  // Uncompressed zlib deflate block
  const zlibLen = 2 + 5 + raw.length + 4;
  const zlib = new Uint8Array(zlibLen);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  zlib[2] = 0x01; // BFINAL=1, BTYPE=00
  zlib[3] = raw.length & 0xff;
  zlib[4] = (raw.length >> 8) & 0xff;
  zlib[5] = (~raw.length) & 0xff;
  zlib[6] = ((~raw.length) >> 8) & 0xff;
  zlib.set(raw, 7);
  const aOff = 7 + raw.length;
  zlib[aOff] = (adler >>> 24) & 0xff;
  zlib[aOff + 1] = (adler >>> 16) & 0xff;
  zlib[aOff + 2] = (adler >>> 8) & 0xff;
  zlib[aOff + 3] = adler & 0xff;

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (bytes: Uint8Array) => {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };

  const makeChunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
    return out;
  };

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, size, false);
  ihdrView.setUint32(4, size, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = makeChunk('IHDR', ihdr);
  const c2 = makeChunk('IDAT', zlib);
  const c3 = makeChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  for (const part of [sig, c1, c2, c3]) {
    png.set(part, off);
    off += part.length;
  }
  return png;
}

function buildLocalServerMjs(): string {
  return `import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exec, execFile, spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\\r?\\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key && !process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore .env read errors
  }
}

loadEnvFile();

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT) || 3000;
const AUTO_CLOUDFLARE_TUNNEL =
  process.env.CLOUDFLARE_TUNNEL !== 'false' && !process.argv.includes('--no-tunnel');
const HEADLESS = process.argv.includes('--headless');

// Techo recomendado para equipo doméstico (Core 5 210H, 16 GB RAM, IP residencial):
// 6 usuarios activos simultáneos y máximo 3 búsquedas pesadas en paralelo (con cola automática).
const MAX_ACTIVE_USERS = Math.min(Math.max(Number(process.env.MAX_ACTIVE_USERS) || 6, 1), 20);
const MAX_PARALLEL_CURATIONS = Math.min(Math.max(Number(process.env.MAX_PARALLEL_CURATIONS) || 3, 1), 10);
const MAX_CURATION_QUEUE = 8;
const SESSION_TTL_MS = 3 * 60 * 1000;

const COVER_TRIBUTE_KEYWORDS = [
  'tribute', 'tributo', 'cover', 'karaoke', 'instrumental', 'lullaby', 'nanas',
  'reimagined', 'made famous', 'originally performed', 'in the style of',
  'al estilo de', 'piano version', 'acoustic cover', 'guitar cover', 'drum cover',
  'bass cover', 'vocal cover', 'parody', 'parodia', '8-bit', '8 bit',
  'music box', 'string quartet', 'orchestral version', 'vitamin string',
  'hit crew', 'rockabye', 'nightcore', 'slowed', 'sped up'
];

const VIDEO_KEYWORDS = [
  'official video', 'official music video', 'video oficial', 'videoclip',
  'music video', 'lyric video', 'lyrics video', 'con letra', 'mv)', '[mv]',
  'visualizer', 'official visual'
];

const LIVE_KEYWORDS = [
  '(live', '[live', 'live at', 'live in', 'live from', 'en vivo', 'directo',
  'concierto', 'concert', 'unplugged', 'mtv unplugged', 'rock in rio',
  'wembley', 'budokan', 'sun city'
];

// --- Concurrency & Session Guards ---
const activeSessions = new Map();
let sessionEpoch = crypto.randomUUID();

function kickAllRemoteVisitors() {
  activeSessions.clear();
  sessionEpoch = crypto.randomUUID();
}

function isLoopbackAddr(addr) {
  const ip = String(addr || '');
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function isTunnelOrProxy(req) {
  const h = req.headers || {};
  if (
    h['x-forwarded-for'] ||
    h['x-forwarded-host'] ||
    h['cf-connecting-ip'] ||
    h['forwarded'] ||
    h['via']
  ) {
    return true;
  }
  const host = String(h.host || '').toLowerCase();
  return host.includes('.trycloudflare.com');
}

function isDirectLocalOwner(req) {
  return isLoopbackAddr(req.socket?.remoteAddress) && !isTunnelOrProxy(req);
}

function isLinkPreviewBot(req) {
  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  return /whatsapp|telegrambot|facebookexternalhit|twitterbot|slackbot|discordbot|linkedinbot|applebot|skypeuripreview/.test(ua);
}

function parseCookies(cookieHeader) {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function pruneSessions(now) {
  for (const [sid, ts] of activeSessions.entries()) {
    if (now - ts > SESSION_TTL_MS || !sid.startsWith(sessionEpoch + ':')) {
      activeSessions.delete(sid);
    }
  }
}

function checkVisitorAdmission(req, isApiRoute) {
  if (isDirectLocalOwner(req)) {
    return { allowed: true, sid: 'owner', isNewCookie: false, kicked: false };
  }

  if (!isApiRoute && isLinkPreviewBot(req)) {
    return { allowed: true, sid: null, isNewCookie: false, kicked: false };
  }

  const now = Date.now();
  pruneSessions(now);

  const cookies = parseCookies(req.headers.cookie);
  const headerSid = String(req.headers['x-arttrack-session'] || '').trim();
  const existingSid = cookies.arttrack_sid || headerSid || '';

  if (existingSid && existingSid.startsWith(sessionEpoch + ':') && activeSessions.has(existingSid)) {
    activeSessions.set(existingSid, now);
    return { allowed: true, sid: existingSid, isNewCookie: false, kicked: false };
  }

  // If a remote tab makes an API request with an evicted/stale session token, reject instead of silently taking a slot
  if (isApiRoute && existingSid) {
    return { allowed: false, sid: null, isNewCookie: false, kicked: true };
  }

  if (activeSessions.size >= MAX_ACTIVE_USERS) {
    return { allowed: false, sid: null, isNewCookie: false, kicked: false };
  }

  const sid = sessionEpoch + ':' + crypto.randomUUID();
  activeSessions.set(sid, now);
  return { allowed: true, sid, isNewCookie: true, kicked: false };
}

let runningCurations = 0;
const curationWaiters = [];

async function runWithCurationSlot(taskFn) {
  if (runningCurations >= MAX_PARALLEL_CURATIONS) {
    if (curationWaiters.length >= MAX_CURATION_QUEUE) {
      const err = new Error('El servidor está procesando varias playlists a la vez. Espera unos segundos e inténtalo de nuevo.');
      err.statusCode = 503;
      throw err;
    }
    await new Promise((resolve) => curationWaiters.push(resolve));
  }
  runningCurations++;
  try {
    return await taskFn();
  } finally {
    runningCurations--;
    const next = curationWaiters.shift();
    if (next) next();
  }
}

// --- Cloudflare Quick Tunnel (cloudflared) Manager ---
const tunnelState = {
  enabled: AUTO_CLOUDFLARE_TUNNEL,
  status: AUTO_CLOUDFLARE_TUNNEL ? 'starting' : 'stopped',
  publicUrl: null,
  error: null,
  binarySource: null,
};

let tunnelProc = null;
let tunnelGeneration = 0;
let tunnelStartPromise = null;

function execFileAsync(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function getCloudflaredReleaseInfo() {
  const plat = process.platform;
  const arch = process.arch;
  const base = 'https://github.com/cloudflare/cloudflared/releases/latest/download/';
  if (plat === 'win32') {
    const file = arch === 'ia32' ? 'cloudflared-windows-386.exe' : 'cloudflared-windows-amd64.exe';
    return { url: base + file, binName: 'cloudflared.exe', isTgz: false };
  }
  if (plat === 'darwin') {
    const file = arch === 'arm64' ? 'cloudflared-darwin-arm64.tgz' : 'cloudflared-darwin-amd64.tgz';
    return { url: base + file, binName: 'cloudflared', isTgz: true };
  }
  if (plat === 'linux') {
    const file =
      arch === 'arm64'
        ? 'cloudflared-linux-arm64'
        : arch === 'arm'
        ? 'cloudflared-linux-arm'
        : 'cloudflared-linux-amd64';
    return { url: base + file, binName: 'cloudflared', isTgz: false };
  }
  return null;
}

async function ensureCloudflaredBinary() {
  try {
    await execFileAsync('cloudflared', ['--version']);
    return { binPath: 'cloudflared', source: 'system' };
  } catch {
    // Not installed globally on PATH; check local bin/ directory
  }

  const info = getCloudflaredReleaseInfo();
  if (!info) {
    throw new Error('Plataforma no compatible con descarga automática de cloudflared (' + process.platform + ').');
  }

  const binDir = path.join(__dirname, 'bin');
  const localBin = path.join(binDir, info.binName);
  if (fs.existsSync(localBin)) {
    if (process.platform !== 'win32') {
      try { fs.chmodSync(localBin, 0o755); } catch {}
    }
    return { binPath: localBin, source: 'local' };
  }

  tunnelState.status = 'downloading';
  tunnelState.error = null;
  fs.mkdirSync(binDir, { recursive: true });

  const res = await fetch(info.url, { redirect: 'follow', signal: AbortSignal.timeout(120000) });
  if (!res.ok) {
    throw new Error('No se pudo descargar cloudflared (HTTP ' + res.status + ').');
  }
  const buf = Buffer.from(await res.arrayBuffer());

  if (info.isTgz) {
    const tgzPath = path.join(binDir, 'cloudflared.tgz.tmp');
    fs.writeFileSync(tgzPath, buf);
    try {
      await execFileAsync('tar', ['-xzf', tgzPath, '-C', binDir]);
    } finally {
      try { fs.unlinkSync(tgzPath); } catch {}
    }
    if (!fs.existsSync(localBin)) {
      throw new Error('El paquete descargado de cloudflared no contiene el binario esperado.');
    }
  } else {
    const tmpPath = localBin + '.tmp';
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, localBin);
  }

  if (process.platform !== 'win32') {
    fs.chmodSync(localBin, 0o755);
  }
  return { binPath: localBin, source: 'local' };
}

function killTunnelProcNow(proc) {
  if (!proc) return;
  try {
    if (process.platform === 'win32' && proc.pid) {
      execFile('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }, () => {});
    } else {
      proc.kill('SIGTERM');
    }
  } catch {}
}

async function stopCloudflareTunnelAsync() {
  tunnelGeneration++;
  const proc = tunnelProc;
  tunnelProc = null;
  tunnelState.status = 'stopped';
  tunnelState.publicUrl = null;
  tunnelState.error = null;
  if (!proc) return;

  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    proc.once('close', finish);
    killTunnelProcNow(proc);
    setTimeout(() => {
      try { proc.kill('SIGKILL'); } catch {}
      finish();
    }, 1500);
  });
}

function stopCloudflareTunnel() {
  tunnelGeneration++;
  const proc = tunnelProc;
  tunnelProc = null;
  tunnelState.status = 'stopped';
  tunnelState.publicUrl = null;
  tunnelState.error = null;
  killTunnelProcNow(proc);
}

function startCloudflareTunnel() {
  const myGen = ++tunnelGeneration;

  tunnelStartPromise = (async () => {
    const oldProc = tunnelProc;
    tunnelProc = null;
    tunnelState.enabled = true;
    tunnelState.status = 'starting';
    tunnelState.publicUrl = null;
    tunnelState.error = null;

    if (oldProc) {
      await new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        oldProc.once('close', finish);
        killTunnelProcNow(oldProc);
        setTimeout(() => {
          try { oldProc.kill('SIGKILL'); } catch {}
          finish();
        }, 1500);
      });
    }

    if (myGen !== tunnelGeneration) return;

    try {
      const { binPath, source } = await ensureCloudflaredBinary();
      tunnelState.binarySource = source;
      if (myGen !== tunnelGeneration) return;

      tunnelState.status = 'starting';
      const proc = spawn(
        binPath,
        ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + PORT],
        { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
      );
      tunnelProc = proc;

      let candidateUrl = null;
      let connectionRegistered = false;
      let verifyStarted = false;

      const verifyAndPromoteUrl = async () => {
        if (verifyStarted || !candidateUrl) return;
        verifyStarted = true;
        tunnelState.status = 'verifying';

        // Wait up to 4.5s for cloudflared to report Registered tunnel connection
        for (let i = 0; i < 15 && !connectionRegistered; i++) {
          if (myGen !== tunnelGeneration || tunnelProc !== proc) return;
          await new Promise((r) => setTimeout(r, 300));
        }

        // Probe /api/health through Cloudflare edge so the URL already responds when copied to mobile
        for (let attempt = 0; attempt < 8; attempt++) {
          if (myGen !== tunnelGeneration || tunnelProc !== proc) return;
          try {
            const probe = await fetch(candidateUrl + '/api/health', {
              signal: AbortSignal.timeout(2200),
            });
            if (probe.ok) {
              if (myGen !== tunnelGeneration || tunnelProc !== proc) return;
              tunnelState.publicUrl = candidateUrl;
              tunnelState.status = 'ready';
              tunnelState.error = null;
              console.log('Acceso móvil/externo (Cloudflare Quick Tunnel): ' + candidateUrl);
              return;
            }
          } catch {
            // DNS/edge propagation still settling
          }
          await new Promise((r) => setTimeout(r, 850));
        }

        if (myGen === tunnelGeneration && tunnelProc === proc && connectionRegistered) {
          tunnelState.publicUrl = candidateUrl;
          tunnelState.status = 'ready';
          tunnelState.error = null;
          console.log('Acceso móvil/externo (Cloudflare Quick Tunnel): ' + candidateUrl);
        }
      };

      const handleChunk = (chunk) => {
        if (myGen !== tunnelGeneration || tunnelProc !== proc) return;
        const text = String(chunk || '');
        if (/registered tunnel connection|connection\\s+[a-f0-9-]+\\s+registered/i.test(text)) {
          connectionRegistered = true;
        }
        const match = text.match(/https:\\/\\/[a-z0-9-]+\\.trycloudflare\\.com/i);
        if (match && !candidateUrl) {
          candidateUrl = match[0];
          verifyAndPromoteUrl();
        }
      };

      proc.stdout?.on('data', handleChunk);
      proc.stderr?.on('data', handleChunk);

      proc.on('error', (err) => {
        if (myGen !== tunnelGeneration || tunnelProc !== proc) return;
        tunnelProc = null;
        tunnelState.status = 'error';
        tunnelState.publicUrl = null;
        tunnelState.error = err?.message || 'Error al iniciar cloudflared.';
      });

      proc.on('close', (code) => {
        if (myGen !== tunnelGeneration || tunnelProc !== proc) return;
        tunnelProc = null;
        if (tunnelState.status !== 'error' && tunnelState.status !== 'stopped') {
          tunnelState.status = 'error';
          tunnelState.publicUrl = null;
          tunnelState.error = 'El túnel Cloudflare se cerró inesperadamente (código ' + (code ?? '?') + ').';
        }
      });
    } catch (err) {
      if (myGen !== tunnelGeneration) return;
      tunnelState.status = 'error';
      tunnelState.publicUrl = null;
      tunnelState.error = err?.message || 'No se pudo iniciar Cloudflare Quick Tunnel.';
      console.warn('[Cloudflare Tunnel]', tunnelState.error);
    }
  })();

  return tunnelStartPromise;
}

function getNetworkInfo() {
  const interfaces = os.networkInterfaces();
  const lanUrls = [];

  for (const entries of Object.values(interfaces)) {
    for (const info of entries || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      lanUrls.push('http://' + info.address + ':' + PORT);
    }
  }

  return {
    appName: 'MartTracks Escritorio',
    port: PORT,
    lanUrls,
    localUrl: 'http://localhost:' + PORT,
    tunnel: {
      enabled: tunnelState.enabled,
      status: tunnelState.status,
      publicUrl: tunnelState.publicUrl,
      error: tunnelState.error,
      binarySource: tunnelState.binarySource,
    },
    activeUsers: activeSessions.size,
    maxActiveUsers: MAX_ACTIVE_USERS,
    maxParallelCurations: MAX_PARALLEL_CURATIONS,
  };
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\\s]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
}

function normalizeSongKey(title) {
  return normalizeText(
    String(title || '')
      .replace(/\\([^)]*(remaster|version|edit|mono|stereo|deluxe|anniversary|mix)[^)]*\\)/gi, '')
      .replace(/\\[[^\\]]*(remaster|version|edit|mono|stereo|deluxe|anniversary|mix)[^\\]]*\\]/gi, '')
      .replace(/\\s+-\\s+(remaster|single|album|radio|20\\d{2}|19\\d{2}).*$/i, '')
  );
}

function isMixedArtistTarget(targetArtist) {
  const n = normalizeText(targetArtist);
  return !n || n === 'varios artistas' || n === 'various artists' || n === 'varios';
}

function extractArtistFromPrompt(prompt, explicitArtist) {
  if (explicitArtist && explicitArtist.trim()) return explicitArtist.trim();
  return String(prompt || '')
    .trim()
    .replace(/^haz\\s+una\\s+playlist\\s+con\\s+los\\s+mejores\\s+[eé]xitos\\s+de\\s+/i, '')
    .replace(/^los\\s+mejores\\s+[eé]xitos\\s+de\\s+/i, '')
    .trim();
}

function isSingleArtistMatch(candidateName, referenceArtist) {
  const normCandidate = normalizeText(candidateName);
  const normRef = normalizeText(referenceArtist);
  if (!normCandidate || !normRef) return false;
  if (normCandidate === normRef) return true;

  for (const kw of COVER_TRIBUTE_KEYWORDS) {
    if (normCandidate.includes(kw) && !normRef.includes(kw)) return false;
  }

  if (normRef.length >= 3) {
    if (
      normCandidate.startsWith(normRef + ' and ') ||
      normCandidate.startsWith(normRef + ' feat') ||
      normCandidate.startsWith(normRef + ' ft ') ||
      normCandidate.startsWith(normRef + ' with ') ||
      normCandidate.startsWith(normRef + ' x ') ||
      normRef.startsWith(normCandidate + ' and ') ||
      normRef.startsWith(normCandidate + ' feat') ||
      normRef.startsWith(normCandidate + ' ft ') ||
      normRef.startsWith(normCandidate + ' with ')
    ) {
      return true;
    }
  }

  const stripThe = (s) => s.replace(/^the\\s+/, '');
  if (stripThe(normCandidate) === stripThe(normRef)) return true;
  return normCandidate.replace(/\\s+/g, '') === normRef.replace(/\\s+/g, '');
}

function extractChannelBase(channelName) {
  return normalizeText(
    String(channelName || '')
      .replace(/\\s*-\\s*topic$/i, '')
      .replace(/\\s+topic$/i, '')
      .replace(/\\s+official$/i, '')
      .replace(/\\s+oficial$/i, '')
      .replace(/vevo$/i, '')
  );
}

function isOfficialArtistChannel(channelName, targetArtist, trackArtist) {
  if (!channelName) return false;
  const channelBase = extractChannelBase(channelName);
  if (!channelBase) return false;

  const mixed = isMixedArtistTarget(targetArtist);
  const primaryRef = mixed ? trackArtist : targetArtist;
  if (isSingleArtistMatch(channelBase, primaryRef)) return true;

  if (!mixed && trackArtist && isSingleArtistMatch(trackArtist, targetArtist)) {
    return isSingleArtistMatch(channelBase, trackArtist);
  }
  return false;
}

function titleMatchesTrack(videoTitle, trackTitle) {
  const normVideo = normalizeSongKey(videoTitle) || normalizeText(videoTitle);
  const normTrack = normalizeSongKey(trackTitle) || normalizeText(trackTitle);
  if (!normVideo || !normTrack) return false;
  if (normVideo.includes(normTrack) || normTrack.includes(normVideo)) return true;
  const words = normTrack.split(' ').filter((w) => w.length >= 2);
  if (words.length === 0) return false;
  const matched = words.filter((w) => normVideo.includes(w)).length;
  return matched / words.length >= 0.7;
}

function formatMillis(ms) {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return null;
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
}

function extractYtInitialData(html) {
  const markers = ['var ytInitialData = ', 'window["ytInitialData"] = '];
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const start = idx + marker.length;
    const endScript = html.indexOf(';</script>', start);
    if (endScript !== -1) {
      try {
        return JSON.parse(html.slice(start, endScript));
      } catch {
        // Fallback below
      }
    }
  }
  return null;
}

function extractSearchVideoRenderers(ytData) {
  const out = [];
  const contents =
    ytData?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents;
  if (!Array.isArray(contents)) return out;
  for (const section of contents) {
    const items = section?.itemSectionRenderer?.contents;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (item?.videoRenderer) out.push(item.videoRenderer);
    }
  }
  return out;
}

async function queryYouTubeSearch(searchQuery) {
  try {
    const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(searchQuery) + '&hl=en&gl=US';
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const ytData = extractYtInitialData(html);
    if (!ytData) return [];
    return extractSearchVideoRenderers(ytData);
  } catch {
    return [];
  }
}

function pickBestCandidate(renderers, track, targetArtist, opts) {
  let best = null;
  let bestScore = -999;
  const tLower = (track.title || '').toLowerCase();
  const aLower = (targetArtist || '').toLowerCase();
  const normAlbum = normalizeText(track.album || '');
  const normTrackTitle = normalizeSongKey(track.title || '');

  for (const r of renderers.slice(0, 15)) {
    if (!r.videoId) continue;
    const videoTitle = (r.title?.runs || []).map((x) => x.text || '').join('');
    const vLower = videoTitle.toLowerCase();
    const channel = (r.ownerText?.runs || r.longBylineText?.runs || []).map((x) => x.text || '').join('');
    const cLower = channel.toLowerCase();
    const snippet = (r.detailedMetadataSnippets || [])
      .flatMap((s) => (s.snippetText?.runs || []).map((x) => x.text || ''))
      .join(' ');
    const sLower = snippet.toLowerCase();
    const combined = vLower + ' ' + sLower + ' ' + cLower;

    if (!isOfficialArtistChannel(channel, targetArtist, track.artist)) continue;
    if (COVER_TRIBUTE_KEYWORDS.some((kw) => combined.includes(kw) && !tLower.includes(kw) && !aLower.includes(kw))) continue;
    if (VIDEO_KEYWORDS.some((kw) => vLower.includes(kw) && !tLower.includes(kw))) continue;
    if (opts.excludeLive && (LIVE_KEYWORDS.some((kw) => (vLower.includes(kw) || sLower.includes(kw)) && !tLower.includes(kw)) || (/\\blive\\b/i.test(vLower) && !/\\blive\\b/i.test(tLower)))) continue;
    if (opts.excludeRemixes && (vLower.includes('remix') || vLower.includes('club mix')) && !tLower.includes('remix')) continue;
    if (!titleMatchesTrack(videoTitle, track.title)) continue;

    const isTopic = cLower.endsWith(' - topic') || cLower.endsWith(' topic');
    const hasProvidedBy = sLower.includes('provided to youtube') || sLower.includes('auto-generated by youtube');
    if (opts.strictTopicOnly && !isTopic && !hasProvidedBy) continue;

    let score = 0;
    if (isTopic) score += 75;
    if (hasProvidedBy) score += 55;
    if (normalizeSongKey(videoTitle) === normTrackTitle) score += 25;
    if (normAlbum && normAlbum.length >= 3 && normalizeText(snippet).includes(normAlbum)) score += 30;

    if (score > bestScore) {
      bestScore = score;
      const thumbs = r.thumbnail?.thumbnails || [];
      best = {
        videoId: r.videoId,
        channelName: channel || track.artist + ' - Topic',
        isTopicChannel: isTopic,
        hasProvidedBySnippet: hasProvidedBy,
        durationText: r.lengthText?.simpleText || null,
        thumbnailUrl: thumbs[thumbs.length - 1]?.url || null,
      };
    }
  }

  if (!best || bestScore < 20) return null;
  return best;
}

const ytTrackCache = new Map();

async function resolveYouTubeArtTrack(track, targetArtist, opts) {
  const ytKey = normalizeText(targetArtist) + '|' + normalizeSongKey(track.title) + '|' + opts.strictTopicOnly + '|' + opts.excludeLive + '|' + opts.excludeRemixes;
  const cached = ytTrackCache.get(ytKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const queryArtist = isMixedArtistTarget(targetArtist) ? track.artist : targetArtist;
  const r1 = await queryYouTubeSearch(queryArtist + ' ' + track.title + ' "Provided to YouTube by"');
  let best = pickBestCandidate(r1, track, targetArtist, opts);

  if (!best) {
    const r2 = await queryYouTubeSearch(queryArtist + ' ' + track.title + ' "' + queryArtist + ' - Topic"');
    best = pickBestCandidate(r2, track, targetArtist, opts);
  }

  if (best) {
    if (ytTrackCache.size > 1500) ytTrackCache.clear();
    ytTrackCache.set(ytKey, { value: best, expiresAt: Date.now() + 30 * 60 * 1000 });
  }
  return best;
}

async function fetchItunesCatalog(artist, excludeLive, excludeRemixes) {
  const encoded = encodeURIComponent(artist);
  const [songRes, artistRes] = await Promise.all([
    fetch('https://itunes.apple.com/search?term=' + encoded + '&entity=song&attribute=artistTerm&limit=200', {
      signal: AbortSignal.timeout(4500),
    }),
    fetch('https://itunes.apple.com/search?term=' + encoded + '&entity=musicArtist&limit=5', {
      signal: AbortSignal.timeout(3500),
    }),
  ]);

  const raw = [];
  if (songRes.ok) {
    const sd = await songRes.json();
    raw.push(...(sd.results || []));
  }

  if (artistRes.ok) {
    const ad = await artistRes.json();
    const match = (ad.results || []).find((a) => a.artistName && isSingleArtistMatch(a.artistName, artist));
    if (match?.artistId) {
      const albRes = await fetch('https://itunes.apple.com/lookup?id=' + match.artistId + '&entity=album&limit=45', {
        signal: AbortSignal.timeout(4000),
      });
      if (albRes.ok) {
        const albData = await albRes.json();
        const albumIds = (albData.results || [])
          .filter(
            (r) =>
              r.wrapperType === 'collection' &&
              r.collectionId &&
              !/\\b(live|en vivo|concert|concierto|unplugged|greatest|platinum|essential|collection|hits|remixes|anthology|box set)\\b/i.test(
                r.collectionName || ''
              )
          )
          .slice(0, 36)
          .map((r) => r.collectionId);

        const batches = [];
        if (albumIds.slice(0, 18).length > 0) batches.push(albumIds.slice(0, 18));
        if (albumIds.slice(18, 36).length > 0) batches.push(albumIds.slice(18, 36));

        const discResponses = await Promise.all(
          batches.map((b) =>
            fetch('https://itunes.apple.com/lookup?id=' + b.join(',') + '&entity=song', {
              signal: AbortSignal.timeout(4500),
            }).catch(() => null)
          )
        );
        for (const discRes of discResponses) {
          if (discRes && discRes.ok) {
            const discData = await discRes.json();
            for (const row of discData.results || []) {
              if (row.wrapperType === 'track') raw.push(row);
            }
          }
        }
      }
    }
  }

  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item.trackName || !item.artistName) continue;
    if (!isSingleArtistMatch(item.artistName, artist)) continue;
    const tLower = item.trackName.toLowerCase();
    const cLower = (item.collectionName || '').toLowerCase();
    if (COVER_TRIBUTE_KEYWORDS.some((kw) => (tLower.includes(kw) || cLower.includes(kw)) && !artist.toLowerCase().includes(kw))) continue;
    if (excludeLive && (LIVE_KEYWORDS.some((kw) => tLower.includes(kw) || cLower.includes(kw)) || /\\blive\\b/i.test(tLower))) continue;
    if (excludeRemixes && (tLower.includes('remix') || cLower.includes('remix'))) continue;

    const key = normalizeSongKey(item.trackName);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    out.push({
      title: item.trackName.trim(),
      artist,
      album: item.collectionName || 'Álbum oficial',
      year: item.releaseDate ? new Date(item.releaseDate).getUTCFullYear() : 2000,
      durationText: formatMillis(item.trackTimeMillis) || '03:45',
      artworkUrl: item.artworkUrl100 ? item.artworkUrl100.replace('100x100bb', '600x600bb') : null,
      previewUrl: item.previewUrl || null,
    });
  }
  return out;
}

async function fetchGeminiTopHits(artist, prompt, count) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  for (const model of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(8500),
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt + '. Devuelve ' + count + ' canciones originales de estudio de ' + artist + ' en JSON { "tracks": [{"title": "...", "album": "..."}] }' }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.tracks) && parsed.tracks.length > 0) return parsed.tracks;
    } catch {
      // Fall back to next model or official catalog
    }
  }
  return null;
}

const catalogCache = new Map();

async function handleCurate(req, res) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');

  const prompt = body.prompt || '';
  const targetArtist = extractArtistFromPrompt(prompt, body.artist);
  const requestedTarget = Math.min(Math.max(Number(body.trackCount) || 12, 3), 100);
  const strictTopicOnly = body.strictTopicOnly !== false;
  const excludeLive = body.excludeLive !== false;
  const excludeRemixes = body.excludeRemixes !== false;
  const excludeTitles = Array.isArray(body.excludeTitles) ? body.excludeTitles : [];

  const result = await runWithCurationSlot(async () => {
    const seenKeys = new Set(excludeTitles.map((t) => normalizeSongKey(t)).filter(Boolean));
    const cacheKey = normalizeText(targetArtist) + '|' + excludeLive + '|' + excludeRemixes;
    const cachedEntry = catalogCache.get(cacheKey);
    let catalog = cachedEntry && cachedEntry.expiresAt > Date.now() ? cachedEntry.items : null;
    if (!catalog) {
      catalog = await fetchItunesCatalog(targetArtist, excludeLive, excludeRemixes);
      if (catalog.length > 0) {
        catalogCache.set(cacheKey, { items: catalog, expiresAt: Date.now() + 10 * 60 * 1000 });
      }
    }

    const candidates = [];
    const attemptedTitles = [];

    if (excludeTitles.length === 0) {
      const aiTracks = await fetchGeminiTopHits(targetArtist, prompt, Math.min(requestedTarget + 8, 40));
      if (aiTracks) {
        for (const t of aiTracks) {
          if (!t?.title) continue;
          const k = normalizeSongKey(t.title);
          if (!k || seenKeys.has(k)) continue;
          seenKeys.add(k);
          attemptedTitles.push(t.title);
          const catMatch = catalog.find((c) => normalizeSongKey(c.title) === k);
          candidates.push({
            title: t.title,
            artist: targetArtist,
            album: catMatch?.album || t.album || 'Álbum oficial',
            year: catMatch?.year || 2000,
            durationText: catMatch?.durationText || '03:45',
            artworkUrl: catMatch?.artworkUrl || null,
            previewUrl: catMatch?.previewUrl || null,
          });
        }
      }
    }

    for (const cat of catalog) {
      if (candidates.length >= requestedTarget + 10) break;
      const k = normalizeSongKey(cat.title);
      if (!k || seenKeys.has(k)) continue;
      seenKeys.add(k);
      attemptedTitles.push(cat.title);
      candidates.push(cat);
    }

    const resolved = new Array(candidates.length).fill(null);
    let cursor = 0;

    async function worker() {
      while (cursor < candidates.length) {
        const idx = cursor++;
        const c = candidates[idx];
        const yt = await resolveYouTubeArtTrack(c, targetArtist, { strictTopicOnly, excludeLive, excludeRemixes });
        if (!yt) continue;
        resolved[idx] = {
          id: Date.now() + '-' + idx + '-' + normalizeSongKey(c.title).replace(/\\s+/g, '-'),
          title: c.title,
          artist: c.artist,
          album: c.album,
          year: c.year,
          videoId: yt.videoId,
          watchUrl: 'https://music.youtube.com/watch?v=' + yt.videoId,
          channelName: yt.channelName,
          durationText: c.durationText || yt.durationText || '03:45',
          artworkUrl: c.artworkUrl || yt.thumbnailUrl || null,
          previewUrl: c.previewUrl || null,
        };
      }
    }

    await Promise.all(Array.from({ length: Math.min(12, candidates.length) }, () => worker()));

    const tracks = resolved.filter(Boolean).slice(0, requestedTarget);
    return {
      playlistTitle: 'Mejores éxitos de ' + targetArtist + ' · Solo ArtTracks',
      artist: targetArtist,
      curationNote: 'ArtTracks oficiales verificados en el canal de ' + targetArtist + ' (portada estática 1:1).',
      tracks,
      attemptedTitles,
    };
  });

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(result));
}

async function resolveYtmQueueUrl(ids) {
  const clean = ids.filter(Boolean).slice(0, 50);
  const fallback = 'https://www.youtube.com/watch_videos?video_ids=' + clean.join(',');
  try {
    const res = await fetch(fallback, {
      redirect: 'manual',
      signal: AbortSignal.timeout(3500),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36',
        Cookie: 'SOCS=CAI',
      },
    });
    const loc = res.headers.get('location');
    if (loc) {
      const u = new URL(loc, 'https://www.youtube.com');
      const v = u.searchParams.get('v') || clean[0];
      const list = u.searchParams.get('list');
      if (list) return 'https://music.youtube.com/watch?v=' + encodeURIComponent(v) + '&list=' + encodeURIComponent(list);
    }
  } catch {
    // fallback
  }
  return fallback;
}

async function handleYtmQueue(req, res) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  const ids = Array.isArray(body.videoIds) ? body.videoIds.filter(Boolean) : [];
  const groups = [];
  for (let i = 0; i < ids.length; i += 50) groups.push(ids.slice(i, i + 50));
  const urls = await Promise.all(groups.map((g) => resolveYtmQueueUrl(g)));
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ urls }));
}

async function handleArtists(urlObj, res) {
  const query = (urlObj.searchParams.get('q') || '').trim();
  if (query.length < 2) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ artists: [] }));
    return;
  }

  try {
    const encoded = encodeURIComponent(query);
    const [artistRes, songRes] = await Promise.all([
      fetch('https://itunes.apple.com/search?term=' + encoded + '&entity=musicArtist&limit=6', { signal: AbortSignal.timeout(2500) }),
      fetch('https://itunes.apple.com/search?term=' + encoded + '&entity=song&limit=12', { signal: AbortSignal.timeout(2500) }),
    ]);

    const artistJson = artistRes.ok ? await artistRes.json() : { results: [] };
    const songJson = songRes.ok ? await songRes.json() : { results: [] };
    const map = new Map();
    const qLower = query.toLowerCase();

    const scoreName = (name, base) => {
      const lower = name.toLowerCase();
      if (lower === qLower) return base + 40;
      if (lower.startsWith(qLower)) return base + 25;
      if (lower.includes(qLower)) return base + 10;
      return base;
    };

    for (const a of artistJson.results || []) {
      if (!a.artistName) continue;
      const key = a.artistName.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          id: String(a.artistId || key),
          name: a.artistName.trim(),
          genre: a.primaryGenreName || 'Artista',
          sampleAlbum: null,
          artworkUrl: null,
          score: scoreName(a.artistName, 50),
        });
      }
    }

    for (const s of songJson.results || []) {
      if (!s.artistName) continue;
      const key = s.artistName.trim().toLowerCase();
      const art = s.artworkUrl100 ? s.artworkUrl100.replace('100x100bb', '200x200bb') : null;
      const existing = map.get(key);
      if (existing) {
        if (!existing.artworkUrl && art) existing.artworkUrl = art;
        if (!existing.sampleAlbum && s.collectionName) existing.sampleAlbum = s.collectionName;
        if (existing.genre === 'Artista' && s.primaryGenreName) existing.genre = s.primaryGenreName;
        existing.score += 5;
      } else {
        map.set(key, {
          id: String(s.artistId || key),
          name: s.artistName.trim(),
          genre: s.primaryGenreName || 'Artista',
          sampleAlbum: s.collectionName || null,
          artworkUrl: art,
          score: scoreName(s.artistName, 20),
        });
      }
    }

    const artists = Array.from(map.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map(({ id, name, genre, sampleAlbum, artworkUrl }) => ({ id, name, genre, sampleAlbum, artworkUrl }));

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ artists }));
  } catch {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ artists: [] }));
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', 'http://localhost:' + PORT);

    if (req.method === 'GET' && urlObj.pathname === '/favicon.ico') {
      const icoPath = path.join(__dirname, 'arttrack.ico');
      if (fs.existsSync(icoPath)) {
        res.writeHead(200, { 'Content-Type': 'image/x-icon', 'Cache-Control': 'public, max-age=86400' });
        res.end(fs.readFileSync(icoPath));
      } else {
        res.writeHead(204);
        res.end();
      }
      return;
    }

    if (req.method === 'GET' && urlObj.pathname === '/arttrack.png') {
      const pngPath = path.join(__dirname, 'arttrack.png');
      if (fs.existsSync(pngPath)) {
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
        res.end(fs.readFileSync(pngPath));
      } else {
        res.writeHead(404);
        res.end();
      }
      return;
    }

    if (req.method === 'GET' && urlObj.pathname === '/api/health') {
      pruneSessions(Date.now());
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, activeUsers: activeSessions.size, maxActiveUsers: MAX_ACTIVE_USERS }));
      return;
    }

    if (req.method === 'POST' && urlObj.pathname === '/api/shutdown') {
      if (!isDirectLocalOwner(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Solo permitido desde este ordenador.' }));
        return;
      }
      kickAllRemoteVisitors();
      stopCloudflareTunnel();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      setTimeout(() => process.exit(0), 120);
      return;
    }

    if (req.method === 'POST' && urlObj.pathname === '/api/tunnel/restart') {
      if (!isDirectLocalOwner(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Solo permitido desde este ordenador.' }));
        return;
      }
      kickAllRemoteVisitors();
      startCloudflareTunnel();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, tunnel: getNetworkInfo().tunnel, activeUsers: 0 }));
      return;
    }

    if (req.method === 'POST' && urlObj.pathname === '/api/tunnel/stop') {
      if (!isDirectLocalOwner(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Solo permitido desde este ordenador.' }));
        return;
      }
      kickAllRemoteVisitors();
      await stopCloudflareTunnelAsync();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, tunnel: getNetworkInfo().tunnel, activeUsers: 0 }));
      return;
    }

    if (req.method === 'POST' && urlObj.pathname === '/api/sessions/kick') {
      if (!isDirectLocalOwner(req)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Solo permitido desde este ordenador.' }));
        return;
      }
      kickAllRemoteVisitors();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, activeUsers: 0 }));
      return;
    }

    const isApiRoute = urlObj.pathname.startsWith('/api/');
    const admission = checkVisitorAdmission(req, isApiRoute);
    if (!admission.allowed) {
      const msg = admission.kicked
        ? 'Tu sesión se cerró porque el anfitrión reinició o cerró el acceso. Recarga la página con el enlace actual.'
        : 'Aforo completo: actualmente hay ' + MAX_ACTIVE_USERS + ' visitantes usando MartTracks Escritorio en este servidor. Inténtalo de nuevo en unos minutos.';
      const status = admission.kicked ? 401 : 503;
      if (isApiRoute) {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: msg, kicked: admission.kicked }));
      } else {
        res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html lang="es"><body style="background:#0b0d10;color:#f3f4f6;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;"><div style="max-width:440px;background:#12151b;border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:24px;"><h2 style="margin-bottom:8px;">' + (admission.kicked ? 'Sesión cerrada' : 'Servidor en capacidad máxima') + '</h2><p style="color:#9ca3af;font-size:14px;">' + msg + '</p></div></body></html>');
      }
      return;
    }

    const extraHeaders = {};
    if (admission.isNewCookie && admission.sid) {
      extraHeaders['Set-Cookie'] = 'arttrack_sid=' + encodeURIComponent(admission.sid) + '; Path=/; SameSite=Lax';
    }

    if (req.method === 'GET' && urlObj.pathname === '/api/network-info') {
      res.writeHead(200, { ...extraHeaders, 'Content-Type': 'application/json; charset=utf-8' });
      const netInfo = getNetworkInfo();
      if (isTunnelOrProxy(req) || !isDirectLocalOwner(req)) {
        res.end(
          JSON.stringify({
            appName: netInfo.appName,
            port: netInfo.port,
            isOwner: false,
            lanUrls: [],
            localUrl: null,
            tunnel: null,
            activeUsers: netInfo.activeUsers,
            maxActiveUsers: netInfo.maxActiveUsers,
            maxParallelCurations: netInfo.maxParallelCurations,
          })
        );
      } else {
        res.end(JSON.stringify({ ...netInfo, isOwner: true }));
      }
      return;
    }
    if (req.method === 'GET' && urlObj.pathname === '/api/artists') {
      await handleArtists(urlObj, res);
      return;
    }
    if (req.method === 'POST' && urlObj.pathname === '/api/curate') {
      await handleCurate(req, res);
      return;
    }
    if (req.method === 'POST' && urlObj.pathname === '/api/ytm-queue') {
      await handleYtmQueue(req, res);
      return;
    }

    const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
    res.writeHead(200, { ...extraHeaders, 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch (err) {
    const code = err?.statusCode || 500;
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: err?.message || 'Error interno' }));
  }
});

server.on('error', (err) => {
  if (err?.code === 'EADDRINUSE') {
    console.log('MartTracks Escritorio ya estaba ejecutándose en el puerto ' + PORT + '.');
    process.exit(0);
  }
  console.error(err);
  process.exit(1);
});

process.on('SIGINT', () => {
  kickAllRemoteVisitors();
  stopCloudflareTunnel();
  process.exit(0);
});
process.on('SIGTERM', () => {
  kickAllRemoteVisitors();
  stopCloudflareTunnel();
  process.exit(0);
});
process.on('exit', () => {
  if (tunnelProc) {
    killTunnelProcNow(tunnelProc);
  }
});

server.listen(PORT, HOST, () => {
  const net = getNetworkInfo();
  console.log('\\nMartTracks Escritorio (MostazaLabs) ejecutándose en: ' + net.localUrl);
  if (net.lanUrls.length > 0) {
    console.log('Red local Wi-Fi: ' + net.lanUrls[0]);
  }
  console.log('Límite de seguridad: máximo ' + MAX_ACTIVE_USERS + ' usuarios simultáneos · ' + MAX_PARALLEL_CURATIONS + ' curaciones en paralelo.');
  if (AUTO_CLOUDFLARE_TUNNEL) {
    startCloudflareTunnel();
  }
  if (!HEADLESS) {
    const cmd = process.platform === 'win32' ? 'start "" "' + net.localUrl + '"' : process.platform === 'darwin' ? 'open "' + net.localUrl + '"' : 'xdg-open "' + net.localUrl + '"';
    exec(cmd, () => {});
  }
});
`;
}

function buildLocalLauncherMjs(): string {
  return `import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn, exec } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const BASE_URL = 'http://127.0.0.1:' + PORT;
const OPEN_URL = 'http://localhost:' + PORT;

function openBrowser() {
  const cmd =
    process.platform === 'win32'
      ? 'start "" "' + OPEN_URL + '"'
      : process.platform === 'darwin'
      ? 'open "' + OPEN_URL + '"'
      : 'xdg-open "' + OPEN_URL + '"';
  exec(cmd, () => {});
}

async function isServerAlive() {
  try {
    const res = await fetch(BASE_URL + '/api/health', { signal: AbortSignal.timeout(800) });
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  if (await isServerAlive()) {
    openBrowser();
    return;
  }

  const logFd = fs.openSync(path.join(__dirname, 'arttrack.log'), 'a');
  const child = spawn(process.execPath, [path.join(__dirname, 'server.mjs'), '--headless'], {
    cwd: __dirname,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', logFd, logFd],
  });
  child.unref();

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 200));
    if (await isServerAlive()) {
      openBrowser();
      return;
    }
  }
  openBrowser();
}

main().catch(() => {
  openBrowser();
});
`;
}

function buildLocalIndexHtml(): string {
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MartTracks Escritorio · MostazaLabs</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        background: #0b0d10;
        color: #f3f4f6;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        line-height: 1.5;
        min-height: 100vh;
      }
      .shell { max-width: 1120px; margin: 0 auto; padding: 24px 16px 60px; }
      header {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
        padding-bottom: 16px; margin-bottom: 20px; border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      .brand { font-weight: 700; font-size: 18px; letter-spacing: -0.01em; }
      .tunnel-bar {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
        margin-bottom: 18px; padding: 11px 14px; border-radius: 10px;
        background: #12151b; border: 1px solid rgba(255,255,255,0.1);
        font-size: 12.5px; color: #d1d5db;
      }
      .tunnel-url { font-family: monospace; color: #f3f4f6; word-break: break-all; text-decoration: none; }
      .tunnel-url:hover { text-decoration: underline; color: #ffffff; }
      .tunnel-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .grid { display: grid; grid-template-columns: 360px 1fr; gap: 20px; align-items: start; }
      @media (max-width: 860px) { .grid { grid-template-columns: 1fr; } }
      .card {
        background: #12151b; border: 1px solid rgba(255,255,255,0.1);
        border-radius: 12px; padding: 18px;
      }
      .lead { font-size: 13.5px; font-weight: 600; color: #d1d5db; margin-bottom: 8px; }
      input[type="search"] {
        width: 100%; background: #0b0d10; border: 1px solid rgba(255,255,255,0.14);
        border-radius: 9px; padding: 12px 13px; color: #f3f4f6; font-size: 15px;
      }
      input[type="search"]:focus { outline: none; border-color: #e5482b; }
      .suggestions {
        margin-top: 8px; background: #0b0d10; border: 1px solid rgba(255,255,255,0.12);
        border-radius: 9px; max-height: 260px; overflow-y: auto;
      }
      .artist-opt, .selected-card {
        width: 100%; display: flex; align-items: center; gap: 10px; padding: 10px 11px; min-height: 48px;
        background: transparent; border: none; border-bottom: 1px solid rgba(255,255,255,0.06);
        color: #f3f4f6; text-align: left; cursor: pointer;
      }
      .artist-opt:last-child { border-bottom: none; }
      .artist-opt:hover { background: rgba(255,255,255,0.05); }
      .selected-card {
        background: #0b0d10; border: 1px solid rgba(229,72,43,0.55); border-radius: 9px; cursor: default;
      }
      .thumb { width: 40px; height: 40px; border-radius: 5px; object-fit: cover; background: #1f242f; flex-shrink: 0; }
      .meta { flex: 1; min-width: 0; }
      .meta-title { font-size: 13.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .meta-sub { font-size: 11.5px; color: #9ca3af; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .controls { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
      .ctrl {
        display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 44px;
        background: #161921; border: 1px solid rgba(255,255,255,0.08);
        border-radius: 8px; padding: 8px 10px; font-size: 12.5px; color: #d1d5db; cursor: pointer;
      }
      select { background: transparent; border: none; color: #f3f4f6; font-weight: 700; cursor: pointer; font-size: 13px; }
      select option { background: #12151b; }
      input[type="checkbox"] { accent-color: #e5482b; width: 16px; height: 16px; }
      .btn-primary {
        width: 100%; margin-top: 12px; background: #e5482b; color: #fff; border: none; min-height: 44px;
        border-radius: 9px; padding: 11px 16px; font-weight: 600; font-size: 13.5px; cursor: pointer;
      }
      .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
      .btn-sec {
        background: #181c24; color: #f3f4f6; border: 1px solid rgba(255,255,255,0.14); min-height: 38px;
        border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
      }
      .progress {
        margin-bottom: 14px; padding: 10px 14px; border-radius: 8px;
        background: rgba(229,72,43,0.12); border: 1px solid rgba(229,72,43,0.35);
        font-size: 12.5px; color: #fca5a5;
      }
      .wb-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,0.08); }
      .wb-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .track-list { list-style: none; margin-top: 10px; }
      .track-row {
        display: flex; align-items: center; gap: 10px; padding: 10px 4px;
        border-bottom: 1px solid rgba(255,255,255,0.06);
      }
      .track-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
      .ch-label { font-size: 11.5px; color: #4ade80; white-space: nowrap; }
      @media (max-width: 600px) {
        .track-row { flex-wrap: wrap; }
        .track-right { width: 100%; justify-content: space-between; padding-left: 36px; }
      }
      .idx { width: 26px; text-align: right; font-family: monospace; font-size: 12px; color: #6b7280; flex-shrink: 0; }
      .hidden { display: none !important; }
    </style>
  </head>
  <body>
    <div class="shell">
      <header>
        <div class="brand">MartTracks Escritorio</div>
        <span style="font-size:12px;color:#9ca3af;">MostazaLabs · Hasta 6 usuarios simultáneos</span>
      </header>

      <div id="tunnelBar" class="tunnel-bar hidden">
        <div style="display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;">
          <div>
            <span id="tunnelLabel" style="color:#9ca3af;">Cloudflare Quick Tunnel: </span>
            <a id="tunnelUrl" class="tunnel-url" href="#" target="_blank" rel="noopener noreferrer"></a>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:11.5px;color:#9ca3af;">
            <span id="visitorCounter">Visitantes conectados: 0 / 6</span>
            <span id="lanFallback" class="hidden"></span>
          </div>
        </div>
        <div class="tunnel-actions">
          <button id="copyTunnelBtn" type="button" class="btn-sec hidden">Copiar URL pública</button>
          <button id="kickUsersBtn" type="button" class="btn-sec">Expulsar visitantes</button>
          <button id="restartTunnelBtn" type="button" class="btn-sec">Nuevo enlace</button>
          <button id="stopTunnelBtn" type="button" class="btn-sec hidden">Desactivar</button>
        </div>
      </div>

      <div class="grid">
        <form id="curateForm" class="card">
          <p class="lead">Haz una playlist con los mejores éxitos de...</p>

          <div id="searchWrap">
            <input id="artistInput" type="search" placeholder="Buscar artista o banda (ej. Queen, Soda Stereo)..." autocomplete="off" />
            <div id="suggestions" class="suggestions hidden"></div>
          </div>

          <div id="selectedCard" class="selected-card hidden">
            <img id="selImg" class="thumb" alt="" />
            <div class="meta">
              <div id="selName" class="meta-title"></div>
              <div id="selGenre" class="meta-sub"></div>
            </div>
            <button id="clearSel" type="button" class="btn-sec" style="padding:4px 10px;">×</button>
          </div>

          <div class="controls">
            <label class="ctrl">
              <span>Pistas</span>
              <select id="trackCount">
                <option value="8">8</option>
                <option value="12" selected>12</option>
                <option value="16">16</option>
                <option value="20">20</option>
                <option value="30">30</option>
                <option value="50">50</option>
                <option value="75">75</option>
                <option value="100">100</option>
              </select>
            </label>
            <label class="ctrl"><span>Solo "- Topic"</span><input id="strictTopic" type="checkbox" checked /></label>
            <label class="ctrl"><span>Sin directos</span><input id="excludeLive" type="checkbox" checked /></label>
            <label class="ctrl"><span>Sin remixes</span><input id="excludeRemixes" type="checkbox" checked /></label>
          </div>

          <button id="submitBtn" type="submit" class="btn-primary">Generar Playlist ArtTrack</button>
        </form>

        <div class="card">
          <div id="progressBox" class="progress hidden"></div>
          <div id="emptyState" style="padding:26px 8px;color:#9ca3af;font-size:13.5px;">
            Busca cualquier grupo o artista y elige una sugerencia. El servidor local verificará hasta 100 pistas exclusivas del canal oficial del artista con portada estática (cero videoclips, cero covers).
          </div>
          <div id="resultsBox" class="hidden">
            <div class="wb-head">
              <div>
                <h2 id="plTitle" style="font-size:18px;"></h2>
                <p id="plMeta" style="font-size:12px;color:#9ca3af;margin-top:2px;"></p>
              </div>
              <div id="wbActions" class="wb-actions"></div>
            </div>
            <ul id="trackList" class="track-list"></ul>
          </div>
        </div>
      </div>
      <footer style="margin-top:32px;padding-top:16px;border-top:1px solid rgba(255,255,255,0.08);display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:12px;color:#6b7280;">
        <span>MartTracks Escritorio · MostazaLabs</span>
        <span>MostazaLabs: División comercial de la Asociación Pirata Ibérica</span>
      </footer>
    </div>

    <script>
      const apiHeaders = { 'Content-Type': 'application/json' };

      const tunnelBar = document.getElementById('tunnelBar');
      const tunnelLabel = document.getElementById('tunnelLabel');
      const tunnelUrlEl = document.getElementById('tunnelUrl');
      const visitorCounterEl = document.getElementById('visitorCounter');
      const lanFallbackEl = document.getElementById('lanFallback');
      const copyTunnelBtn = document.getElementById('copyTunnelBtn');
      const kickUsersBtn = document.getElementById('kickUsersBtn');
      const restartTunnelBtn = document.getElementById('restartTunnelBtn');
      const stopTunnelBtn = document.getElementById('stopTunnelBtn');

      let tunnelPollTimer = null;
      let tunnelPollIntervalMs = 0;

      function scheduleTunnelPoll(ms) {
        if (tunnelPollTimer && tunnelPollIntervalMs === ms) return;
        if (tunnelPollTimer) clearInterval(tunnelPollTimer);
        tunnelPollIntervalMs = ms;
        tunnelPollTimer = setInterval(refreshNetworkInfo, ms);
      }

      function applyNetworkInfo(info) {
        if (!info || !info.isOwner || !info.tunnel) {
          tunnelBar.classList.add('hidden');
          if (tunnelPollTimer) { clearInterval(tunnelPollTimer); tunnelPollTimer = null; }
          return;
        }

        tunnelBar.classList.remove('hidden');
        visitorCounterEl.textContent =
          'Visitantes conectados: ' + (info.activeUsers || 0) + ' / ' + (info.maxActiveUsers || 6);

        const t = info.tunnel;
        const lanUrl = info.lanUrls && info.lanUrls[0];
        if (lanUrl) {
          lanFallbackEl.textContent = '· Wi-Fi local: ' + lanUrl;
          lanFallbackEl.classList.remove('hidden');
        } else {
          lanFallbackEl.classList.add('hidden');
        }

        if (t.status === 'ready' && t.publicUrl) {
          tunnelLabel.textContent = 'Acceso público móvil y PC (listo): ';
          tunnelUrlEl.textContent = t.publicUrl;
          tunnelUrlEl.href = t.publicUrl;
          tunnelUrlEl.style.pointerEvents = 'auto';
          copyTunnelBtn.classList.remove('hidden');
          stopTunnelBtn.classList.remove('hidden');
          restartTunnelBtn.textContent = 'Nuevo enlace';
          copyTunnelBtn.onclick = async () => {
            try {
              await navigator.clipboard.writeText(t.publicUrl);
              copyTunnelBtn.textContent = 'Copiado';
              setTimeout(() => { copyTunnelBtn.textContent = 'Copiar URL pública'; }, 1800);
            } catch {}
          };
          scheduleTunnelPoll(4500);
        } else if (t.status === 'downloading' || t.status === 'starting' || t.status === 'verifying') {
          tunnelLabel.textContent = 'Cloudflare Quick Tunnel: ';
          tunnelUrlEl.textContent = t.status === 'downloading'
            ? 'Descargando cloudflared (solo la primera vez)...'
            : t.status === 'verifying'
            ? 'Comprobando que el nuevo enlace responda en internet...'
            : 'Generando enlace HTTPS público automático...';
          tunnelUrlEl.removeAttribute('href');
          tunnelUrlEl.style.pointerEvents = 'none';
          copyTunnelBtn.classList.add('hidden');
          stopTunnelBtn.classList.remove('hidden');
          restartTunnelBtn.textContent = 'Reiniciar túnel';
          scheduleTunnelPoll(1200);
        } else if (t.status === 'error') {
          tunnelLabel.textContent = 'Cloudflare Quick Tunnel (error): ';
          tunnelUrlEl.textContent = t.error || 'No se pudo conectar el túnel.';
          tunnelUrlEl.removeAttribute('href');
          tunnelUrlEl.style.pointerEvents = 'none';
          copyTunnelBtn.classList.add('hidden');
          stopTunnelBtn.classList.add('hidden');
          restartTunnelBtn.textContent = 'Reintentar túnel';
          scheduleTunnelPoll(5000);
        } else {
          tunnelLabel.textContent = 'Acceso público desactivado: ';
          tunnelUrlEl.textContent = 'Solo modo local en este equipo (visitantes expulsados).';
          tunnelUrlEl.removeAttribute('href');
          tunnelUrlEl.style.pointerEvents = 'none';
          copyTunnelBtn.classList.add('hidden');
          stopTunnelBtn.classList.add('hidden');
          restartTunnelBtn.textContent = 'Activar Quick Tunnel';
          scheduleTunnelPoll(5000);
        }
      }

      async function refreshNetworkInfo() {
        try {
          const r = await fetch('/api/network-info');
          if (r.ok) applyNetworkInfo(await r.json());
        } catch {}
      }

      kickUsersBtn.onclick = async () => {
        kickUsersBtn.disabled = true;
        try {
          const r = await fetch('/api/sessions/kick', { method: 'POST', headers: apiHeaders });
          if (r.ok) {
            kickUsersBtn.textContent = 'Expulsados';
            setTimeout(() => { kickUsersBtn.textContent = 'Expulsar visitantes'; }, 1600);
          }
          await refreshNetworkInfo();
        } finally {
          kickUsersBtn.disabled = false;
        }
      };

      restartTunnelBtn.onclick = async () => {
        restartTunnelBtn.disabled = true;
        try {
          await fetch('/api/tunnel/restart', { method: 'POST', headers: apiHeaders });
          await refreshNetworkInfo();
          scheduleTunnelPoll(1200);
        } finally {
          restartTunnelBtn.disabled = false;
        }
      };

      stopTunnelBtn.onclick = async () => {
        stopTunnelBtn.disabled = true;
        try {
          await fetch('/api/tunnel/stop', { method: 'POST', headers: apiHeaders });
          await refreshNetworkInfo();
        } finally {
          stopTunnelBtn.disabled = false;
        }
      };

      refreshNetworkInfo();

      const artistInput = document.getElementById('artistInput');
      const suggestions = document.getElementById('suggestions');
      const searchWrap = document.getElementById('searchWrap');
      const selectedCard = document.getElementById('selectedCard');
      const selImg = document.getElementById('selImg');
      const selName = document.getElementById('selName');
      const selGenre = document.getElementById('selGenre');
      const clearSel = document.getElementById('clearSel');
      const trackCountEl = document.getElementById('trackCount');
      const strictTopicEl = document.getElementById('strictTopic');
      const excludeLiveEl = document.getElementById('excludeLive');
      const excludeRemixesEl = document.getElementById('excludeRemixes');
      const submitBtn = document.getElementById('submitBtn');
      const progressBox = document.getElementById('progressBox');
      const emptyState = document.getElementById('emptyState');
      const resultsBox = document.getElementById('resultsBox');
      const plTitle = document.getElementById('plTitle');
      const plMeta = document.getElementById('plMeta');
      const wbActions = document.getElementById('wbActions');
      const trackList = document.getElementById('trackList');

      let selectedArtist = null;
      let searchTimer = null;
      let currentTracks = [];
      let currentTitle = '';
      let activeAudio = null;

      function normKey(s) {
        return String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()
          .replace(/\\([^)]*(remaster|version|edit|mono|stereo|deluxe)[^)]*\\)/gi, '')
          .replace(/[^a-z0-9\\s]/g, ' ').replace(/\\s+/g, ' ').trim();
      }

      artistInput.addEventListener('input', () => {
        const q = artistInput.value.trim();
        clearTimeout(searchTimer);
        if (q.length < 2) { suggestions.classList.add('hidden'); return; }
        suggestions.classList.remove('hidden');
        suggestions.innerHTML = '<div style="padding:10px;font-size:12px;color:#9ca3af;">Buscando artistas...</div>';
        searchTimer = setTimeout(async () => {
          try {
            const res = await fetch('/api/artists?q=' + encodeURIComponent(q));
            const data = await res.json();
            suggestions.innerHTML = '';
            if (!res.ok) {
              suggestions.innerHTML = '<div style="padding:10px;font-size:12px;color:#fca5a5;">' + (data.error || 'Error al buscar.') + '</div>';
              return;
            }
          if (!data.artists || data.artists.length === 0) {
            suggestions.innerHTML = '<div style="padding:10px;font-size:12px;color:#9ca3af;">Sin sugerencias exactas; pulsa Generar igualmente.</div>';
            return;
          }
          data.artists.forEach((a) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'artist-opt';
            btn.innerHTML =
              (a.artworkUrl ? '<img class="thumb" src="' + a.artworkUrl + '" alt="" />' : '<div class="thumb"></div>') +
              '<div class="meta"><div class="meta-title"></div><div class="meta-sub"></div></div>';
            btn.querySelector('.meta-title').textContent = a.name;
            btn.querySelector('.meta-sub').textContent = a.genre + (a.sampleAlbum ? ' · ' + a.sampleAlbum : '');
            btn.onclick = () => {
              selectedArtist = a;
              searchWrap.classList.add('hidden');
              selectedCard.classList.remove('hidden');
              selName.textContent = a.name;
              selGenre.textContent = a.genre + (a.sampleAlbum ? ' · ' + a.sampleAlbum : '');
              selImg.src = a.artworkUrl || '';
              selImg.style.display = a.artworkUrl ? 'block' : 'none';
              submitBtn.textContent = 'Generar éxitos de ' + a.name;
              runCuration(a.name);
            };
              suggestions.appendChild(btn);
            });
          } catch {
            suggestions.innerHTML = '<div style="padding:10px;font-size:12px;color:#fca5a5;">No se pudo conectar con el servidor local.</div>';
          }
        }, 220);
      });

      clearSel.onclick = () => {
        selectedArtist = null;
        artistInput.value = '';
        selectedCard.classList.add('hidden');
        searchWrap.classList.remove('hidden');
        suggestions.classList.add('hidden');
        submitBtn.textContent = 'Generar Playlist ArtTrack';
        artistInput.focus();
      };

      function renderTracks(artistName, ytmUrls) {
        emptyState.classList.add('hidden');
        resultsBox.classList.remove('hidden');
        plTitle.textContent = currentTitle;
        plMeta.textContent = artistName + ' · ' + currentTracks.length + ' ArtTracks oficiales verificados';

        wbActions.innerHTML = '';
        const m3uBtn = document.createElement('button');
        m3uBtn.className = 'btn-sec';
        m3uBtn.textContent = 'Exportar .M3U';
        m3uBtn.onclick = () => {
          const lines = ['#EXTM3U', '#PLAYLIST:' + currentTitle];
          currentTracks.forEach((t) => { lines.push('#EXTINF:-1,' + t.artist + ' - ' + t.title); lines.push(t.watchUrl); });
          const blob = new Blob([lines.join('\\n')], { type: 'audio/x-mpegurl' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'arttrack-playlist.m3u';
          a.click();
        };
        wbActions.appendChild(m3uBtn);

        const ids = currentTracks.map((t) => t.videoId).filter(Boolean);
        const chunks = [];
        for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
        chunks.forEach((chunk, idx) => {
          const ytBtn = document.createElement('a');
          ytBtn.href = (ytmUrls && ytmUrls[idx]) ? ytmUrls[idx] : ('https://www.youtube.com/watch_videos?video_ids=' + chunk.join(','));
          ytBtn.target = '_blank';
          ytBtn.rel = 'noopener noreferrer';
          ytBtn.className = 'btn-primary';
          ytBtn.style.cssText = 'width:auto;margin-top:0;padding:8px 14px;font-size:12px;text-decoration:none;min-height:38px;display:inline-flex;align-items:center;';
          ytBtn.textContent = chunks.length > 1
            ? 'YouTube Music (' + (idx * 50 + 1) + '–' + (idx * 50 + chunk.length) + ')'
            : 'Abrir en YouTube Music';
          wbActions.appendChild(ytBtn);
        });

        trackList.innerHTML = '';
        currentTracks.forEach((t, idx) => {
          const li = document.createElement('li');
          li.className = 'track-row';
          li.innerHTML =
            '<span class="idx">' + String(idx + 1).padStart(2, '0') + '</span>' +
            (t.artworkUrl ? '<img class="thumb" loading="lazy" decoding="async" src="' + t.artworkUrl + '" alt="" />' : '<div class="thumb"></div>') +
            '<div class="meta"><div class="meta-title"></div><div class="meta-sub"></div></div>' +
            '<div class="track-right"><span class="ch-label"></span></div>';
          li.querySelector('.meta-title').textContent = t.title + ' · ' + (t.durationText || '');
          li.querySelector('.meta-sub').textContent = t.artist + ' · ' + (t.album || '') + ' · ' + (t.year || '');
          li.querySelector('.ch-label').textContent = t.channelName || 'ArtTrack';

          const rightBox = li.querySelector('.track-right');
          if (t.previewUrl) {
            const pBtn = document.createElement('button');
            pBtn.type = 'button';
            pBtn.className = 'btn-sec';
            pBtn.textContent = '▶ 30s';
            pBtn.onclick = () => {
              if (activeAudio) { activeAudio.pause(); activeAudio = null; }
              activeAudio = new Audio(t.previewUrl);
              activeAudio.play().catch(() => {});
            };
            rightBox.appendChild(pBtn);
          }
          trackList.appendChild(li);
        });
      }

      async function runCuration(artistName) {
        const clean = (artistName || '').trim();
        if (!clean) return;
        const targetCount = Number(trackCountEl.value);
        const maxRounds = targetCount <= 30 ? 4 : 10;
        const excludeTitles = [];
        const seenKeys = new Set();
        const seenIds = new Set();
        currentTracks = [];
        currentTitle = 'Mejores éxitos de ' + clean + ' · Solo ArtTracks';
        submitBtn.disabled = true;

        try {
          let emptyRounds = 0;
          for (let round = 1; round <= maxRounds && currentTracks.length < targetCount; round++) {
            const needed = targetCount - currentTracks.length;
            progressBox.classList.remove('hidden');
            progressBox.textContent = 'Guardarraíl ronda ' + round + '/' + maxRounds + ': ' + currentTracks.length + '/' + targetCount + ' ArtTracks oficiales verificados...';

            const res = await fetch('/api/curate', {
              method: 'POST',
              headers: apiHeaders,
              body: JSON.stringify({
                prompt: 'Haz una playlist con los mejores éxitos de ' + clean,
                artist: clean,
                trackCount: Math.min(needed + 4, 16),
                strictTopicOnly: strictTopicEl.checked,
                excludeLive: excludeLiveEl.checked,
                excludeRemixes: excludeRemixesEl.checked,
                excludeTitles,
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error del servidor local');
            if (data.playlistTitle) currentTitle = data.playlistTitle;

            for (const a of data.attemptedTitles || []) {
              const k = normKey(a);
              if (k && !seenKeys.has(k)) { seenKeys.add(k); excludeTitles.push(a); }
            }

            let added = 0;
            for (const t of data.tracks || []) {
              if (currentTracks.length >= targetCount) break;
              if (!t.videoId || seenIds.has(t.videoId)) continue;
              seenIds.add(t.videoId);
              currentTracks.push(t);
              added++;
            }

            renderTracks(clean, null);
            if (added === 0) { emptyRounds++; if (emptyRounds >= 2) break; } else { emptyRounds = 0; }
          }

          const finalIds = currentTracks.map((t) => t.videoId).filter(Boolean);
          if (finalIds.length > 0) {
            const ytmRes = await fetch('/api/ytm-queue', {
              method: 'POST',
              headers: apiHeaders,
              body: JSON.stringify({ videoIds: finalIds }),
            });
            if (ytmRes.ok) {
              const ytmData = await ytmRes.json();
              renderTracks(clean, ytmData.urls || null);
            }
          }
        } catch (err) {
          progressBox.classList.remove('hidden');
          progressBox.textContent = err.message || 'Error inesperado';
        } finally {
          if (currentTracks.length > 0) progressBox.classList.add('hidden');
          submitBtn.disabled = false;
        }
      }

      document.getElementById('curateForm').addEventListener('submit', (e) => {
        e.preventDefault();
        runCuration(selectedArtist ? selectedArtist.name : artistInput.value);
      });
    </script>
  </body>
</html>
`;
}

function buildLocalPackageJson(): string {
  return JSON.stringify(
    {
      name: 'marttracks-escritorio',
      version: '1.0.0',
      private: true,
      description: 'MartTracks Escritorio — Ventana propia con navegador interno y Cloudflare Quick Tunnel',
      main: 'desktop/main.cjs',
      scripts: {
        start: 'electron desktop/main.cjs',
        tray: 'electron desktop/main.cjs --tray',
        server: 'node server.mjs',
      },
      dependencies: {
        electron: '^35.0.0',
      },
    },
    null,
    2
  ) + '\n';
}

function buildDesktopPreloadCjs(): string {
  return `const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mostazaDesktop', {
  getState: () => ipcRenderer.invoke('tabs:get-state'),
  createTab: (url) => ipcRenderer.invoke('tabs:create', url),
  switchTab: (id) => ipcRenderer.invoke('tabs:switch', id),
  closeTab: (id) => ipcRenderer.invoke('tabs:close', id),
  goBack: () => ipcRenderer.invoke('nav:back'),
  goForward: () => ipcRenderer.invoke('nav:forward'),
  reload: () => ipcRenderer.invoke('nav:reload'),
  goHome: () => ipcRenderer.invoke('nav:home'),
  navigate: (input) => ipcRenderer.invoke('nav:go', input),
  openExternal: () => ipcRenderer.invoke('nav:open-external'),
  hideToTray: () => ipcRenderer.invoke('app:hide-to-tray'),
  quitApp: () => ipcRenderer.invoke('app:quit'),
  onStateUpdated: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('tabs:state', handler);
    return () => ipcRenderer.removeListener('tabs:state', handler);
  },
});
`;
}

function buildDesktopMainCjs(): string {
  return `const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const {
  app,
  BrowserWindow,
  WebContentsView,
  Tray,
  Menu,
  ipcMain,
  clipboard,
  shell,
  session,
} = require('electron');

const APP_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 3000;
const HOME_URL = 'http://127.0.0.1:' + PORT + '/';
const TOP_BAR_HEIGHT = 86;
const START_IN_TRAY = process.argv.includes('--tray') || process.argv.includes('--headless');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let tray = null;
let serverChild = null;
let serverOwnedByUs = false;
let isQuitting = false;
let shutdownDone = false;
let latestPublicUrl = null;
let networkPollTimer = null;

const tabs = [];
let nextTabId = 1;
let activeTabId = null;

function isAllowedWebUrl(rawUrl) {
  return /^https?:\\/\\//i.test(String(rawUrl || '').trim());
}

function normalizeOmniboxInput(rawInput) {
  const value = String(rawInput || '').trim();
  if (!value) return null;
  if (/^https?:\\/\\//i.test(value)) return value;
  if (/^localhost(:\\d+)?(\\/.*)?$/i.test(value) || /^127\\.0\\.0\\.1(:\\d+)?(\\/.*)?$/i.test(value)) {
    return 'http://' + value;
  }
  if (!/\\s/.test(value) && /^[a-z0-9-]+(\\.[a-z0-9-]+)+([/:?#].*)?$/i.test(value)) {
    return 'https://' + value;
  }
  return 'https://www.google.com/search?q=' + encodeURIComponent(value);
}

async function isServerHealthy() {
  try {
    const res = await fetch('http://127.0.0.1:' + PORT + '/api/health', {
      signal: AbortSignal.timeout(800),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureLocalServer() {
  if (await isServerHealthy()) return;

  const logFd = fs.openSync(path.join(APP_ROOT, 'arttrack.log'), 'a');
  const child = spawn(process.execPath, [path.join(APP_ROOT, 'server.mjs'), '--headless'], {
    cwd: APP_ROOT,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    windowsHide: true,
    stdio: ['ignore', logFd, logFd],
  });
  serverChild = child;
  serverOwnedByUs = true;

  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 200));
    if (await isServerHealthy()) return;
  }
}

async function shutdownOwnedServer() {
  if (shutdownDone) return;
  shutdownDone = true;
  serverOwnedByUs = false;
  try {
    await fetch('http://127.0.0.1:' + PORT + '/api/shutdown', {
      method: 'POST',
      signal: AbortSignal.timeout(1500),
    });
  } catch {}
  if (serverChild) {
    try { serverChild.kill(); } catch {}
    serverChild = null;
  }
}

function getActiveTab() {
  return tabs.find((t) => t.id === activeTabId) || null;
}

function serializeState() {
  const active = getActiveTab();
  const navHist = active?.view?.webContents?.navigationHistory;
  return {
    activeTabId,
    activeUrl: active?.isHome ? 'MartTracks Escritorio (Local)' : (active?.url || ''),
    canGoBack: Boolean(navHist ? navHist.canGoBack() : active?.view?.webContents?.canGoBack()),
    canGoForward: Boolean(navHist ? navHist.canGoForward() : active?.view?.webContents?.canGoForward()),
    isLoading: Boolean(active?.isLoading),
    isHomeActive: Boolean(active?.isHome),
    tabs: tabs.map((t) => ({
      id: t.id,
      title: t.title || 'Nueva pestaña',
      url: t.url,
      isHome: t.isHome,
      isLoading: t.isLoading,
    })),
  };
}

function broadcastState() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('tabs:state', serializeState());
  }
}

function layoutActiveView() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const active = getActiveTab();
  if (!active) return;
  const [w, h] = mainWindow.getContentSize();
  active.view.setBounds({
    x: 0,
    y: TOP_BAR_HEIGHT,
    width: Math.max(0, w),
    height: Math.max(0, h - TOP_BAR_HEIGHT),
  });
}

function switchTab(id) {
  const next = tabs.find((t) => t.id === id);
  if (!next || !mainWindow || mainWindow.isDestroyed()) return;

  const prev = getActiveTab();
  if (prev && prev.id !== next.id) {
    try { mainWindow.contentView.removeChildView(prev.view); } catch {}
  }

  activeTabId = next.id;
  try { mainWindow.contentView.addChildView(next.view); } catch {}
  layoutActiveView();
  broadcastState();
}

function createTab(initialUrl, isHome = false) {
  const view = new WebContentsView({
    webPreferences: {
      partition: 'persist:mostaza',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const tab = {
    id: nextTabId++,
    title: isHome ? 'MartTracks Escritorio' : 'Cargando...',
    url: initialUrl,
    isHome,
    isLoading: true,
    view,
  };

  view.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedWebUrl(url)) {
      createTab(url, false);
    }
    return { action: 'deny' };
  });

  view.webContents.on('did-start-loading', () => {
    tab.isLoading = true;
    broadcastState();
  });

  view.webContents.on('did-stop-loading', () => {
    tab.isLoading = false;
    broadcastState();
  });

  view.webContents.on('did-navigate', (_e, url) => {
    tab.url = url;
    broadcastState();
  });

  view.webContents.on('did-navigate-in-page', (_e, url) => {
    tab.url = url;
    broadcastState();
  });

  view.webContents.on('page-title-updated', (_e, title) => {
    if (tab.isHome) {
      tab.title = 'MartTracks Escritorio';
    } else if (title && title.trim()) {
      tab.title = title.trim();
    }
    broadcastState();
  });

  tabs.push(tab);
  switchTab(tab.id);
  view.webContents.loadURL(initialUrl).catch(() => {});
  return tab;
}

function closeTab(id) {
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx === -1) return;
  const tab = tabs[idx];
  if (tab.isHome) return;

  if (mainWindow && !mainWindow.isDestroyed()) {
    try { mainWindow.contentView.removeChildView(tab.view); } catch {}
  }
  try { tab.view.webContents.close(); } catch {}
  tabs.splice(idx, 1);

  if (activeTabId === id) {
    const fallback = tabs[Math.max(0, idx - 1)] || tabs[0];
    if (fallback) switchTab(fallback.id);
  } else {
    broadcastState();
  }
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  layoutActiveView();
}

function buildTrayMenu() {
  const items = [
    { label: 'MartTracks Escritorio · Activo (:' + PORT + ')', enabled: false },
    { type: 'separator' },
    { label: 'Abrir MartTracks Escritorio', click: () => showMainWindow() },
    {
      label: 'Nueva búsqueda en navegador interno',
      click: () => {
        showMainWindow();
        createTab('https://www.google.com', false);
      },
    },
  ];

  if (latestPublicUrl) {
    items.push({
      label: 'Copiar enlace público (Cloudflare)',
      click: () => clipboard.writeText(latestPublicUrl),
    });
  } else {
    items.push({ label: 'Túnel público: preparando...', enabled: false });
  }

  items.push(
    { type: 'separator' },
    {
      label: 'Cerrar MartTracks Escritorio por completo',
      click: async () => {
        isQuitting = true;
        await shutdownOwnedServer();
        app.quit();
      },
    }
  );

  return Menu.buildFromTemplate(items);
}

async function refreshTunnelForTray() {
  try {
    const res = await fetch('http://127.0.0.1:' + PORT + '/api/network-info', {
      signal: AbortSignal.timeout(1000),
    });
    if (!res.ok) return;
    const info = await res.json();
    const nextUrl = info?.tunnel?.status === 'ready' ? info.tunnel.publicUrl : null;
    if (nextUrl !== latestPublicUrl) {
      latestPublicUrl = nextUrl;
      if (tray) {
        tray.setContextMenu(buildTrayMenu());
        tray.setToolTip(
          latestPublicUrl
            ? 'MartTracks Escritorio · Activo (' + latestPublicUrl + ')'
            : 'MartTracks Escritorio · Activo (puerto ' + PORT + ')'
        );
      }
    }
  } catch {}
}

function setupTray() {
  const iconFile = process.platform === 'win32' ? 'arttrack.ico' : 'arttrack.png';
  const iconPath = path.join(APP_ROOT, iconFile);
  tray = new Tray(iconPath);
  tray.setToolTip('MartTracks Escritorio · Activo (puerto ' + PORT + ')');
  tray.setContextMenu(buildTrayMenu());
  tray.on('click', () => showMainWindow());
  tray.on('double-click', () => showMainWindow());

  refreshTunnelForTray();
  networkPollTimer = setInterval(refreshTunnelForTray, 4000);
}

function registerIpc() {
  ipcMain.handle('tabs:get-state', () => serializeState());
  ipcMain.handle('tabs:create', (_e, url) => {
    const target = normalizeOmniboxInput(url) || 'https://www.google.com';
    createTab(target, false);
    return serializeState();
  });
  ipcMain.handle('tabs:switch', (_e, id) => {
    switchTab(Number(id));
    return serializeState();
  });
  ipcMain.handle('tabs:close', (_e, id) => {
    closeTab(Number(id));
    return serializeState();
  });
  ipcMain.handle('nav:back', () => {
    const active = getActiveTab();
    if (active?.view?.webContents?.navigationHistory?.canGoBack()) {
      active.view.webContents.navigationHistory.goBack();
    } else if (active?.view?.webContents?.canGoBack()) {
      active.view.webContents.goBack();
    }
  });
  ipcMain.handle('nav:forward', () => {
    const active = getActiveTab();
    if (active?.view?.webContents?.navigationHistory?.canGoForward()) {
      active.view.webContents.navigationHistory.goForward();
    } else if (active?.view?.webContents?.canGoForward()) {
      active.view.webContents.goForward();
    }
  });
  ipcMain.handle('nav:reload', () => {
    const active = getActiveTab();
    if (active) active.view.webContents.reload();
  });
  ipcMain.handle('nav:home', () => {
    const home = tabs.find((t) => t.isHome);
    if (home) {
      switchTab(home.id);
      if (home.url !== HOME_URL) home.view.webContents.loadURL(HOME_URL).catch(() => {});
    }
  });
  ipcMain.handle('nav:go', (_e, input) => {
    const target = normalizeOmniboxInput(input);
    if (!target) return serializeState();
    const active = getActiveTab();
    if (!active || active.isHome) {
      createTab(target, false);
    } else {
      active.view.webContents.loadURL(target).catch(() => {});
    }
    return serializeState();
  });
  ipcMain.handle('nav:open-external', () => {
    const active = getActiveTab();
    if (active && isAllowedWebUrl(active.url)) {
      shell.openExternal(active.url).catch(() => {});
    }
  });
  ipcMain.handle('app:hide-to-tray', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
  });
  ipcMain.handle('app:quit', async () => {
    isQuitting = true;
    await shutdownOwnedServer();
    app.quit();
  });
}

app.on('second-instance', () => {
  showMainWindow();
});

app.on('before-quit', (e) => {
  isQuitting = true;
  if (networkPollTimer) clearInterval(networkPollTimer);
  if (!shutdownDone) {
    e.preventDefault();
    shutdownOwnedServer().finally(() => app.quit());
  }
});

app.on('window-all-closed', (e) => {
  if (!isQuitting) e.preventDefault();
});

app.whenReady().then(async () => {
  // Strip Electron token from UA so Google/YouTube Music treats the internal browser cleanly
  const ses = session.fromPartition('persist:mostaza');
  const cleanUa = ses.getUserAgent().replace(/\\sElectron\\/[^\\s]+/gi, '');
  ses.setUserAgent(cleanUa);

  await ensureLocalServer();

  const iconFile = process.platform === 'win32' ? 'arttrack.ico' : 'arttrack.png';
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 780,
    minHeight: 540,
    title: 'MartTracks Escritorio',
    icon: path.join(APP_ROOT, iconFile),
    backgroundColor: '#0B0D10',
    autoHideMenuBar: true,
    show: !START_IN_TRAY,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('resize', layoutActiveView);
  mainWindow.on('maximize', layoutActiveView);
  mainWindow.on('unmaximize', layoutActiveView);

  registerIpc();
  await mainWindow.loadFile(path.join(__dirname, 'shell.html'));
  createTab(HOME_URL, true);
  setupTray();
});
`;
}

function buildDesktopShellHtml(): string {
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MartTracks Escritorio</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        height: 86px;
        overflow: hidden;
        background: #0b0d10;
        color: #f3f4f6;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        user-select: none;
      }
      .tab-bar {
        height: 38px;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        background: #090b0e;
        border-bottom: 1px solid rgba(255,255,255,0.08);
      }
      .tabs-scroll {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 1;
        min-width: 0;
        overflow-x: auto;
      }
      .tabs-scroll::-webkit-scrollbar { height: 0; }
      .tab {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 28px;
        max-width: 210px;
        padding: 0 10px;
        border-radius: 7px;
        background: #141820;
        border: 1px solid rgba(255,255,255,0.07);
        color: #9ca3af;
        font-size: 12px;
        cursor: pointer;
        flex-shrink: 0;
      }
      .tab.active {
        background: #1c222d;
        border-color: rgba(229,72,43,0.55);
        color: #f3f4f6;
        font-weight: 600;
      }
      .tab-title {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 150px;
      }
      .tab-close {
        background: transparent;
        border: none;
        color: #9ca3af;
        font-size: 14px;
        line-height: 1;
        cursor: pointer;
        padding: 0 2px;
      }
      .tab-close:hover { color: #ffffff; }
      .btn-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 30px;
        min-width: 30px;
        padding: 0 8px;
        border-radius: 7px;
        background: #141820;
        border: 1px solid rgba(255,255,255,0.1);
        color: #d1d5db;
        font-size: 13px;
        cursor: pointer;
      }
      .btn-icon:hover:not(:disabled) { background: #1e2430; color: #fff; }
      .btn-icon:disabled { opacity: 0.38; cursor: default; }
      .btn-home {
        background: rgba(229,72,43,0.16);
        border-color: rgba(229,72,43,0.45);
        color: #fca5a5;
        font-weight: 600;
        font-size: 12px;
      }
      .nav-bar {
        height: 48px;
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 10px;
        background: #12151b;
        border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      .omnibox {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .omnibox input {
        flex: 1;
        height: 32px;
        border-radius: 8px;
        border: 1px solid rgba(255,255,255,0.12);
        background: #0b0d10;
        color: #f3f4f6;
        padding: 0 12px;
        font-size: 13px;
        outline: none;
      }
      .omnibox input:focus { border-color: #e5482b; }
      .btn-go {
        height: 32px;
        padding: 0 12px;
        border-radius: 8px;
        border: none;
        background: #e5482b;
        color: #fff;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .btn-danger {
        color: #fca5a5;
        border-color: rgba(239,68,68,0.35);
      }
    </style>
  </head>
  <body>
    <div class="tab-bar">
      <div id="tabsScroll" class="tabs-scroll"></div>
      <button id="newTabBtn" class="btn-icon" title="Nueva búsqueda o pestaña interna">+</button>
      <button id="trayBtn" class="btn-icon" title="Ocultar en la barra inferior (bandeja)">Ocultar</button>
      <button id="quitBtn" class="btn-icon btn-danger" title="Cerrar MartTracks Escritorio por completo">Salir</button>
    </div>
    <form id="navForm" class="nav-bar">
      <button id="backBtn" type="button" class="btn-icon" title="Atrás">←</button>
      <button id="fwdBtn" type="button" class="btn-icon" title="Adelante">→</button>
      <button id="reloadBtn" type="button" class="btn-icon" title="Recargar">↻</button>
      <button id="homeBtn" type="button" class="btn-icon btn-home" title="Volver a MartTracks Escritorio">App</button>
      <div class="omnibox">
        <input id="urlInput" type="text" placeholder="Buscar en navegador interno o escribir una URL (ej. music.youtube.com)..." autocomplete="off" />
        <button type="submit" class="btn-go">Buscar / Ir</button>
      </div>
      <button id="extBtn" type="button" class="btn-icon" title="Abrir esta pestaña en navegador externo (opcional)">↗</button>
    </form>

    <script>
      const api = window.mostazaDesktop;
      const tabsScroll = document.getElementById('tabsScroll');
      const urlInput = document.getElementById('urlInput');
      const backBtn = document.getElementById('backBtn');
      const fwdBtn = document.getElementById('fwdBtn');
      const reloadBtn = document.getElementById('reloadBtn');
      const homeBtn = document.getElementById('homeBtn');
      const newTabBtn = document.getElementById('newTabBtn');
      const trayBtn = document.getElementById('trayBtn');
      const quitBtn = document.getElementById('quitBtn');
      const extBtn = document.getElementById('extBtn');

      let inputFocused = false;
      urlInput.addEventListener('focus', () => { inputFocused = true; urlInput.select(); });
      urlInput.addEventListener('blur', () => { inputFocused = false; });

      function renderState(state) {
        if (!state) return;
        backBtn.disabled = !state.canGoBack;
        fwdBtn.disabled = !state.canGoForward;
        reloadBtn.textContent = state.isLoading ? '×' : '↻';
        extBtn.disabled = Boolean(state.isHomeActive);

        if (!inputFocused) {
          urlInput.value = state.isHomeActive ? '' : (state.activeUrl || '');
        }

        tabsScroll.innerHTML = '';
        (state.tabs || []).forEach((t) => {
          const el = document.createElement('div');
          el.className = 'tab' + (t.id === state.activeTabId ? ' active' : '');
          el.onclick = () => api.switchTab(t.id);

          const span = document.createElement('span');
          span.className = 'tab-title';
          span.textContent = t.isHome ? '● MartTracks Escritorio' : (t.title || 'Pestaña');
          el.appendChild(span);

          if (!t.isHome) {
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'tab-close';
            closeBtn.textContent = '×';
            closeBtn.onclick = (e) => {
              e.stopPropagation();
              api.closeTab(t.id);
            };
            el.appendChild(closeBtn);
          }

          tabsScroll.appendChild(el);
        });
      }

      document.getElementById('navForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const q = urlInput.value.trim();
        if (!q) return;
        urlInput.blur();
        api.navigate(q);
      });

      backBtn.onclick = () => api.goBack();
      fwdBtn.onclick = () => api.goForward();
      reloadBtn.onclick = () => api.reload();
      homeBtn.onclick = () => api.goHome();
      newTabBtn.onclick = () => api.createTab('https://www.google.com');
      trayBtn.onclick = () => api.hideToTray();
      quitBtn.onclick = () => api.quitApp();
      extBtn.onclick = () => api.openExternal();

      api.onStateUpdated(renderState);
      api.getState().then(renderState);
    </script>
  </body>
</html>
`;
}

export interface LocalPackageFile {
  name: string;
  content: string | Uint8Array;
  executable?: boolean;
}

export function buildLocalWebAppFiles(): LocalPackageFile[] {
  return [
    { name: 'package.json', content: buildLocalPackageJson() },
    { name: 'server.mjs', content: buildLocalServerMjs() },
    { name: 'launcher.mjs', content: buildLocalLauncherMjs() },
    { name: 'index.html', content: buildLocalIndexHtml() },
    { name: 'arttrack.ico', content: buildArtTrackIco() },
    { name: 'arttrack.png', content: buildArtTrackPng() },
    { name: 'desktop/main.cjs', content: buildDesktopMainCjs() },
    { name: 'desktop/preload.cjs', content: buildDesktopPreloadCjs() },
    { name: 'desktop/shell.html', content: buildDesktopShellHtml() },
    {
      name: 'MartTracks Escritorio.vbs',
      content:
        'Set fso = CreateObject("Scripting.FileSystemObject")\r\n' +
        'dir = fso.GetParentFolderName(WScript.ScriptFullName)\r\n' +
        'Set shell = CreateObject("WScript.Shell")\r\n' +
        'shell.CurrentDirectory = dir\r\n' +
        'electronExe = dir & "\\node_modules\\electron\\dist\\electron.exe"\r\n' +
        'isTray = False\r\n' +
        'If WScript.Arguments.Count > 0 Then\r\n' +
        '  arg0 = WScript.Arguments(0)\r\n' +
        '  If arg0 = "--tray" Or arg0 = "--headless" Then isTray = True\r\n' +
        'End If\r\n' +
        'If fso.FileExists(electronExe) Then\r\n' +
        '  If isTray Then\r\n' +
        '    shell.Run """" & electronExe & """ """ & dir & "\\desktop\\main.cjs"" --tray", 0, False\r\n' +
        '  Else\r\n' +
        '    shell.Run """" & electronExe & """ """ & dir & "\\desktop\\main.cjs""", 0, False\r\n' +
        '  End If\r\n' +
        'ElseIf isTray Then\r\n' +
        '  shell.Run "node """ & dir & "\\server.mjs"" --headless", 0, False\r\n' +
        'Else\r\n' +
        '  shell.Run "node """ & dir & "\\launcher.mjs""", 0, False\r\n' +
        'End If\r\n',
    },
    {
      name: 'Instalar-Windows.bat',
      content:
        '@echo off\r\n' +
        'setlocal\r\n' +
        'title Instalador de MartTracks Escritorio\r\n' +
        'where node >nul 2>nul\r\n' +
        'if errorlevel 1 (\r\n' +
        '  echo Necesitas Node.js 18 o superior para instalar MartTracks Escritorio: https://nodejs.org\r\n' +
        '  pause\r\n' +
        '  exit /b 1\r\n' +
        ')\r\n' +
        'where npm >nul 2>nul\r\n' +
        'if errorlevel 1 (\r\n' +
        '  echo No se encontro npm en el sistema. Reinstala Node.js desde https://nodejs.org\r\n' +
        '  pause\r\n' +
        '  exit /b 1\r\n' +
        ')\r\n' +
        'set "SRC_DIR=%~dp0"\r\n' +
        'if "%SRC_DIR:~-1%"=="\\" set "SRC_DIR=%SRC_DIR:~0,-1%"\r\n' +
        'set "INSTALL_DIR=%LOCALAPPDATA%\\Programs\\MartTracksEscritorio"\r\n' +
        'echo.\r\n' +
        'echo Instalando MartTracks Escritorio en "%INSTALL_DIR%"...\r\n' +
        'powershell -NoProfile -Command "try { Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/shutdown | Out-Null } catch {}"\r\n' +
        'taskkill /f /im electron.exe /fi "WINDOWTITLE eq Mostaza ArtTracks*" >nul 2>nul\r\n' +
        'taskkill /f /im electron.exe /fi "WINDOWTITLE eq MartTracks Escritorio*" >nul 2>nul\r\n' +
        'if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"\r\n' +
        'if not exist "%INSTALL_DIR%\\desktop" mkdir "%INSTALL_DIR%\\desktop"\r\n' +
        'if exist "%LOCALAPPDATA%\\Programs\\MostazaArtTracks\\bin" if not exist "%INSTALL_DIR%\\bin" (\r\n' +
        '  robocopy "%LOCALAPPDATA%\\Programs\\MostazaArtTracks\\bin" "%INSTALL_DIR%\\bin" /E >nul\r\n' +
        ')\r\n' +
        'robocopy "%SRC_DIR%" "%INSTALL_DIR%" /E /XD node_modules bin /XF .env arttrack.log >nul\r\n' +
        'cd /d "%INSTALL_DIR%"\r\n' +
        'echo.\r\n' +
        'echo Descargando motor independiente (Electron con navegador interno, solo primera vez)...\r\n' +
        'call npm install --no-audit --no-fund --omit=dev\r\n' +
        'if errorlevel 1 (\r\n' +
        '  echo Error instalando el entorno independiente. Revisa tu conexion e intentalo de nuevo.\r\n' +
        '  pause\r\n' +
        '  exit /b 1\r\n' +
        ')\r\n' +
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "' +
        '$legacy = @(' +
        '(Join-Path ([Environment]::GetFolderPath(\'Programs\')) \'Mostaza ArtTracks.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Desktop\')) \'Mostaza ArtTracks.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Startup\')) \'Mostaza ArtTracks.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Startup\')) \'Mostaza ArtTracks Servidor.lnk\')' +
        '); foreach ($p in $legacy) { if (Test-Path $p) { Remove-Item $p -Force } }; ' +
        'Remove-Item -Path \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\MostazaArtTracks\' -Recurse -Force -ErrorAction SilentlyContinue; ' +
        '$startMenu = [Environment]::GetFolderPath(\'Programs\'); ' +
        '$ws = New-Object -ComObject WScript.Shell; ' +
        '$sc = $ws.CreateShortcut((Join-Path $startMenu \'MartTracks Escritorio.lnk\')); ' +
        '$sc.TargetPath = \'wscript.exe\'; ' +
        '$sc.Arguments = [char]34 + $env:INSTALL_DIR + \'\\MartTracks Escritorio.vbs\' + [char]34; ' +
        '$sc.WorkingDirectory = $env:INSTALL_DIR; ' +
        '$sc.IconLocation = $env:INSTALL_DIR + \'\\arttrack.ico,0\'; ' +
        '$sc.Description = \'MartTracks Escritorio\'; ' +
        '$sc.Save(); ' +
        '$reg = \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\MartTracksEscritorio\'; ' +
        'New-Item -Path $reg -Force | Out-Null; ' +
        'Set-ItemProperty -Path $reg -Name DisplayName -Value \'MartTracks Escritorio\'; ' +
        'Set-ItemProperty -Path $reg -Name Publisher -Value \'MostazaLabs\'; ' +
        'Set-ItemProperty -Path $reg -Name DisplayVersion -Value \'1.0.0\'; ' +
        'Set-ItemProperty -Path $reg -Name DisplayIcon -Value ($env:INSTALL_DIR + \'\\arttrack.ico\'); ' +
        'Set-ItemProperty -Path $reg -Name InstallLocation -Value $env:INSTALL_DIR; ' +
        'Set-ItemProperty -Path $reg -Name UninstallString -Value (\'cmd /c ""\' + $env:INSTALL_DIR + \'\\Desinstalar-Windows.bat""\'); ' +
        'Set-ItemProperty -Path $reg -Name NoModify -Type DWord -Value 1; ' +
        'Set-ItemProperty -Path $reg -Name NoRepair -Type DWord -Value 1"\r\n' +
        'echo.\r\n' +
        'echo MartTracks Escritorio instalado en el Menu de Inicio de Windows.\r\n' +
        'set "ADD_DESKTOP=N"\r\n' +
        'set /p "ADD_DESKTOP=Quieres crear tambien un acceso directo opcional en el Escritorio? [S/N] (Enter=No): "\r\n' +
        'if /i "%ADD_DESKTOP%"=="S" (\r\n' +
        '  powershell -NoProfile -ExecutionPolicy Bypass -Command "' +
        '$desktop = [Environment]::GetFolderPath(\'Desktop\'); ' +
        '$ws = New-Object -ComObject WScript.Shell; ' +
        '$sc = $ws.CreateShortcut((Join-Path $desktop \'MartTracks Escritorio.lnk\')); ' +
        '$sc.TargetPath = \'wscript.exe\'; ' +
        '$sc.Arguments = [char]34 + $env:INSTALL_DIR + \'\\MartTracks Escritorio.vbs\' + [char]34; ' +
        '$sc.WorkingDirectory = $env:INSTALL_DIR; ' +
        '$sc.IconLocation = $env:INSTALL_DIR + \'\\arttrack.ico,0\'; ' +
        '$sc.Description = \'MartTracks Escritorio\'; ' +
        '$sc.Save()"\r\n' +
        '  echo Acceso directo opcional creado en el Escritorio.\r\n' +
        ')\r\n' +
        'set "ADD_STARTUP=S"\r\n' +
        'set /p "ADD_STARTUP=Quieres que arranque automaticamente en la barra inferior (bandeja) al encender Windows? [S/N] (Enter=Si): "\r\n' +
        'if /i not "%ADD_STARTUP%"=="N" (\r\n' +
        '  powershell -NoProfile -ExecutionPolicy Bypass -Command "' +
        '$startup = [Environment]::GetFolderPath(\'Startup\'); ' +
        '$ws = New-Object -ComObject WScript.Shell; ' +
        '$sc = $ws.CreateShortcut((Join-Path $startup \'MartTracks Escritorio.lnk\')); ' +
        '$sc.TargetPath = \'wscript.exe\'; ' +
        '$sc.Arguments = [char]34 + $env:INSTALL_DIR + \'\\MartTracks Escritorio.vbs\' + [char]34 + \' --tray\'; ' +
        '$sc.WorkingDirectory = $env:INSTALL_DIR; ' +
        '$sc.IconLocation = $env:INSTALL_DIR + \'\\arttrack.ico,0\'; ' +
        '$sc.Save()"\r\n' +
        '  echo Inicio automatico en bandeja activado.\r\n' +
        ')\r\n' +
        'echo.\r\n' +
        'echo Abriendo MartTracks Escritorio (ventana propia + icono en barra inferior)...\r\n' +
        'start "" wscript.exe "%INSTALL_DIR%\\MartTracks Escritorio.vbs"\r\n' +
        'echo.\r\n' +
        'echo Instalacion completada. Ya puedes buscar "MartTracks Escritorio" en el Menu de Inicio.\r\n' +
        'pause\r\n',
    },
    {
      name: 'Desinstalar-Windows.bat',
      content:
        '@echo off\r\n' +
        'setlocal\r\n' +
        'echo Cerrando MartTracks Escritorio...\r\n' +
        'powershell -NoProfile -Command "try { Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/shutdown | Out-Null } catch {}"\r\n' +
        'taskkill /f /im electron.exe /fi "WINDOWTITLE eq MartTracks Escritorio*" >nul 2>nul\r\n' +
        'taskkill /f /im electron.exe /fi "WINDOWTITLE eq Mostaza ArtTracks*" >nul 2>nul\r\n' +
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "' +
        '$paths = @(' +
        '(Join-Path ([Environment]::GetFolderPath(\'Programs\')) \'MartTracks Escritorio.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Desktop\')) \'MartTracks Escritorio.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Startup\')) \'MartTracks Escritorio.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Programs\')) \'Mostaza ArtTracks.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Desktop\')) \'Mostaza ArtTracks.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Startup\')) \'Mostaza ArtTracks.lnk\'),' +
        '(Join-Path ([Environment]::GetFolderPath(\'Startup\')) \'Mostaza ArtTracks Servidor.lnk\')' +
        '); foreach ($p in $paths) { if (Test-Path $p) { Remove-Item $p -Force } }; ' +
        'Remove-Item -Path \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\MartTracksEscritorio\' -Recurse -Force -ErrorAction SilentlyContinue; ' +
        'Remove-Item -Path \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\MostazaArtTracks\' -Recurse -Force -ErrorAction SilentlyContinue"\r\n' +
        'set "INSTALL_DIR=%LOCALAPPDATA%\\Programs\\MartTracksEscritorio"\r\n' +
        'if exist "%INSTALL_DIR%" (\r\n' +
        '  start "" /b cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q ""%INSTALL_DIR%"""\r\n' +
        ')\r\n' +
        'echo MartTracks Escritorio desinstalado correctamente.\r\n' +
        'pause\r\n',
    },
    {
      name: 'Crear-Acceso-Directo-Escritorio.bat',
      content:
        '@echo off\r\n' +
        'setlocal\r\n' +
        'set "APP_DIR=%~dp0"\r\n' +
        'if "%APP_DIR:~-1%"=="\\" set "APP_DIR=%APP_DIR:~0,-1%"\r\n' +
        'if exist "%LOCALAPPDATA%\\Programs\\MartTracksEscritorio\\MartTracks Escritorio.vbs" set "APP_DIR=%LOCALAPPDATA%\\Programs\\MartTracksEscritorio"\r\n' +
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "' +
        '$desktop = [Environment]::GetFolderPath(\'Desktop\'); ' +
        '$ws = New-Object -ComObject WScript.Shell; ' +
        '$sc = $ws.CreateShortcut((Join-Path $desktop \'MartTracks Escritorio.lnk\')); ' +
        '$sc.TargetPath = \'wscript.exe\'; ' +
        '$sc.Arguments = [char]34 + $env:APP_DIR + \'\\MartTracks Escritorio.vbs\' + [char]34; ' +
        '$sc.WorkingDirectory = $env:APP_DIR; ' +
        '$sc.IconLocation = $env:APP_DIR + \'\\arttrack.ico,0\'; ' +
        '$sc.Description = \'Abrir MartTracks Escritorio\'; ' +
        '$sc.Save()"\r\n' +
        'echo.\r\n' +
        'echo Acceso directo opcional "MartTracks Escritorio" creado en tu Escritorio.\r\n' +
        'echo.\r\n' +
        'pause\r\n',
    },
    {
      name: 'Activar-Inicio-Con-Windows.bat',
      content:
        '@echo off\r\n' +
        'setlocal\r\n' +
        'set "APP_DIR=%~dp0"\r\n' +
        'if "%APP_DIR:~-1%"=="\\" set "APP_DIR=%APP_DIR:~0,-1%"\r\n' +
        'if exist "%LOCALAPPDATA%\\Programs\\MartTracksEscritorio\\MartTracks Escritorio.vbs" set "APP_DIR=%LOCALAPPDATA%\\Programs\\MartTracksEscritorio"\r\n' +
        'powershell -NoProfile -ExecutionPolicy Bypass -Command "' +
        '$startup = [Environment]::GetFolderPath(\'Startup\'); ' +
        '$ws = New-Object -ComObject WScript.Shell; ' +
        '$sc = $ws.CreateShortcut((Join-Path $startup \'MartTracks Escritorio.lnk\')); ' +
        '$sc.TargetPath = \'wscript.exe\'; ' +
        '$sc.Arguments = [char]34 + $env:APP_DIR + \'\\MartTracks Escritorio.vbs\' + [char]34 + \' --tray\'; ' +
        '$sc.WorkingDirectory = $env:APP_DIR; ' +
        '$sc.IconLocation = $env:APP_DIR + \'\\arttrack.ico,0\'; ' +
        '$sc.Save()"\r\n' +
        'echo.\r\n' +
        'echo MartTracks Escritorio configurado para arrancar en la barra inferior (bandeja) al encender Windows.\r\n' +
        'pause\r\n',
    },
    {
      name: 'Detener-MartTracks-Escritorio.bat',
      content:
        '@echo off\r\n' +
        'powershell -NoProfile -Command "try { Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/shutdown | Out-Null; Write-Host \'MartTracks Escritorio detenido correctamente.\' } catch { Write-Host \'El servidor no estaba ejecutandose.\' }"\r\n' +
        'taskkill /f /im electron.exe /fi "WINDOWTITLE eq MartTracks Escritorio*" >nul 2>nul\r\n' +
        'pause\r\n',
    },
    {
      name: '.env.example',
      content:
        '# Configuración opcional de MartTracks Escritorio (MostazaLabs)\n' +
        'PORT=3000\n' +
        'HOST=0.0.0.0\n' +
        '# Túnel público automático sin cuenta ni apps externas (pon false si solo lo quieres en local):\n' +
        'CLOUDFLARE_TUNNEL=true\n' +
        '# Recomendado para IP doméstica (Core 5 210H / 16 GB RAM):\n' +
        'MAX_ACTIVE_USERS=6\n' +
        'MAX_PARALLEL_CURATIONS=3\n' +
        '# Opcional: añade tu clave de Gemini si quieres ranking editorial IA (funciona igualmente sin clave).\n' +
        'GEMINI_API_KEY=\n',
    },
    {
      name: 'iniciar-windows.bat',
      content:
        '@echo off\r\n' +
        'cd /d "%~dp0"\r\n' +
        'if exist "node_modules\\electron\\dist\\electron.exe" (\r\n' +
        '  start "" wscript.exe "%~dp0MartTracks Escritorio.vbs"\r\n' +
        '  exit /b 0\r\n' +
        ')\r\n' +
        'echo Iniciando MartTracks Escritorio en modo servidor (ejecuta Instalar-Windows.bat para la app de escritorio)...\r\n' +
        'where node >nul 2>nul\r\n' +
        'if errorlevel 1 (\r\n' +
        '  echo Necesitas Node.js 18 o superior: https://nodejs.org\r\n' +
        '  pause\r\n' +
        '  exit /b 1\r\n' +
        ')\r\n' +
        'node "%~dp0server.mjs"\r\n' +
        'pause\r\n',
    },
    {
      name: 'iniciar-mac-linux.sh',
      executable: true,
      content:
        '#!/usr/bin/env bash\n' +
        'cd "$(dirname "$0")"\n' +
        'if [ "${1:-}" = "--server-only" ]; then\n' +
        '  exec node server.mjs\n' +
        'fi\n' +
        'if [ ! -d "node_modules/electron" ] && command -v npm >/dev/null 2>&1; then\n' +
        '  echo "Instalando motor de escritorio independiente (solo primera vez)..."\n' +
        '  npm install --no-audit --no-fund --omit=dev\n' +
        'fi\n' +
        'if [ -x "node_modules/.bin/electron" ]; then\n' +
        '  exec ./node_modules/.bin/electron desktop/main.cjs "$@"\n' +
        'else\n' +
        '  exec node server.mjs\n' +
        'fi\n',
    },
    {
      name: 'LEEME.txt',
      content: `MARTTRACKS ESCRITORIO (MostazaLabs) · APP DE ESCRITORIO INDEPENDIENTE + CLOUDFLARE QUICK TUNNEL
==============================================================================================

Requisito único de instalación: Node.js 18 o superior (https://nodejs.org).

1. INSTALACIÓN EN WINDOWS (MENÚ DE INICIO + BANDEJA DEL SISTEMA):
   - Descomprime esta carpeta y haz doble clic en "Instalar-Windows.bat".
   - Se instalará en tu perfil como programa independiente (con su propio motor Chromium,
     sin usar Edge ni Chrome) y aparecerá en el Menú de Inicio como "MartTracks Escritorio"
     y en Configuración -> Aplicaciones instaladas.
   - Durante la instalación te preguntará de forma opcional si quieres crear también un
     acceso directo en el Escritorio y si deseas que arranque en la barra inferior al
     encender Windows.
   - Cuando está funcionando, verás su icono en la barra inferior derecha (bandeja del
     sistema, junto al reloj): al cerrar la ventana con la X sigue activa en segundo plano
     para tu móvil; pulsa clic derecho en el icono de la barra para abrir, copiar el enlace
     público o cerrarla por completo.

2. NAVEGADOR INTERNO PROPIO:
   - Todos los enlaces (como YouTube Music) y búsquedas web desde la barra superior se abren
     en pestañas dentro de la propia ventana de MartTracks Escritorio, sin abrir Chrome ni Edge.

3. EJECUCIÓN EN MAC Y LINUX:
   - Abre una terminal en esta carpeta y ejecuta: ./iniciar-mac-linux.sh
     (usa ./iniciar-mac-linux.sh --server-only si solo quieres el servidor sin interfaz).

4. ACCESO MÓVIL Y EXTERNO (CLOUDFLARE QUICK TUNNEL):
   - Al arrancar, descarga automáticamente cloudflared la primera vez en "bin/" y genera una
     URL pública https://xxxx.trycloudflare.com sin cuentas ni Tailscale.

MostazaLabs: División comercial de la Asociación Pirata Ibérica.
`,
    },
  ];
}

export async function downloadLocalWebAppZip(): Promise<void> {
  const zip = new JSZip();
  for (const file of buildLocalWebAppFiles()) {
    zip.file(
      file.name,
      file.content,
      file.executable ? { unixPermissions: '755' } : undefined
    );
  }

  const content = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'marttracks-escritorio.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
