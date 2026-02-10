import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { generateHoroscopeText, generateProphecyImage, generateHoroscopeAudio } from './services/gemini.js';

// --- ENV LOADER (Simple helper) ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const envPath = path.join(__dirname, '../.env.local');
if (fs.existsSync(envPath)) {
    console.log(`[Server] Loading environment from ${envPath}`);
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split('\n').forEach(line => {
        const [key, val] = line.split('=');
        if (key && val) {
            process.env[key.trim()] = val.trim();
        }
    });
} else {
    console.warn(`[Server] No .env.local file found at ${envPath}`);
}

const app = express();
app.use(express.json({ limit: '50mb' })); 
app.use(cors());

const publicDir = path.join(__dirname, '../public');
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir);
app.use(express.static(publicDir));

// Serve built frontend from dist/
const distDir = path.join(__dirname, '../dist');
if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  maxHttpBufferSize: 5e6, // 5MB for photo payloads
});

// --- SERVER STATE ---
let sessionQueue = [];
let isGenerating = false;
let currentPlayingSessionId = null;
const abortedSessionIds = new Set();

// Server-owned playback clock
let playbackInfo = null;       // { sessionId, startedAt, duration }
let playbackTickInterval = null;

// --- WAV DURATION PARSER ---
function getWavDuration(filePath) {
    try {
        const fd = fs.openSync(filePath, 'r');
        const header = Buffer.alloc(44);
        fs.readSync(fd, header, 0, 44, 0);
        fs.closeSync(fd);
        const byteRate = header.readUInt32LE(28);
        if (byteRate === 0) return 0;
        const fileSize = fs.statSync(filePath).size;
        return Math.round((fileSize - 44) / byteRate);
    } catch (e) {
        return 0;
    }
}

function startPlaybackClock(sessionId, duration, offsetSeconds = 0) {
    stopPlaybackClock();
    playbackInfo = {
        sessionId,
        startedAt: Date.now() - (offsetSeconds * 1000),
        duration,
    };
    playbackTickInterval = setInterval(() => {
        if (!playbackInfo) return;
        const elapsed = (Date.now() - playbackInfo.startedAt) / 1000;
        if (elapsed >= playbackInfo.duration) {
            const endedSessionId = playbackInfo.sessionId;
            io.emit('playback-status', {
                isPlaying: false,
                currentTime: playbackInfo.duration,
                duration: playbackInfo.duration,
                sessionId: endedSessionId,
            });
            stopPlaybackClock();
            // Server is authoritative: mark session completed when clock expires
            if (currentPlayingSessionId === endedSessionId) {
                console.log(`[Server] Clock expired, completing session: ${endedSessionId}`);
                updateStatus(endedSessionId, 'completed', 'Played');
                currentPlayingSessionId = null;
                io.emit('server-status', { isGenerating, currentPlayingSessionId });
            }
            return;
        }
        io.emit('playback-status', {
            isPlaying: true,
            currentTime: elapsed,
            duration: playbackInfo.duration,
            sessionId: playbackInfo.sessionId,
        });
    }, 250);
}

function stopPlaybackClock() {
    if (playbackTickInterval) {
        clearInterval(playbackTickInterval);
        playbackTickInterval = null;
    }
    playbackInfo = null;
}

// --- LOAD PERSISTED SESSIONS ON STARTUP ---
function loadPersistedSessions() {
    const sessionsDir = path.join(publicDir, 'sessions');
    if (!fs.existsSync(sessionsDir)) {
        fs.mkdirSync(sessionsDir, { recursive: true });
        return;
    }

    const sessionFolders = fs.readdirSync(sessionsDir, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);

    console.log(`[Server] Found ${sessionFolders.length} session folder(s) on disk`);

    for (const sessionId of sessionFolders) {
        const sessionDir = path.join(sessionsDir, sessionId);
        const metaPath = path.join(sessionDir, 'meta.json');

        // Check if meta.json exists
        if (!fs.existsSync(metaPath)) {
            console.log(`[Server] Skipping ${sessionId}: no meta.json`);
            continue;
        }

        try {
            const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

            // Check if required files exist (image is optional)
            const hasText = fs.existsSync(path.join(sessionDir, 'horoscope.txt'));
            const hasImage = fs.existsSync(path.join(sessionDir, 'vision.png'));
            const hasAudio = fs.existsSync(path.join(sessionDir, 'prophecy.wav'));
            const imageWasRequested = meta.userDetails?.generateImage !== false;

            if (hasText && hasAudio && (!imageWasRequested || hasImage)) {
                // Restore session - mark as 'ready' if it was playing/ready, otherwise keep completed
                const restoredStatus = (meta.status === 'playing' || meta.status === 'ready') ? 'ready' : 'completed';
                // Parse audio duration if not stored in meta
                const audioDuration = meta.audioDuration || getWavDuration(path.join(sessionDir, 'prophecy.wav'));

                sessionQueue.push({
                    id: meta.id || sessionId,
                    userDetails: meta.userDetails,
                    status: restoredStatus,
                    progress: 'Restored from disk',
                    createdAt: meta.createdAt || Date.now(),
                    isPersisted: true,
                    generationDuration: meta.generationDuration || null,
                    audioDuration: audioDuration,
                    completedAt: meta.completedAt || meta.createdAt || Date.now(),
                });
                console.log(`[Server] Restored session: ${meta.userDetails?.name || sessionId} (${restoredStatus}, audio ${audioDuration}s)`);
            } else {
                console.log(`[Server] Skipping ${sessionId}: incomplete files (text:${hasText}, image:${hasImage}, audio:${hasAudio})`);
            }
        } catch (err) {
            console.error(`[Server] Error loading session ${sessionId}:`, err.message);
        }
    }

    // Sort by createdAt (newest first for display, but oldest pending first for processing)
    sessionQueue.sort((a, b) => b.createdAt - a.createdAt);
    console.log(`[Server] Loaded ${sessionQueue.length} session(s) into queue`);
}

// Load sessions before accepting connections
loadPersistedSessions();

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.emit('queue-update', sessionQueue);
  socket.emit('server-status', { isGenerating, currentPlayingSessionId });
  // Send current playback progress immediately on connect
  if (playbackInfo) {
      const elapsed = (Date.now() - playbackInfo.startedAt) / 1000;
      socket.emit('playback-status', {
          isPlaying: true,
          currentTime: Math.min(elapsed, playbackInfo.duration),
          duration: playbackInfo.duration,
          sessionId: playbackInfo.sessionId,
      });
  }

  socket.on('disconnect', () => { console.log('Client disconnected:', socket.id); });

  // --- OPERATOR COMMANDS ---
  socket.on('add-to-queue', (userDetails) => {
    console.log(`[Operator] Added to queue: ${userDetails.name}`);
    const newSession = {
      id: randomUUID(),
      userDetails,
      status: 'pending',
      progress: 'Queued',
      createdAt: Date.now(),
      isPersisted: false
    };
    sessionQueue.push(newSession);
    io.emit('queue-update', sessionQueue);
    processQueue(); 
  });

  socket.on('play-session', (sessionId) => {
    const session = sessionQueue.find(s => s.id === sessionId);
    if (session && (session.status === 'ready' || session.status === 'completed')) {
        console.log(`[Operator] Playing session: ${session.userDetails.name}`);
        if (currentPlayingSessionId) {
             const prev = sessionQueue.find(s => s.id === currentPlayingSessionId);
             if (prev && prev.status === 'playing') {
                 prev.status = 'completed';
                 // Persist completed status
                 if (prev.isPersisted) {
                     const metaPath = path.join(publicDir, 'sessions', prev.id, 'meta.json');
                     fs.promises.writeFile(metaPath, JSON.stringify(prev, null, 2), 'utf8').catch(() => {});
                 }
             }
        }
        currentPlayingSessionId = sessionId;
        stopPlaybackClock(); // Reset any existing clock
        session.status = 'playing';
        io.emit('queue-update', sessionQueue);

        // Command Display to Play from URL
        io.emit('command-play', { sessionId, isPersisted: true });
    }
  });
  
  socket.on('stop-session', () => {
      console.log(`[Operator] Stop command`);
      if (currentPlayingSessionId) {
          // Mark as 'ready' so it can be re-played
          updateStatus(currentPlayingSessionId, 'ready', 'Stopped');
      }
      currentPlayingSessionId = null;
      stopPlaybackClock();
      io.emit('command-stop');
      io.emit('server-status', { isGenerating, currentPlayingSessionId });
  });

  // Display reports playback status — use first report to start server clock
  socket.on('display-playback-status', (status) => {
      if (status.isPlaying && status.duration > 0 && !playbackInfo) {
          console.log(`[Server] Playback clock started: ${status.sessionId} (${Math.round(status.duration)}s)`);
          startPlaybackClock(status.sessionId, status.duration, status.currentTime);
      }
  });

  // Display reports playback finished naturally — verify sessionId to avoid stale events
  socket.on('display-playback-ended', (sessionId) => {
      // Ignore if this is for a session that's no longer playing (stale timeout, race condition)
      if (sessionId && sessionId !== currentPlayingSessionId) {
          console.log(`[Server] Ignoring stale playback-ended for ${sessionId} (current: ${currentPlayingSessionId})`);
          return;
      }
      console.log(`[Server] Playback ended (display): ${currentPlayingSessionId}`);
      if (currentPlayingSessionId) {
          updateStatus(currentPlayingSessionId, 'completed', 'Played');
      }
      currentPlayingSessionId = null;
      stopPlaybackClock();
      io.emit('server-status', { isGenerating, currentPlayingSessionId });
  });

  socket.on('remove-from-queue', (sessionId) => {
      sessionQueue = sessionQueue.filter(s => s.id !== sessionId);
      io.emit('queue-update', sessionQueue);
  });

  socket.on('abort-session', (sessionId) => {
      const session = sessionQueue.find(s => s.id === sessionId);
      if (!session) return;
      if (session.status === 'pending') {
          // Not started yet — just remove it
          sessionQueue = sessionQueue.filter(s => s.id !== sessionId);
          io.emit('queue-update', sessionQueue);
          console.log(`[Server] Removed pending session: ${session.userDetails.name}`);
      } else if (session.status === 'generating') {
          // Mark for abort — processQueue will check this between steps
          abortedSessionIds.add(sessionId);
          console.log(`[Server] Abort requested for generating session: ${session.userDetails.name}`);
      }
  });

  // --- CAMERA RELAY EVENTS ---
  socket.on('start-camera-stream', () => {
      console.log('[Camera] Operator requested camera stream start');
      socket.broadcast.emit('start-camera-stream');
  });

  socket.on('stop-camera-stream', () => {
      console.log('[Camera] Camera stream stop');
      socket.broadcast.emit('stop-camera-stream');
  });

  socket.on('camera-frame', (frame) => {
      socket.broadcast.emit('camera-frame', frame);
  });

  socket.on('request-capture', () => {
      console.log('[Camera] Operator requested high-res capture');
      socket.broadcast.emit('request-capture');
  });

  socket.on('photo-captured', (photo) => {
      console.log('[Camera] Display sent captured photo');
      socket.broadcast.emit('photo-captured', photo);
  });
});

// --- GENERATION WORKER ---
function isAborted(sessionId) {
    return abortedSessionIds.has(sessionId);
}

function cleanupAborted(session) {
    abortedSessionIds.delete(session.id);
    // Remove from queue and clean up partial files
    sessionQueue = sessionQueue.filter(s => s.id !== session.id);
    const sessionDir = path.join(publicDir, 'sessions', session.id);
    fs.promises.rm(sessionDir, { recursive: true, force: true }).catch(() => {});
    io.emit('queue-update', sessionQueue);
    console.log(`[Server] Aborted & cleaned up: ${session.userDetails.name}`);
}

async function processQueue() {
    if (isGenerating) return;

    const session = sessionQueue.find(s => s.status === 'pending');
    if (session) {
        console.log(`[Server] Starting generation job: ${session.userDetails.name} (image: ${session.userDetails.generateImage !== false}, premium: ${session.userDetails.premium === true})`);
        isGenerating = true;
        session.status = 'generating';
        session.generationStartedAt = Date.now();
        const willGenerateImage = session.userDetails.generateImage !== false; // default true

        try {
            const sessionDir = path.join(publicDir, 'sessions', session.id);
            if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

            // --- CHECKPOINT: before text ---
            if (isAborted(session.id)) { cleanupAborted(session); return; }

            // 1. TEXT (must complete first - needed for audio)
            session.generationStep = '1/3';
            updateStatus(session.id, 'generating', 'Generating horoscope text...');
            const { text } = await generateHoroscopeText(session.userDetails);

            // --- CHECKPOINT: after text, before parallel ---
            if (isAborted(session.id)) {
                console.log(`[Server] Abort caught after text generation — skipping image & audio`);
                cleanupAborted(session);
                return;
            }

            await fs.promises.writeFile(path.join(sessionDir, 'horoscope.txt'), text, 'utf8');

            // 2 & 3. IMAGE + AUDIO (parallel - independent of each other)
            session.generationStep = '2/3';
            updateStatus(session.id, 'generating', 'Creating image & audio...');

            const parallelTasks = [
                // Audio (always needed)
                generateHoroscopeAudio(text, session.userDetails.premium === true).then(({ wavBuffer }) =>
                    fs.promises.writeFile(path.join(sessionDir, 'prophecy.wav'), wavBuffer)
                ),
            ];

            // Image (optional)
            if (willGenerateImage) {
                // Save captured photo if available
                let photoBase64 = null;
                if (session.userDetails.photo) {
                    photoBase64 = session.userDetails.photo.replace(/^data:image\/\w+;base64,/, '');
                    await fs.promises.writeFile(
                        path.join(sessionDir, 'photo.jpg'),
                        Buffer.from(photoBase64, 'base64')
                    );
                    console.log(`[Server] Saved captured photo for ${session.userDetails.name}`);
                }
                parallelTasks.push(
                    generateProphecyImage(session.userDetails, photoBase64).then(imageBuffer =>
                        fs.promises.writeFile(path.join(sessionDir, 'vision.png'), imageBuffer)
                    )
                );
            } else {
                console.log(`[Server] Skipping image generation for ${session.userDetails.name}`);
            }

            // Wait for parallel tasks — can't cancel mid-flight, but check after
            await Promise.all(parallelTasks);

            // --- CHECKPOINT: after parallel tasks ---
            if (isAborted(session.id)) {
                console.log(`[Server] Abort caught after image/audio — discarding results`);
                cleanupAborted(session);
                return;
            }

            // Compute metadata
            session.generationDuration = Math.round((Date.now() - session.generationStartedAt) / 1000);
            session.audioDuration = getWavDuration(path.join(sessionDir, 'prophecy.wav'));
            session.completedAt = Date.now();

            // 4. METADATA (strip photo base64 from persisted data)
            const metaSession = { ...session, userDetails: { ...session.userDetails } };
            delete metaSession.userDetails.photo;
            await fs.promises.writeFile(path.join(sessionDir, 'meta.json'), JSON.stringify(metaSession, null, 2), 'utf8');

            session.isPersisted = true;
            updateStatus(session.id, 'ready', 'Ready to Play');
            console.log(`[Server] Job Complete: ${session.userDetails.name} (${session.generationDuration}s, audio ${session.audioDuration}s)`);

        } catch (err) {
            // If aborted during an API call that threw, clean up silently
            if (isAborted(session.id)) {
                cleanupAborted(session);
                return;
            }
            console.error("Generation Failed:", err);
            updateStatus(session.id, 'failed', err.message || "Unknown Error");
        } finally {
            isGenerating = false;
            io.emit('server-status', { isGenerating, currentPlayingSessionId });
            processQueue(); // Loop
        }
    }
}

function updateStatus(id, status, progressOrError) {
    const s = sessionQueue.find(s => s.id === id);
    if (s) {
        s.status = status;
        if (status === 'failed') s.error = progressOrError;
        else s.progress = progressOrError;
        io.emit('queue-update', sessionQueue);

        // Persist status changes for completed/ready sessions
        if (s.isPersisted && (status === 'completed' || status === 'ready')) {
            const metaPath = path.join(publicDir, 'sessions', id, 'meta.json');
            fs.promises.writeFile(metaPath, JSON.stringify(s, null, 2), 'utf8').catch(err => {
                console.error(`[Server] Failed to persist status for ${id}:`, err.message);
            });
        }
    }
}

// --- TEST API ENDPOINTS ---
app.post('/api/test/text', async (req, res) => {
    try {
        console.log(`[Test API] Text generation requested (premium: ${req.body.premium === true})`);
        const { text, usage } = await generateHoroscopeText(req.body);
        res.json({ text, usage });
    } catch (err) {
        console.error('[Test API] Text error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/test/image', async (req, res) => {
    try {
        const { photo, ...details } = req.body;
        const photoBase64 = photo ? photo.replace(/^data:image\/\w+;base64,/, '') : null;
        console.log(`[Test API] Image generation requested (premium: ${details.premium === true}, hasPhoto: ${!!photoBase64})`);
        const imageBuffer = await generateProphecyImage(details, photoBase64);
        const base64 = imageBuffer.toString('base64');
        res.json({ image: `data:image/png;base64,${base64}` });
    } catch (err) {
        console.error('[Test API] Image error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/test/audio', async (req, res) => {
    try {
        const { text, premium } = req.body;
        console.log(`[Test API] Audio generation requested (premium: ${premium === true})`);
        const { wavBuffer, usage } = await generateHoroscopeAudio(text, premium === true);
        const base64 = wavBuffer.toString('base64');
        res.json({ audio: base64, mimeType: 'audio/wav', usage });
    } catch (err) {
        console.error('[Test API] Audio error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// Catch-all: serve index.html for client-side routes (/operator, /test, etc.)
if (fs.existsSync(distDir)) {
    app.get('/{*splat}', (req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
    });
}

const PORT = 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Queue Server running on port ${PORT}`);
});