import React, { useState, useRef, useEffect } from 'react';
import { io } from 'socket.io-client';
import { AppState, UserDetails } from '../../types';
import AudioPlayer from '../AudioPlayer';
import { Stars, Loader2 } from 'lucide-react';

const SOCKET_URL = window.location.port === '3000' ? window.location.origin : `http://${window.location.hostname}:3000`;

// Generate particle configs once (stable across renders)
const IDLE_PARTICLES = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  left: `${Math.random() * 100}%`,
  top: `${Math.random() * 100}%`,
  size: 2 + Math.random() * 4,
  color: ['#fbbf24', '#f59e0b', '#818cf8', '#c084fc', '#fcd34d'][i % 5],
  duration: 4 + Math.random() * 8,
  delay: Math.random() * 6,
}));

const PLAYING_PARTICLES = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  left: `${Math.random() * 100}%`,
  bottom: `-${Math.random() * 10}%`,
  size: 2 + Math.random() * 5,
  color: ['#fbbf24', '#f59e0b', '#d97706', '#fcd34d', '#fdba74'][i % 5],
  duration: 5 + Math.random() * 10,
  delay: Math.random() * 8,
}));

const DisplayView: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.INPUT);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [userDetails, setUserDetails] = useState<UserDetails | null>(null);

  // Player Data
  const [horoscopeText, setHoroscopeText] = useState<string>('');
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [prophecyImageUrl, setProphecyImageUrl] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState<boolean>(false);

  const [isConnected, setIsConnected] = useState(false);
  const [isAudioPlayingControlled, setIsAudioPlayingControlled] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);

  // Webcam refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const socketRef = useRef<any>(null);
  const appStateRef = useRef(appState);
  const endTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
      appStateRef.current = appState;
  }, [appState]);

  const getAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioContextRef.current;
  };

  const handlePlaybackStatusChange = (status: { isPlaying: boolean, currentTime: number, duration: number }) => {
    if (socketRef.current && currentSessionId) {
       socketRef.current.emit('display-playback-status', { ...status, sessionId: currentSessionId });
    }
    if (status.duration > 0) {
      setPlaybackProgress(status.currentTime / status.duration);
    }

    if (!status.isPlaying && status.currentTime >= status.duration) {
      // Capture the session that just ended — don't let a stale timeout affect a new session
      const endedSessionId = currentSessionId;
      if (endTimeoutRef.current) clearTimeout(endTimeoutRef.current);
      endTimeoutRef.current = setTimeout(() => {
        endTimeoutRef.current = null;
        if (appStateRef.current === AppState.PLAYING && endedSessionId) {
           socketRef.current?.emit('display-playback-ended', endedSessionId);
           handleReset();
        }
      }, 2000);
    }
  };

  const handleReset = () => {
    if (endTimeoutRef.current) {
      clearTimeout(endTimeoutRef.current);
      endTimeoutRef.current = null;
    }
    setAppState(AppState.INPUT);
    setCurrentSessionId(null);
    setUserDetails(null);
    setHoroscopeText('');
    setAudioBuffer(null);
    setProphecyImageUrl(null);
    setImageLoadError(false);
    setIsAudioPlayingControlled(false);
    setPlaybackProgress(0);
  };

  useEffect(() => {
    const socket = io(SOCKET_URL);
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Display connected to server');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    // COMMAND: PLAY
    socket.on('command-play', async (payload: { sessionId: string }) => {
        const { sessionId } = payload;
        console.log('Received command-play:', sessionId);

        handleReset();
        setCurrentSessionId(sessionId);

        setAppState(AppState.PLAYING);
        setIsAudioPlayingControlled(true);

        // 1. Load Visuals
        try {
            const textUrl = `${SOCKET_URL}/sessions/${sessionId}/horoscope.txt`;
            console.log("Fetching Text:", textUrl);
            const textRes = await fetch(textUrl);

            if (textRes.ok) {
                const text = await textRes.text();
                setHoroscopeText(text);
            } else {
                console.error("Text fetch failed:", textRes.status);
                setHoroscopeText("The stars are silent... (Text not found)");
            }

            const imageUrl = `${SOCKET_URL}/sessions/${sessionId}/vision.png`;
            console.log("Setting Image:", imageUrl);
            // Check if image exists
            try {
                const imgCheck = await fetch(imageUrl, { method: 'HEAD' });
                if (imgCheck.ok) {
                    setProphecyImageUrl(imageUrl);
                    setImageLoadError(false);
                } else {
                    console.log("Image not generated for this session");
                    setProphecyImageUrl(null);
                    setImageLoadError(true);
                }
            } catch {
                setProphecyImageUrl(null);
                setImageLoadError(true);
            }

            try {
                const metaRes = await fetch(`${SOCKET_URL}/sessions/${sessionId}/meta.json`);
                if (metaRes.ok) {
                    const meta = await metaRes.json();
                    setUserDetails(meta.userDetails);
                }
            } catch(e) { /* ignore */ }

        } catch (e) {
            console.error("Visuals failed to load", e);
        }

        // 2. Load Audio
        try {
            const ctx = getAudioContext();
            if (ctx.state === 'suspended') {
                try { await ctx.resume(); } catch (e) { console.warn("Audio Context resume failed", e); }
            }

            const audioUrl = `${SOCKET_URL}/sessions/${sessionId}/prophecy.wav`;
            console.log("Fetching Audio:", audioUrl);
            const audioRes = await fetch(audioUrl);

            if (audioRes.ok) {
                const audioBlob = await audioRes.blob();
                if (audioBlob.size > 1000) {
                    const audioArrayBuffer = await audioBlob.arrayBuffer();
                    const decodedBuffer = await ctx.decodeAudioData(audioArrayBuffer);
                    setAudioBuffer(decodedBuffer);
                    console.log("Audio loaded successfully");
                } else {
                    console.warn("Audio file is too small/empty");
                }
            } else {
                console.warn("Audio file 404");
            }
        } catch (e) {
            console.error("Audio failed to load/decode", e);
        }
    });

    socket.on('command-stop', () => {
        setIsAudioPlayingControlled(false);
        handleReset();
    });

    // --- WEBCAM: Initialize on mount ---
    navigator.mediaDevices.getUserMedia({ video: true })
      .then(stream => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          console.log('[Display] Webcam stream acquired');
        }
      })
      .catch(err => console.warn('[Display] Webcam not available:', err.message));

    // --- CAMERA STREAM EVENTS ---
    socket.on('start-camera-stream', () => {
      console.log('[Display] Starting camera frame stream');
      if (streamIntervalRef.current) clearInterval(streamIntervalRef.current);
      streamIntervalRef.current = setInterval(() => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, 640, 480);
        const frame = canvas.toDataURL('image/jpeg', 0.6);
        socket.emit('camera-frame', frame);
      }, 150);
    });

    socket.on('stop-camera-stream', () => {
      console.log('[Display] Stopping camera frame stream');
      if (streamIntervalRef.current) {
        clearInterval(streamIntervalRef.current);
        streamIntervalRef.current = null;
      }
    });

    socket.on('request-capture', () => {
      console.log('[Display] High-res capture requested');
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const canvas = document.createElement('canvas');
      // Cap longest side at 1024
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const scale = Math.min(1024 / Math.max(vw, vh), 1);
      canvas.width = Math.round(vw * scale);
      canvas.height = Math.round(vh * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL('image/jpeg', 0.8);
      socket.emit('photo-captured', photo);
    });

    return () => {
      socket.disconnect();
      if (streamIntervalRef.current) clearInterval(streamIntervalRef.current);
      // Stop webcam tracks
      const video = videoRef.current;
      if (video?.srcObject) {
        (video.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  // ─── RENDER ─────────────────────────────────────────────────────────

  const isIdle = appState === AppState.INPUT;
  const isPlaying = appState === AppState.PLAYING;

  return (
    <div className="fixed inset-0 overflow-hidden select-none cursor-default"
         style={{ background: isPlaying
           ? 'radial-gradient(ellipse at center, #1a0f00 0%, #0c0a15 40%, #000000 100%)'
           : 'radial-gradient(ellipse at center, #1e1b4b 0%, #0f0a2a 40%, #000000 100%)'
         }}>

      {/* ═══════════════ IDLE: ATTRACT LOOP ═══════════════ */}
      {isIdle && (
        <div className="absolute inset-0 flex flex-col items-center justify-center"
             style={{ animation: 'fadeIn 1s ease-out' }}>

          {/* Floating particles */}
          {IDLE_PARTICLES.map(p => (
            <div key={p.id} className="absolute rounded-full pointer-events-none"
              style={{
                left: p.left, top: p.top,
                width: p.size, height: p.size,
                backgroundColor: p.color,
                boxShadow: `0 0 ${p.size * 2}px ${p.color}`,
                animation: `float ${p.duration}s ease-in-out ${p.delay}s infinite alternate`,
                opacity: 0.6,
              }}
            />
          ))}

          {/* Light rays */}
          <div className="absolute inset-0 pointer-events-none" style={{ animation: 'rays 30s linear infinite' }}>
            {[0, 72, 144, 216, 288].map((angle) => (
              <div key={angle} className="absolute top-1/2 left-1/2 origin-bottom-left"
                style={{
                  width: '200vw', height: '2px',
                  background: 'linear-gradient(90deg, rgba(251,191,36,0.15) 0%, transparent 60%)',
                  transform: `rotate(${angle}deg)`,
                  filter: 'blur(2px)',
                }}
              />
            ))}
          </div>

          {/* Outer rotating ring */}
          <div className="absolute rounded-full border-2 border-dashed pointer-events-none"
            style={{
              width: '520px', height: '520px',
              borderColor: 'rgba(251,191,36,0.25)',
              animation: 'spin 60s linear infinite',
            }}>
            {/* Glowing dots on the ring */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(deg => (
              <div key={deg} className="absolute"
                style={{
                  width: 8, height: 8,
                  borderRadius: '50%',
                  backgroundColor: '#fbbf24',
                  boxShadow: '0 0 12px #fbbf24, 0 0 24px rgba(251,191,36,0.4)',
                  top: '50%', left: '50%',
                  transform: `rotate(${deg}deg) translateY(-260px) translate(-50%, -50%)`,
                  animation: `shimmer 3s ease-in-out ${deg / 60}s infinite alternate`,
                }}
              />
            ))}
          </div>

          {/* Inner counter-rotating ring */}
          <div className="absolute rounded-full border border-dashed pointer-events-none"
            style={{
              width: '360px', height: '360px',
              borderColor: 'rgba(129,140,248,0.2)',
              animation: 'spin 40s linear infinite reverse',
            }}
          />

          {/* Central pulsing star */}
          <div className="relative z-10 flex items-center justify-center" style={{ animation: 'breathe 4s ease-in-out infinite' }}>
            <div className="absolute w-40 h-40 rounded-full"
              style={{
                background: 'radial-gradient(circle, rgba(251,191,36,0.4) 0%, transparent 70%)',
                animation: 'shimmer 3s ease-in-out infinite alternate',
              }}
            />
            <Stars className="w-28 h-28 text-amber-200 relative z-10"
              style={{
                filter: 'drop-shadow(0 0 30px rgba(251,191,36,0.7)) drop-shadow(0 0 60px rgba(251,191,36,0.3))',
              }}
            />
          </div>

          {/* Title: Telugu */}
          <h1 className="relative z-10 mt-16 text-6xl md:text-8xl font-bold text-center leading-tight"
            style={{
              fontFamily: "'Noto Sans Telugu', sans-serif",
              background: 'linear-gradient(180deg, #fde68a 0%, #f59e0b 50%, #b45309 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 0 20px rgba(251,191,36,0.3))',
              animation: 'breathe 5s ease-in-out infinite',
            }}>
            దివ్య దృష్టి
          </h1>

          {/* Subtitle */}
          <p className="relative z-10 mt-6 text-lg md:text-xl tracking-[0.35em] uppercase font-light text-indigo-300/70"
            style={{ animation: 'shimmer 4s ease-in-out infinite alternate' }}>
            Discover Your Destiny
          </p>

          {/* Bottom tagline */}
          <p className="absolute bottom-8 text-xs tracking-[0.2em] uppercase text-indigo-400/30">
            Powered by Vedic AI
          </p>
        </div>
      )}

      {/* ═══════════════ PLAYING: SESSION ACTIVE ═══════════════ */}
      {isPlaying && (
        <div className="absolute inset-0 flex flex-col items-center justify-center"
             style={{ animation: 'fadeInZoom 1s ease-out' }}>

          {/* Floating golden particles (incense-like, rising upward) */}
          {PLAYING_PARTICLES.map(p => (
            <div key={p.id} className="absolute rounded-full pointer-events-none"
              style={{
                left: p.left, bottom: p.bottom,
                width: p.size, height: p.size,
                backgroundColor: p.color,
                boxShadow: `0 0 ${p.size * 3}px ${p.color}`,
                animation: `rise ${p.duration}s ease-in ${p.delay}s infinite`,
                opacity: 0.5,
              }}
            />
          ))}

          {/* Corner decorations */}
          <div className="absolute top-6 left-6 w-20 h-20 border-t-2 border-l-2 border-amber-500/20 rounded-tl-lg" />
          <div className="absolute top-6 right-6 w-20 h-20 border-t-2 border-r-2 border-amber-500/20 rounded-tr-lg" />
          <div className="absolute bottom-6 left-6 w-20 h-20 border-b-2 border-l-2 border-amber-500/20 rounded-bl-lg" />
          <div className="absolute bottom-6 right-6 w-20 h-20 border-b-2 border-r-2 border-amber-500/20 rounded-br-lg" />

          {/* Rotating aura ring around image */}
          <div className="absolute rounded-full border-2 border-dashed pointer-events-none"
            style={{
              width: '720px', height: '720px',
              borderColor: 'rgba(251,191,36,0.15)',
              animation: 'spin 45s linear infinite',
            }}
          />

          {/* Prophecy visual: mandala always, image fades in at 75% */}
          <div className="relative z-10" style={{ animation: 'breathe 6s ease-in-out infinite' }}>
            {/* Golden aura glow */}
            <div className="absolute -inset-8 rounded-3xl"
              style={{
                background: 'radial-gradient(circle, rgba(251,191,36,0.2) 0%, transparent 70%)',
                animation: 'shimmer 4s ease-in-out infinite alternate',
              }}
            />

            <div className="relative rounded-2xl p-1"
              style={{
                background: 'linear-gradient(135deg, #b45309 0%, #fbbf24 25%, #b45309 50%, #fbbf24 75%, #b45309 100%)',
                boxShadow: '0 0 40px rgba(251,191,36,0.3), 0 0 80px rgba(251,191,36,0.1)',
              }}>
              <div className="rounded-xl p-1 bg-black/80">
                <div className="relative overflow-hidden rounded-lg"
                  style={{ width: '380px', height: '675px' }}>

                  {/* Layer 1: Sacred geometry mandala (always visible) */}
                  <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
                    <div className="absolute inset-0 flex items-center justify-center">
                      {/* Outer ring */}
                      <div className="absolute rounded-full border-2 border-amber-500/20"
                        style={{
                          width: '420px', height: '420px',
                          animation: 'spin 30s linear infinite',
                        }}>
                        {[0,45,90,135,180,225,270,315].map(deg => (
                          <div key={deg} className="absolute w-3 h-3 bg-amber-400/40 rounded-full"
                            style={{
                              top: '50%', left: '50%',
                              transform: `rotate(${deg}deg) translateY(-210px) translate(-50%, -50%)`,
                              boxShadow: '0 0 10px rgba(251,191,36,0.5)',
                              animation: 'shimmer 2s ease-in-out infinite alternate',
                              animationDelay: `${deg / 100}s`,
                            }}
                          />
                        ))}
                      </div>

                      {/* Middle ring */}
                      <div className="absolute rounded-full border-2 border-dashed border-indigo-400/20"
                        style={{
                          width: '280px', height: '280px',
                          animation: 'spin 45s linear infinite reverse',
                        }}
                      />

                      {/* Inner rotating triangles */}
                      <div className="absolute"
                        style={{
                          width: '180px', height: '180px',
                          animation: 'spin 20s linear infinite',
                        }}>
                        {[0,120,240].map(deg => (
                          <div key={deg} className="absolute"
                            style={{
                              width: '0', height: '0',
                              borderLeft: '90px solid transparent',
                              borderRight: '90px solid transparent',
                              borderTop: '156px solid rgba(251,191,36,0.1)',
                              top: '50%', left: '50%',
                              transformOrigin: 'center 104px',
                              transform: `translate(-50%, -50%) rotate(${deg}deg)`,
                            }}
                          />
                        ))}
                      </div>

                      {/* Central pulsing star */}
                      <Stars className="w-20 h-20 text-amber-300 z-10"
                        style={{
                          filter: 'drop-shadow(0 0 20px rgba(251,191,36,0.8))',
                          animation: 'breathe 3s ease-in-out infinite',
                        }}
                      />

                      {/* Flowing energy particles */}
                      {Array.from({length: 12}).map((_, i) => (
                        <div key={i} className="absolute w-2 h-2 bg-amber-400 rounded-full"
                          style={{
                            top: '50%', left: '50%',
                            animation: `orbit${i % 3} ${8 + (i % 4)}s linear infinite`,
                            animationDelay: `${i * 0.6}s`,
                            opacity: 0.6,
                            boxShadow: '0 0 8px rgba(251,191,36,0.8)',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Layer 2: Prophecy image (fades in at 75% of playback) */}
                  {prophecyImageUrl && !imageLoadError && (
                    <img
                      src={prophecyImageUrl}
                      alt="Divine Vision"
                      className="absolute inset-0 w-full h-full object-cover z-20"
                      style={{
                        opacity: playbackProgress >= 0.75 ? 1 : 0,
                        transition: 'opacity 2s ease-in',
                        animation: playbackProgress >= 0.75 ? 'slowZoom 60s ease-in-out infinite alternate' : 'none',
                      }}
                      onError={() => setImageLoadError(true)}
                    />
                  )}

                </div>
              </div>
            </div>
          </div>

          {/* Customer name */}
          <h2 className="relative z-10 mt-10 text-4xl md:text-5xl font-bold text-center"
            style={{
              fontFamily: "'Noto Sans Telugu', serif",
              color: '#fbbf24',
              textShadow: '0 0 20px rgba(251,191,36,0.4)',
              animation: 'breathe 5s ease-in-out infinite',
            }}>
            {userDetails?.name && userDetails.name !== 'Guest' ? userDetails.name : ''}
          </h2>

          {/* Status text */}
          <p className="relative z-10 mt-4 text-base tracking-wider text-amber-300/60"
            style={{
              fontFamily: "'Noto Sans Telugu', sans-serif",
              animation: 'shimmer 3s ease-in-out infinite alternate',
            }}>
            దివ్య సంప్రదింపు జరుగుతోంది...
          </p>

          <p className="relative z-10 mt-2 text-sm tracking-[0.2em] uppercase text-amber-200/30">
            Divine Consultation in Progress
          </p>
        </div>
      )}

      {/* ═══════════════ HIDDEN AUDIO PLAYER ═══════════════ */}
      <div className="hidden">
        {audioBuffer && (
          <AudioPlayer
            audioBuffer={audioBuffer}
            text={horoscopeText}
            onReset={handleReset}
            isPlayingControlled={isAudioPlayingControlled}
            onPlaybackStatusChange={handlePlaybackStatusChange}
            audioContext={getAudioContext()}
          />
        )}
      </div>

      {/* ═══════════════ HIDDEN WEBCAM VIDEO ═══════════════ */}
      <video ref={videoRef} className="hidden" playsInline muted />

      {/* ═══════════════ CSS ANIMATIONS ═══════════════ */}
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @keyframes float {
          0% { transform: translate(0, 0); opacity: 0.3; }
          50% { opacity: 0.8; }
          100% { transform: translate(${Math.random() > 0.5 ? '' : '-'}30px, -40px); opacity: 0.3; }
        }

        @keyframes shimmer {
          0% { opacity: 0.4; }
          100% { opacity: 1; }
        }

        @keyframes breathe {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }

        @keyframes slowZoom {
          0% { transform: scale(1); }
          100% { transform: scale(1.12); }
        }

        @keyframes rise {
          0% {
            transform: translateY(0) translateX(0);
            opacity: 0;
          }
          10% {
            opacity: 0.6;
          }
          90% {
            opacity: 0.2;
          }
          100% {
            transform: translateY(-100vh) translateX(${Math.random() > 0.5 ? '' : '-'}40px);
            opacity: 0;
          }
        }

        @keyframes rays {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes fadeInZoom {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }

        @keyframes orbit0 {
          0% { transform: translate(-50%, -50%) rotate(0deg) translateX(80px) rotate(0deg); }
          100% { transform: translate(-50%, -50%) rotate(360deg) translateX(80px) rotate(-360deg); }
        }

        @keyframes orbit1 {
          0% { transform: translate(-50%, -50%) rotate(0deg) translateX(120px) rotate(0deg); }
          100% { transform: translate(-50%, -50%) rotate(360deg) translateX(120px) rotate(-360deg); }
        }

        @keyframes orbit2 {
          0% { transform: translate(-50%, -50%) rotate(0deg) translateX(160px) rotate(0deg); }
          100% { transform: translate(-50%, -50%) rotate(360deg) translateX(160px) rotate(-360deg); }
        }
      `}</style>
    </div>
  );
};

export default DisplayView;
