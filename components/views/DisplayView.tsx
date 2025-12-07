import React, { useState, useRef, useEffect } from 'react';
import { io } from 'socket.io-client';
import { AppState, UserDetails } from '../../types';
import AudioPlayer from '../AudioPlayer';
import { generateHoroscopeText, generateHoroscopeAudio, generateProphecyImage } from '../../services/geminiService';
import { Loader2, Stars, Timer, ImageIcon, Wifi, Music, Headphones } from 'lucide-react';

// Connect to the server. 
const SOCKET_URL = `http://${window.location.hostname}:3000`; 

// Custom Error for timeouts
class TimeoutError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "TimeoutError";
    }
}

// Helper to add a timeout to a promise
function withTimeout<T>(promise: Promise<T>, ms: number, errorMessage?: string): Promise<T> {
    // Create a promise that rejects in <ms> milliseconds
    const timeout = new Promise<T>((_, reject) => {
        const id = setTimeout(() => {
            clearTimeout(id);
            reject(new TimeoutError(errorMessage || `Operation timed out after ${ms / 1000} seconds`));
        }, ms);
    });

    // Returns a race between our timeout and the passed in promise
    return Promise.race([
        promise, 
        timeout
    ]);
}

const DisplayView: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.INPUT);
  const [userDetails, setUserDetails] = useState<UserDetails | null>(null);
  const [horoscopeText, setHoroscopeText] = useState<string>('');
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [prophecyImageUrl, setProphecyImageUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isConnected, setIsConnected] = useState(false);
  const [isAudioPlayingControlled, setIsAudioPlayingControlled] = useState(false); 
  
  const [elapsedTime, setElapsedTime] = useState(0);
  const [processingStart, setProcessingStart] = useState<number | null>(null);
  const [finalGenerationTime, setFinalGenerationTime] = useState<number | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const socketRef = useRef<any>(null); 

  // We need a ref to access the current appState inside the socket listener closure
  // without adding it to the dependency array.
  const appStateRef = useRef(appState);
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
    if (socketRef.current) {
      socketRef.current.emit('display-audio-status', status);
    }

    if (!status.isPlaying && status.currentTime >= status.duration) {
      setTimeout(() => {
        if (appStateRef.current === AppState.PLAYING) { 
            handleReset();
        }
      }, 2000);
    }
  };

  const handleReset = () => {
    setAppState(AppState.INPUT);
    setUserDetails(null);
    setHoroscopeText('');
    setAudioBuffer(null);
    setProphecyImageUrl(null);
    setProcessingStart(null);
    setElapsedTime(0);
    setFinalGenerationTime(null);
    setIsAudioPlayingControlled(false); 
    
    if (socketRef.current) {
        socketRef.current.emit('display-session-status', 'session-complete');
    }
  };

  useEffect(() => {
    const socket = io(SOCKET_URL);
    socketRef.current = socket; 

    socket.on('connect', () => {
      console.log('Display connected to server');
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Display disconnected from server');
      setIsConnected(false);
    });

    // New: Handle Session Sync on Connect/Reconnect
    socket.on('session-sync', (session: any) => {
        console.log('Display Session Sync:', session);
        // If the server thinks we are generating or playing, but we are in INPUT state (e.g. refresh),
        // we might want to recover. For now, we mainly use this to ensure we don't overwrite a running session.
        // Recovery logic for complex audio state is hard, so we stick to input/reset handling.
    });

    socket.on('generate-horoscope', (data: UserDetails) => {
      console.log('Display received generation request', data);
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'form-data-received', data.name);
      }
      handleFormSubmit(data);
    });

    socket.on('operator-audio-control', (command: 'play' | 'pause' | 'reset') => {
        console.log('Display received audio control command:', command);
        
        // Use ref to check current state safely
        const current = appStateRef.current;

        if (current === AppState.PLAYING || current === AppState.READY_TO_PLAY) {
            if (command === 'play') {
                setIsAudioPlayingControlled(true);
            } else if (command === 'pause') {
                setIsAudioPlayingControlled(false);
            } else if (command === 'reset') {
                handleReset();
            }
        } else if (command === 'reset') { 
            handleReset();
        }
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Empty dependency array = Runs once on mount!

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = processingStart;

    if ((appState === AppState.GENERATING_TEXT || appState === AppState.GENERATING_AUDIO) && start) {
      interval = setInterval(() => {
        setElapsedTime((Date.now() - start) / 1000);
      }, 50);
    }
    return () => clearInterval(interval);
  }, [appState, processingStart]);

  const handleFormSubmit = async (details: UserDetails) => {
    setUserDetails(details);
    setAppState(AppState.GENERATING_TEXT);
    setProphecyImageUrl(null); 
    setProcessingStart(Date.now()); 
    setElapsedTime(0);
    setFinalGenerationTime(null);
    setErrorMsg('');
    setIsAudioPlayingControlled(false); 
    
    if (socketRef.current) {
        socketRef.current.emit('display-session-status', 'generating-text', details.name);
    }

    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (e) {
        console.warn("Could not resume audio context", e);
      }
    }

    const startTime = Date.now();

    try {
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'gemini-text-request-sent', details.name);
      }
      const textPromise = withTimeout(generateHoroscopeText(details), 60000, "Text generation timed out"); // 60s timeout
      
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'gemini-image-request-sent', details.name);
      }
      const imagePromise = withTimeout(generateProphecyImage(details), 45000, "Image generation timed out").catch(e => {
        console.error("Image generation failed silently", e);
        return null;
      }); // 45s timeout

      const text = await textPromise;
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'gemini-text-response-received', details.name);
      }
      setHoroscopeText(text);
      setAppState(AppState.GENERATING_AUDIO); 
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'generating-audio', details.name);
      }

      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'gemini-audio-request-sent', details.name);
      }
      const audioPromise = withTimeout(generateHoroscopeAudio(text, details.gender, ctx), 200000, "Audio generation timed out"); // 200s timeout
      
      const buffer = await audioPromise;
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'gemini-audio-response-received', details.name);
      }
      setAudioBuffer(buffer);
      
      const endTime = Date.now();
      setFinalGenerationTime((endTime - startTime) / 1000);

      imagePromise.then(url => {
        if (url) {
            setProphecyImageUrl(url);
            if (socketRef.current) {
                socketRef.current.emit('display-session-status', 'gemini-image-response-received', details.name);
            }
        }
      });

      setAppState(AppState.PLAYING); 
      setIsAudioPlayingControlled(true); 
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'playing', details.name);
      }

    } catch (err: any) {
      console.error(err);
      let errorMessage = "Failed to contact the celestial spirits.";
      if (err instanceof TimeoutError) {
          errorMessage = err.message + ". Please try again.";
      } else if (err.message) {
          errorMessage = err.message;
      }
      setErrorMsg(errorMessage);
      setAppState(AppState.ERROR);
      setIsAudioPlayingControlled(false); 
      if (socketRef.current) {
          socketRef.current.emit('display-session-status', 'error', errorMessage);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-[#1a103d] to-black flex flex-col items-center p-4 md:p-8 relative overflow-hidden">
      
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-purple-900/20 rounded-full blur-[120px] animate-pulse"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-900/20 rounded-full blur-[120px] animate-pulse"></div>
      </div>

      <header className="relative z-10 w-full max-w-5xl flex justify-between items-center mb-8 md:mb-12">
        <div className="flex items-center gap-3">
          <div className="bg-white/10 p-2 rounded-lg backdrop-blur-sm border border-white/10 shadow-lg shadow-purple-500/20">
            <Stars className="text-amber-400 w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Divya Drishti</h1>
            <p className="text-xs text-indigo-300 font-medium tracking-widest uppercase">Kiosk Display</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
            <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${isConnected ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
                <Wifi className="w-3 h-3" />
                {isConnected ? 'Connected' : 'Disconnected'}
            </div>

            {userDetails && appState !== AppState.INPUT && (
            <div className="hidden md:block text-right">
                <div className="text-sm text-indigo-200">Current Session</div>
                <div className="font-semibold text-white">{userDetails.name}</div>
                {finalGenerationTime && (
                <div className="text-xs text-emerald-400 font-mono mt-1 animate-in fade-in">
                    Gen Time: {finalGenerationTime.toFixed(2)}s
                </div>
                )}
            </div>
            )}
        </div>
      </header>

      <main className="relative z-10 w-full max-w-6xl flex-1 flex flex-col items-center justify-center">
        
        {appState === AppState.INPUT && (
          <div className="w-full animate-in fade-in slide-in-from-bottom-8 duration-700 max-w-lg text-center p-8 bg-white/5 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl">
            <div className="flex justify-center mb-6">
                <div className="w-32 h-32 rounded-full bg-indigo-500/20 flex items-center justify-center animate-[pulse_3s_ease-in-out_infinite] shadow-[0_0_30px_rgba(99,102,241,0.3)]">
                    <Stars className="w-16 h-16 text-indigo-300" />
                </div>
            </div>
            <h2 className="text-4xl font-bold text-white mb-3 tracking-tight">Awaiting Seeker</h2>
            <p className="text-xl text-indigo-200/80">
              The stars are aligning... <br/>
              <span className="text-sm text-indigo-400 mt-2 block">Please provide details via the Operator Console.</span>
            </p>
          </div>
        )}

        {(appState === AppState.GENERATING_TEXT || appState === AppState.GENERATING_AUDIO) && (
           <div className="flex flex-col items-center justify-center space-y-10 animate-in fade-in duration-500 w-full">
             <div className="relative">
               {/* Glowing Background Ring */}
               <div className="absolute inset-0 bg-amber-500 blur-2xl opacity-20 animate-pulse scale-150"></div>
               
               {/* Center Loader */}
               <div className="relative z-10 bg-black/40 p-8 rounded-full border border-amber-500/30 backdrop-blur-xl shadow-[0_0_50px_rgba(245,158,11,0.2)]">
                  <Loader2 className="w-24 h-24 text-amber-500 animate-[spin_3s_linear_infinite]" />
               </div>
             </div>
             
             <div className="text-center space-y-4 max-w-2xl">
               <h2 className="text-4xl md:text-5xl font-bold text-white tracking-tight animate-pulse">
                 {appState === AppState.GENERATING_TEXT ? 'Consulting the Stars...' : 'Synthesizing Voice...'}
               </h2>
               <p className="text-indigo-200 text-xl font-light tracking-wide">
                 {appState === AppState.GENERATING_TEXT 
                   ? `Analyzing birth chart alignment for ${userDetails?.name}...` 
                   : 'Converting divine predictions to speech...'}
               </p>
             </div>
             
             <div className="mt-8 flex items-center gap-4 text-indigo-300 bg-black/40 px-8 py-4 rounded-full border border-indigo-500/30 shadow-2xl backdrop-blur-md">
               <Timer className="w-6 h-6 animate-pulse text-amber-400" />
               <span className="font-mono text-2xl text-white font-bold min-w-[4ch] text-center">
                 {elapsedTime.toFixed(2)}s
               </span>
             </div>
           </div>
        )}

        {appState === AppState.ERROR && (
          <div className="text-center space-y-6 bg-red-500/10 p-10 rounded-3xl border border-red-500/20 max-w-lg shadow-2xl backdrop-blur-xl">
             <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <Wifi className="w-8 h-8 text-red-400" />
             </div>
             <h2 className="text-2xl font-bold text-red-400">Connection Interrupted</h2>
             <p className="text-red-200 text-lg">{errorMsg}</p>
             <button 
               onClick={handleReset}
               className="px-8 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl transition-colors font-semibold shadow-lg hover:shadow-red-500/25"
             >
               Reset Display
             </button>
          </div>
        )}

        {(appState === AppState.READY_TO_PLAY || appState === AppState.PLAYING) && audioBuffer && (
          <div className="w-full flex flex-col md:flex-row items-center justify-center gap-12 animate-in zoom-in-95 duration-700">
             
             {/* LEFT SIDE: PROPHECY IMAGE */}
             <div className="w-full md:w-[400px] flex flex-col gap-6 perspective-1000">
                <div className="relative aspect-square w-full rounded-3xl overflow-hidden border border-white/20 bg-black/40 shadow-[0_20px_50px_rgba(0,0,0,0.5)] group transform hover:rotate-y-2 transition-transform duration-500">
                  {prophecyImageUrl ? (
                    <img 
                      src={prophecyImageUrl} 
                      alt="Prophecy Vision" 
                      className="w-full h-full object-cover transition-transform duration-[2000ms] hover:scale-110 animate-in fade-in duration-1000"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-indigo-300/50 bg-slate-900/50">
                      <ImageIcon className="w-16 h-16 mb-4 animate-pulse opacity-50" />
                      <span className="text-sm uppercase tracking-widest font-medium">Manifesting Vision...</span>
                    </div>
                  )}
                  
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent flex flex-col justify-end p-8">
                    <h3 className="text-white font-bold text-3xl leading-tight mb-1">
                      {userDetails?.name !== 'Guest' ? userDetails?.name : 'The Seeker'}
                    </h3>
                    <p className="text-amber-400/80 text-sm font-medium tracking-wider uppercase">{userDetails?.profession || 'Devotee'}</p>
                  </div>
                </div>
                
                <div className="bg-white/5 border border-white/10 rounded-2xl p-6 text-center backdrop-blur-md">
                   <p className="text-xs text-indigo-300 font-bold uppercase tracking-[0.2em] mb-2">Kala Gnanam</p>
                   <p className="text-slate-300 italic font-light">"Visualize this form while listening to the voice of Rudranna."</p>
                </div>
             </div>

             {/* RIGHT SIDE: AUDIO PLAYER & VISUALIZER */}
             <div className="w-full md:w-1/2 flex flex-col items-center">
                
                {/* Glowing Headphones Icon */}
                <div className="mb-10 relative group cursor-pointer" onClick={() => {
                   // Optional: Click to replay logic if needed, or just visual
                }}>
                   <div className="absolute inset-0 bg-indigo-500 blur-[60px] opacity-40 group-hover:opacity-60 transition-opacity duration-500 animate-pulse"></div>
                   <div className="relative z-10 bg-black/40 p-10 rounded-full border border-indigo-500/50 backdrop-blur-xl shadow-[0_0_60px_rgba(99,102,241,0.3)] group-hover:scale-105 transition-transform duration-300">
                      <Headphones className="w-20 h-20 text-indigo-400 group-hover:text-white transition-colors duration-300" />
                   </div>
                   {/* Orbiting particles (simulated with dots) */}
                   <div className="absolute -top-4 left-1/2 w-2 h-2 bg-amber-400 rounded-full shadow-[0_0_10px_#fbbf24] animate-[spin_4s_linear_infinite_reverse] origin-[0_60px]"></div>
                </div>

                <div className="w-full bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur-md shadow-2xl relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-500"></div>
                    
                    <div className="flex items-center gap-4 mb-6">
                        <Music className="w-6 h-6 text-purple-400" />
                        <h3 className="text-xl font-semibold text-white">Audio Prediction</h3>
                    </div>

                    <AudioPlayer 
                      audioBuffer={audioBuffer} 
                      text={horoscopeText} 
                      onReset={handleReset} 
                      isPlayingControlled={isAudioPlayingControlled} 
                      onPlaybackStatusChange={handlePlaybackStatusChange} 
                      audioContext={getAudioContext()}
                    />
                </div>
             </div>
          </div>
        )}

      </main>

      <footer className="relative z-10 w-full text-center py-6 text-indigo-400/40 text-sm mt-auto">
        &copy; {new Date().getFullYear()} Vedic Tech Solutions. All calculations provided by Gemini AI.
      </footer>

      <style>{`
        @keyframes bounce {
          0%, 100% { transform: scaleY(0.1); }
          50% { transform: scaleY(1); }
        }
      `}</style>
    </div>
  );
};

export default DisplayView;