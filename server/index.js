import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// --- SERVER STATE (Source of Truth) ---
let currentSession = {
  status: 'idle', // idle, generating, playing, error
  userDetails: null, 
  audioProgress: { isPlaying: false, currentTime: 0, duration: 0 },
  lastActivity: Date.now()
};

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // 1. SYNC: Immediately send current state to the new client
  socket.emit('session-sync', currentSession);

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });

  // --- EVENT HANDLERS ---

  // 1. New Request (Start Session)
  socket.on('submit-horoscope-request', (data) => {
    console.log(`[Operator] Request for: ${data.name}`);
    
    // Update State
    currentSession = {
      status: 'generating',
      userDetails: data,
      audioProgress: { isPlaying: false, currentTime: 0, duration: 0 },
      lastActivity: Date.now()
    };

    // Broadcast
    io.emit('generate-horoscope', data);
    io.emit('session-sync', currentSession); // Ensure everyone knows we are now 'generating'
  });

  // 2. Audio Status Updates (from Display)
  socket.on('display-audio-status', (status) => {
    // Update State
    currentSession.audioProgress = status;
    if (status.isPlaying) {
        currentSession.status = 'playing';
    } else if (currentSession.status === 'playing') {
        // If it was playing but now paused (not finished), keep it 'playing' or set to 'paused'
        // For simplicity, we'll keep 'playing' status but rely on audioProgress.isPlaying flag
    }
    
    // Broadcast
    io.emit('display-audio-status', status); 
  });

  // 3. Session Lifecycle Updates (from Display)
  socket.on('display-session-status', (status, message) => {
    if (status === 'session-complete') {
        console.log(`[Display Session] Completed.`);
        currentSession = {
            status: 'idle',
            userDetails: null,
            audioProgress: { isPlaying: false, currentTime: 0, duration: 0 },
            lastActivity: Date.now()
        };
        io.emit('session-sync', currentSession);
    } 
    else if (status === 'error') {
        console.error(`[Display Session] Error: ${message}`);
        currentSession.status = 'error';
        // We don't clear userDetails so Operator can see who failed
        io.emit('session-sync', currentSession);
    }
    else if (status === 'playing') {
        currentSession.status = 'playing';
        io.emit('session-sync', currentSession);
    }
    // Log other granular updates but no need to broadcast full state sync for every API step
    else {
        console.log(`[Display Session] ${status}: ${message || ''}`);
    }
  });

  // 4. Operator Controls
  socket.on('operator-audio-control', (command) => {
    console.log(`[Operator] Command: ${command}`);
    
    if (command === 'reset') {
        currentSession = {
            status: 'idle',
            userDetails: null,
            audioProgress: { isPlaying: false, currentTime: 0, duration: 0 },
            lastActivity: Date.now()
        };
        io.emit('session-sync', currentSession);
    }
    
    // Forward command to display
    io.emit('operator-audio-control', command); 
  });
});

const PORT = 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Socket Server running on port ${PORT}`);
});
