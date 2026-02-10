import React, { useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { UserDetails, Session } from '../../types';
import OperatorForm from '../OperatorForm';
import CameraModal from '../CameraModal';
import { Wifi, Layers, PlusCircle, Play, Square, Trash2, Clock, CheckCircle, Loader2, Volume2, Zap, Timer, RotateCcw, FileText, X, Ban } from 'lucide-react';

const SOCKET_URL = window.location.port === '3000' ? window.location.origin : `http://${window.location.hostname}:3000`;

// Helpers
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
const fmtRelative = (ts: number) => {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

const OperatorView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'new' | 'queue'>('new');
  const [isConnected, setIsConnected] = useState(false);
  const [queue, setQueue] = useState<any[]>([]);
  const [serverStatus, setServerStatus] = useState<{ isGenerating: boolean, currentPlayingSessionId: string | null }>({ isGenerating: false, currentPlayingSessionId: null });
  const [playbackStatus, setPlaybackStatus] = useState<{ isPlaying: boolean, currentTime: number, duration: number, sessionId: string } | null>(null);
  const [lastAddedName, setLastAddedName] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now()); // For live elapsed timers
  const [viewingTextSessionId, setViewingTextSessionId] = useState<string | null>(null);
  const [horoscopeText, setHoroscopeText] = useState<string>('');

  // Camera state (pre-submit, lives alongside the form)
  const [showCamera, setShowCamera] = useState(false);
  const [latestFrame, setLatestFrame] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [pendingCapture, setPendingCapture] = useState<string | null>(null);

  const socketRef = useRef<any>(null);

  // Tick every second for live elapsed counters
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (socketRef.current?.connected) return;

    const socket = io(SOCKET_URL);
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log("Operator Socket Connected");
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log("Operator Socket Disconnected");
      setIsConnected(false);
    });

    socket.on('queue-update', (updatedQueue: any[]) => {
      setQueue(updatedQueue);
    });

    socket.on('server-status', (status: any) => {
      setServerStatus(status);
    });

    socket.on('playback-status', (status: any) => {
      setPlaybackStatus(status);
    });

    // Camera events
    socket.on('camera-frame', (frame: string) => {
      setLatestFrame(frame);
    });

    socket.on('photo-captured', (photo: string) => {
      setPendingCapture(photo);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  // Form submit — photo is already attached in details by the form
  const handleAddToQueue = (details: UserDetails) => {
    if (!socketRef.current || !isConnected) {
        alert("Not connected!");
        return;
    }
    socketRef.current.emit('add-to-queue', details);
    setLastAddedName(details.name);
    setCapturedPhoto(null); // Reset photo for next session
    setTimeout(() => setLastAddedName(null), 3000);
  };

  // Camera modal controls — opened from the form's "Capture Photo" button
  const handleOpenCamera = () => {
    setShowCamera(true);
    setPendingCapture(null);
    setLatestFrame(null);
    socketRef.current?.emit('start-camera-stream');
  };

  const handleCameraCapture = () => {
    socketRef.current?.emit('request-capture');
  };

  const handleCameraConfirm = (photo: string) => {
    setCapturedPhoto(photo);
    closeCameraModal();
  };

  const handleCameraRetake = () => {
    setPendingCapture(null);
  };

  const handleRemovePhoto = () => {
    setCapturedPhoto(null);
  };

  const closeCameraModal = () => {
    socketRef.current?.emit('stop-camera-stream');
    setShowCamera(false);
    setPendingCapture(null);
    setLatestFrame(null);
  };

  const handlePlay = (sessionId: string) => {
      socketRef.current?.emit('play-session', sessionId);
  };

  const handleStop = () => {
      socketRef.current?.emit('stop-session');
      setPlaybackStatus(null);
  };

  const handleRemove = (sessionId: string) => {
      if (confirm('Remove this session from queue?')) {
          socketRef.current?.emit('remove-from-queue', sessionId);
      }
  };

  const handleAbort = (sessionId: string) => {
      socketRef.current?.emit('abort-session', sessionId);
  };

  const handleViewText = async (sessionId: string) => {
    setViewingTextSessionId(sessionId);
    setHoroscopeText('Loading...');
    try {
      const res = await fetch(`${SOCKET_URL}/sessions/${sessionId}/horoscope.txt`);
      if (res.ok) {
        const text = await res.text();
        setHoroscopeText(text);
      } else {
        setHoroscopeText('Text not available');
      }
    } catch (e) {
      setHoroscopeText('Failed to load');
    }
  };

  // Split queue into two groups
  const activeGroup = queue
    .filter(s => s.status === 'pending' || s.status === 'generating')
    .sort((a: any, b: any) => a.createdAt - b.createdAt); // oldest first (FIFO)

  const sessionsGroup = queue
    .filter(s => s.status === 'playing' || s.status === 'ready' || s.status === 'completed' || s.status === 'failed')
    .sort((a: any, b: any) => {
      const order: Record<string, number> = { playing: 0, ready: 1, completed: 2, failed: 3 };
      return (order[a.status] ?? 99) - (order[b.status] ?? 99) || b.createdAt - a.createdAt;
    });

  const activeCount = activeGroup.length;
  const readyCount = queue.filter(s => s.status === 'ready' || s.status === 'playing').length;

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-4 font-sans">

      {/* Header */}
      <header className="w-full max-w-md flex justify-between items-center mb-6 bg-slate-800/80 p-4 rounded-xl backdrop-blur-md border border-slate-700/50 shadow-lg sticky top-4 z-50">
         <h1 className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
             Mission Control
         </h1>
         <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${isConnected ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
            <Wifi className="w-3 h-3" />
            {isConnected ? 'Online' : 'Offline'}
         </div>
      </header>

      {/* Tabs */}
      <div className="w-full max-w-md flex gap-2 mb-6 p-1 bg-slate-800 rounded-lg">
          <button
            onClick={() => setActiveTab('new')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-md text-sm font-medium transition-all ${activeTab === 'new' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
              <PlusCircle className="w-4 h-4" /> New Seeker
          </button>
          <button
            onClick={() => setActiveTab('queue')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-md text-sm font-medium transition-all ${activeTab === 'queue' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
              <Layers className="w-4 h-4" /> Queue
              {(activeCount + readyCount) > 0 && <span className="bg-slate-900 text-xs px-1.5 py-0.5 rounded-full">{activeCount + readyCount}</span>}
          </button>
      </div>

      {/* Tab Content */}
      <main className="w-full max-w-md pb-20">

          {/* TAB 1: NEW SESSION */}
          {activeTab === 'new' && (
              <div className="animate-in fade-in slide-in-from-left-4 duration-300">
                  <OperatorForm
                    onSubmit={handleAddToQueue}
                    isLoading={false}
                    capturedPhoto={capturedPhoto}
                    onOpenCamera={handleOpenCamera}
                    onRemovePhoto={handleRemovePhoto}
                  />

                  {lastAddedName && (
                      <div className="mt-4 p-3 bg-emerald-500/20 border border-emerald-500/30 rounded-lg flex items-center justify-center gap-2 text-emerald-300 text-sm animate-bounce">
                          <CheckCircle className="w-4 h-4" />
                          Added <b>{lastAddedName}</b> to queue!
                      </div>
                  )}
              </div>
          )}

          {/* TAB 2: QUEUE */}
          {activeTab === 'queue' && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">

                  {queue.length === 0 && (
                      <div className="text-center py-12 text-slate-500">
                          <Layers className="w-12 h-12 mx-auto mb-3 opacity-20" />
                          <p>Queue is empty.</p>
                      </div>
                  )}

                  {/* ─── SECTION 1: IN PROGRESS ─── */}
                  {activeGroup.length > 0 && (
                    <div>
                      <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Loader2 className="w-3 h-3 animate-spin" /> In Progress
                      </h2>
                      <div className="space-y-3">
                        {activeGroup.map((session: any) => {
                          const elapsed = session.generationStartedAt
                            ? Math.floor((now - session.generationStartedAt) / 1000)
                            : 0;

                          return (
                            <div key={session.id} className="relative p-4 rounded-xl border bg-slate-800 border-indigo-500/30">
                              {/* Status + Step Badge */}
                              <div className="absolute top-3 right-3">
                                {session.status === 'generating' && session.generationStep && (
                                  <span className="flex items-center gap-1.5 text-xs font-bold text-blue-400 uppercase tracking-wider">
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                    Step {session.generationStep}
                                  </span>
                                )}
                                {session.status === 'pending' && (
                                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Queued</span>
                                )}
                              </div>

                              <h3 className="font-bold text-lg text-white pr-20">{session.userDetails.name}</h3>
                              <p className="text-xs text-slate-400 uppercase tracking-wide mt-0.5">{session.userDetails.problem || 'General'}</p>

                              {/* Progress text + elapsed */}
                              {session.status === 'generating' && (
                                <div className="mt-3 flex items-center justify-between">
                                  <p className="text-xs text-blue-300 font-mono truncate flex-1 mr-3">
                                    {session.progress}
                                  </p>
                                  <span className="text-xs text-slate-500 font-mono flex items-center gap-1 shrink-0">
                                    <Timer className="w-3 h-3" />
                                    {fmtTime(elapsed)}
                                  </span>
                                </div>
                              )}

                              {/* Animated progress bar for generating */}
                              {session.status === 'generating' && (
                                <>
                                  <div className="mt-2 w-full h-1 bg-slate-700 rounded-full overflow-hidden">
                                    <div className="h-full bg-blue-500/60 rounded-full animate-pulse" style={{ width: session.generationStep === '1/3' ? '20%' : session.generationStep === '2/3' ? '55%' : '85%' }} />
                                  </div>
                                  <div className="mt-2 flex justify-end">
                                    <button
                                      onClick={() => handleAbort(session.id)}
                                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-white hover:bg-red-600/30 border border-red-500/30 rounded-lg transition-colors"
                                    >
                                      <Ban className="w-3 h-3" /> Abort
                                    </button>
                                  </div>
                                </>
                              )}

                              {session.status === 'pending' && (
                                <div className="mt-3 flex items-center justify-between">
                                  <p className="text-xs text-slate-500 font-mono">Waiting in queue...</p>
                                  <button
                                    onClick={() => handleAbort(session.id)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:text-white hover:bg-red-600/30 border border-red-500/30 rounded-lg transition-colors"
                                  >
                                    <Ban className="w-3 h-3" /> Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* ─── SECTION 2: SESSIONS ─── */}
                  {sessionsGroup.length > 0 && (
                    <div>
                      <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
                        Sessions
                      </h2>
                      <div className="space-y-3">
                        {sessionsGroup.map((session: any) => (
                          <div key={session.id} className={`relative p-4 rounded-xl border ${
                            session.status === 'playing' ? 'bg-indigo-900/40 border-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.2)]' :
                            session.status === 'ready' ? 'bg-amber-900/20 border-amber-500/50' :
                            session.status === 'failed' ? 'bg-red-900/10 border-red-500/30' :
                            'bg-slate-800/50 border-slate-700'
                          }`}>
                            {/* Status Badge */}
                            <div className="absolute top-3 right-3">
                              {session.status === 'playing' && <span className="flex items-center gap-1 text-xs font-bold text-indigo-400 uppercase tracking-wider"><Loader2 className="w-3 h-3 animate-spin" /> Live</span>}
                              {session.status === 'ready' && <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Ready</span>}
                              {session.status === 'completed' && <span className="text-xs font-bold text-emerald-500 uppercase tracking-wider">Done</span>}
                              {session.status === 'failed' && <span className="text-xs font-bold text-red-500 uppercase tracking-wider">Failed</span>}
                            </div>

                            <h3 className="font-bold text-lg text-white pr-16">{session.userDetails.name}</h3>
                            <p className="text-xs text-slate-400 uppercase tracking-wide mt-0.5">{session.userDetails.problem || 'General'}</p>

                            {/* Error */}
                            {session.status === 'failed' && session.error && (
                              <p className="text-xs text-red-400 font-mono mt-2">Error: {session.error}</p>
                            )}

                            {/* Metadata chips */}
                            {session.status !== 'failed' && (
                              <div className="mt-3 flex flex-wrap gap-2">
                                {session.audioDuration > 0 && (
                                  <span className="flex items-center gap-1 text-xs text-slate-400 bg-slate-700/50 px-2 py-1 rounded-md">
                                    <Volume2 className="w-3 h-3" /> {fmtTime(session.audioDuration)}
                                  </span>
                                )}
                                {session.generationDuration > 0 && (
                                  <span className="flex items-center gap-1 text-xs text-slate-400 bg-slate-700/50 px-2 py-1 rounded-md">
                                    <Zap className="w-3 h-3" /> {session.generationDuration}s gen
                                  </span>
                                )}
                                {session.completedAt && (
                                  <span className="flex items-center gap-1 text-xs text-slate-400 bg-slate-700/50 px-2 py-1 rounded-md">
                                    <Clock className="w-3 h-3" /> {fmtRelative(session.completedAt)}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Playback Progress */}
                            {session.status === 'playing' && playbackStatus?.sessionId === session.id && playbackStatus.duration > 0 && (
                              <div className="mt-3">
                                <div className="w-full h-1.5 bg-slate-700 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-indigo-400 rounded-full transition-all duration-300 ease-linear"
                                    style={{ width: `${Math.min((playbackStatus.currentTime / playbackStatus.duration) * 100, 100)}%` }}
                                  />
                                </div>
                                <div className="flex justify-between mt-1.5">
                                  <span className="text-xs text-slate-400 font-mono">{fmtTime(playbackStatus.currentTime)}</span>
                                  <span className="text-xs text-slate-400 font-mono">-{fmtTime(playbackStatus.duration - playbackStatus.currentTime)}</span>
                                </div>
                              </div>
                            )}

                            {/* Controls */}
                            <div className="mt-3 flex items-center justify-between">
                              <div className="text-xs text-slate-500 font-mono">
                                {new Date(session.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                              </div>

                              <div className="flex items-center gap-2">
                                {/* View Text button (for ready/completed/playing sessions) */}
                                {(session.status === 'ready' || session.status === 'completed' || session.status === 'playing') && (
                                  <button
                                    onClick={() => handleViewText(session.id)}
                                    className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                                    title="View Horoscope Text"
                                  >
                                    <FileText className="w-4 h-4" />
                                  </button>
                                )}

                                {session.status === 'ready' && (
                                  <button
                                    onClick={() => handlePlay(session.id)}
                                    className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-black font-bold rounded-lg text-sm transition-colors"
                                  >
                                    <Play className="w-4 h-4 fill-current" /> Play Now
                                  </button>
                                )}

                                {session.status === 'completed' && (
                                  <button
                                    onClick={() => handlePlay(session.id)}
                                    className="flex items-center gap-2 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white font-medium rounded-lg text-sm transition-colors"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" /> Replay
                                  </button>
                                )}

                                {session.status === 'playing' && (
                                  <button
                                    onClick={handleStop}
                                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg text-sm transition-colors"
                                  >
                                    <Square className="w-4 h-4 fill-current" /> Stop
                                  </button>
                                )}

                                {(session.status === 'completed' || session.status === 'failed') && (
                                  <button
                                    onClick={() => handleRemove(session.id)}
                                    className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

              </div>
          )}
      </main>

      {/* Camera Modal */}
      {showCamera && (
        <CameraModal
          latestFrame={latestFrame}
          onCapture={handleCameraCapture}
          onConfirm={handleCameraConfirm}
          onRetake={handleCameraRetake}
          onClose={closeCameraModal}
          capturedPhoto={pendingCapture}
        />
      )}

      {/* Text Viewer Modal */}
      {viewingTextSessionId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
             onClick={() => setViewingTextSessionId(null)}>
          <div className="w-full max-w-2xl bg-slate-800 rounded-2xl border border-slate-700 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
               onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-slate-700 bg-gradient-to-r from-indigo-600 to-purple-600">
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-white" />
                <h3 className="text-lg font-bold text-white">Horoscope Text</h3>
              </div>
              <button
                onClick={() => setViewingTextSessionId(null)}
                className="p-2 hover:bg-white/10 rounded-lg transition-colors text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 max-h-[70vh] overflow-y-auto">
              <div className="prose prose-invert max-w-none">
                <p className="text-base leading-relaxed text-slate-200 whitespace-pre-wrap font-telugu">
                  {horoscopeText}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-700 flex justify-end">
              <button
                onClick={() => setViewingTextSessionId(null)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OperatorView;
