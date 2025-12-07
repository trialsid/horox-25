import React, { useState, useRef, useEffect } from 'react';
import { AppState, UserDetails } from './types';
import OperatorForm from './components/OperatorForm';
import AudioPlayer from './components/AudioPlayer';
import { generateHoroscopeText, generateHoroscopeAudio, generateProphecyImage } from './services/geminiService';
import { Loader2, Stars, Timer, ImageIcon } from 'lucide-react';

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.INPUT);
  const [userDetails, setUserDetails] = useState<UserDetails | null>(null);
  const [horoscopeText, setHoroscopeText] = useState<string>('');
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [prophecyImageUrl, setProphecyImageUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  
  // Timer state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [processingStart, setProcessingStart] = useState<number | null>(null);
  const [finalGenerationTime, setFinalGenerationTime] = useState<number | null>(null);

  // AudioContext must be created lazily or after user gesture in some browsers,
  // but creating it in state or ref is fine. We will resume it on play.
  const audioContextRef = useRef<AudioContext | null>(null);

  const getAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioContextRef.current;
  };

  // Timer Effect
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    
    // Capture start time in local scope to avoid TS closure null checks
    const start = processingStart;

    if ((appState === AppState.GENERATING_TEXT || appState === AppState.GENERATING_AUDIO) && start) {
      interval = setInterval(() => {
        setElapsedTime((Date.now() - start) / 1000);
      }, 50); // Higher refresh rate for smoother decimals
    }
    return () => clearInterval(interval);
  }, [appState, processingStart]);

  const handleFormSubmit = async (details: UserDetails) => {
    // CRITICAL: Initialize and resume AudioContext immediately upon user gesture (button click).
    // This ensures browsers allow autoplay later when the async generation finishes.
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (e) {
        console.warn("Could not resume audio context", e);
      }
    }

    setUserDetails(details);
    setAppState(AppState.GENERATING_TEXT);
    setProphecyImageUrl(null); // Reset image
    
    const startTime = Date.now();
    setProcessingStart(startTime);
    setElapsedTime(0);
    setFinalGenerationTime(null);
    setErrorMsg('');

    try {
      // Step 1: Generate Text
      const textPromise = generateHoroscopeText(details);
      
      // Step 2: Trigger Image Generation in Parallel (Independent of text)
      // We don't await this immediately, we let it run in background
      const imagePromise = generateProphecyImage(details).catch(e => {
        console.error("Image generation failed silently", e);
        return null;
      });

      const text = await textPromise;
      setHoroscopeText(text);
      setAppState(AppState.GENERATING_AUDIO);

      // Step 3: Generate Audio (Depends on text)
      // ctx is already initialized above
      const audioPromise = generateHoroscopeAudio(text, details.gender, ctx);
      
      // Wait for Audio to finish (Critical path for Play state)
      const buffer = await audioPromise;
      setAudioBuffer(buffer);
      
      // Calculate final time (mainly for audio/text readiness)
      const endTime = Date.now();
      setFinalGenerationTime((endTime - startTime) / 1000);

      // We resolve the image promise now to update UI, but even if it's not ready, we can proceed to play
      // and let the image pop in when ready.
      imagePromise.then(url => {
        if (url) setProphecyImageUrl(url);
      });

      setAppState(AppState.PLAYING);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Failed to contact the celestial spirits.");
      setAppState(AppState.ERROR);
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
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-[#1a103d] to-black flex flex-col items-center p-4 md:p-8 relative overflow-hidden">
      
      {/* Background Ambience */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-purple-900/20 rounded-full blur-[120px]"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-900/20 rounded-full blur-[120px]"></div>
      </div>

      {/* Header */}
      <header className="relative z-10 w-full max-w-5xl flex justify-between items-center mb-8 md:mb-12">
        <div className="flex items-center gap-3">
          <div className="bg-white/10 p-2 rounded-lg backdrop-blur-sm border border-white/10">
            <Stars className="text-amber-400 w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">Divya Drishti</h1>
            <p className="text-xs text-indigo-300 font-medium tracking-widest uppercase">Kiosk v1.0</p>
          </div>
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
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 w-full max-w-6xl flex-1 flex flex-col items-center justify-center">
        
        {appState === AppState.INPUT && (
          <div className="w-full animate-in fade-in slide-in-from-bottom-8 duration-700 max-w-lg">
            <OperatorForm onSubmit={handleFormSubmit} isLoading={false} />
          </div>
        )}

        {(appState === AppState.GENERATING_TEXT || appState === AppState.GENERATING_AUDIO) && (
           <div className="flex flex-col items-center justify-center space-y-8 animate-in fade-in duration-500">
             <div className="relative">
               <div className="absolute inset-0 bg-amber-500 blur-xl opacity-20 animate-pulse"></div>
               <Loader2 className="w-20 h-20 text-amber-500 animate-spin relative z-10" />
             </div>
             <div className="text-center space-y-2">
               <h2 className="text-3xl font-bold text-white tracking-tight">
                 {appState === AppState.GENERATING_TEXT ? 'Consulting the Stars...' : 'Synthesizing Voice...'}
               </h2>
               <p className="text-indigo-200 text-lg">
                 {appState === AppState.GENERATING_TEXT 
                   ? 'Analyzing birth chart alignment' 
                   : 'Converting Telugu predictions to speech'}
               </p>
             </div>
             
             {/* Timer Display */}
             <div className="mt-8 flex items-center gap-3 text-indigo-300 bg-black/40 px-6 py-3 rounded-full border border-indigo-500/30 shadow-xl backdrop-blur-md">
               <Timer className="w-5 h-5 animate-pulse text-amber-400" />
               <span className="font-mono text-xl text-white font-bold min-w-[3ch] text-center">
                 {elapsedTime.toFixed(2)}s
               </span>
             </div>
           </div>
        )}

        {appState === AppState.ERROR && (
          <div className="text-center space-y-6 bg-red-500/10 p-8 rounded-2xl border border-red-500/20 max-w-md">
             <h2 className="text-xl font-bold text-red-400">Connection Interrupted</h2>
             <p className="text-red-200">{errorMsg}</p>
             <button 
               onClick={handleReset}
               className="px-6 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors"
             >
               Try Again
             </button>
          </div>
        )}

        {(appState === AppState.READY_TO_PLAY || appState === AppState.PLAYING) && audioBuffer && (
          <div className="w-full flex flex-col md:flex-row items-start justify-center gap-8 animate-in zoom-in-95 duration-500">
             
             {/* PROPHECY IMAGE CARD */}
             <div className="w-full md:w-1/3 flex flex-col gap-4">
                <div className="relative aspect-square w-full rounded-2xl overflow-hidden border border-white/20 bg-black/40 shadow-2xl group">
                  {prophecyImageUrl ? (
                    <img 
                      src={prophecyImageUrl} 
                      alt="Prophecy Vision" 
                      className="w-full h-full object-cover transition-transform duration-1000 hover:scale-110 animate-in fade-in duration-1000"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-indigo-300/50">
                      <ImageIcon className="w-12 h-12 mb-2 animate-pulse" />
                      <span className="text-xs uppercase tracking-widest">Manifesting Vision...</span>
                    </div>
                  )}
                  
                  {/* Overlay Text */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent flex flex-col justify-end p-6">
                    <h3 className="text-white font-bold text-xl leading-tight">
                      {userDetails?.name !== 'Guest' ? userDetails?.name : 'The Seeker'}
                    </h3>
                    <p className="text-indigo-300 text-sm mt-1">{userDetails?.profession || 'Devotee'}</p>
                  </div>
                </div>
                
                <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-center">
                   <p className="text-xs text-indigo-200 font-medium uppercase tracking-widest mb-1">Kala Gnanam</p>
                   <p className="text-sm text-slate-400">"Visualize this form while listening to the voice of Rudranna."</p>
                </div>
             </div>

             {/* AUDIO PLAYER */}
             <div className="w-full md:w-2/3">
                <AudioPlayer 
                  audioBuffer={audioBuffer} 
                  text={horoscopeText} 
                  onReset={handleReset} 
                  onComplete={handleReset}
                  audioContext={getAudioContext()}
                />
             </div>
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full text-center py-6 text-indigo-400/40 text-sm mt-auto">
        &copy; {new Date().getFullYear()} Vedic Tech Solutions. All calculations provided by Gemini AI.
      </footer>

      {/* CSS Animation for bouncing bars */}
      <style>{`
        @keyframes bounce {
          0%, 100% { transform: scaleY(0.1); }
          50% { transform: scaleY(1); }
        }
      `}</style>
    </div>
  );
};

export default App;