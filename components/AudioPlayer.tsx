import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Volume2, Headphones, Music, VolumeX } from 'lucide-react';

interface AudioPlayerProps {
  audioBuffer: AudioBuffer;
  text: string;
  onReset: () => void;
  isPlayingControlled: boolean; // New: Controlled by parent
  onPlaybackStatusChange: (status: { isPlaying: boolean, currentTime: number, duration: number }) => void; // New: Report status
  audioContext: AudioContext;
}

const AudioPlayer: React.FC<AudioPlayerProps> = ({ audioBuffer, text, onReset, isPlayingControlled, onPlaybackStatusChange, audioContext }) => {
  const [currentPlayState, setCurrentPlayState] = useState(false); // Internal actual play state
  const [progress, setProgress] = useState(0);
  const [ambienceEnabled, setAmbienceEnabled] = useState(true);
  
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const droneGainRef = useRef<GainNode | null>(null);
  const oscillatorsRef = useRef<OscillatorNode[]>([]);
  
  const startTimeRef = useRef<number>(0);
  const pauseTimeRef = useRef<number>(0);
  const animationFrameRef = useRef<number>(0);

  // Keep a ref to the latest callback so the rAF loop never uses a stale closure
  const onStatusChangeRef = useRef(onPlaybackStatusChange);
  useEffect(() => { onStatusChangeRef.current = onPlaybackStatusChange; });

  // --- Helper to report status ---
  const reportStatus = (playing: boolean, time: number) => {
    onStatusChangeRef.current({
      isPlaying: playing,
      currentTime: time,
      duration: audioBuffer.duration,
    });
  };

  // --- Helper to format time ---
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // --- Drone / Ambience Logic ---
  const startDrone = () => {
    if (!ambienceEnabled) return;
    stopDrone();

    const masterGain = audioContext.createGain();
    masterGain.connect(audioContext.destination);
    masterGain.gain.setValueAtTime(0, audioContext.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.15, audioContext.currentTime + 2);
    droneGainRef.current = masterGain;

    const fund = 138.59; 
    const freqs = [fund, fund * 1.5, fund * 2]; 

    const oscs: OscillatorNode[] = [];

    freqs.forEach((f, i) => {
      const osc = audioContext.createOscillator();
      const oscGain = audioContext.createGain();
      
      osc.type = i === 1 ? 'sine' : 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = (Math.random() * 4) - 2; 

      oscGain.gain.value = i === 0 ? 0.6 : 0.3; 
      if (i === 1) oscGain.gain.value = 0.2; 

      const filter = audioContext.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 200 + (i * 100);

      osc.connect(filter);
      filter.connect(oscGain);
      oscGain.connect(masterGain);
      
      osc.start();
      oscs.push(osc);
    });

    const lfo = audioContext.createOscillator();
    const lfoGain = audioContext.createGain();
    lfo.frequency.value = 0.1;
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain);
    lfoGain.connect(masterGain.gain);
    lfo.start();
    oscs.push(lfo);

    oscillatorsRef.current = oscs;
  };

  const stopDrone = (fadeOutDuration = 2) => {
    if (droneGainRef.current) {
      try {
        droneGainRef.current.gain.cancelScheduledValues(audioContext.currentTime);
        droneGainRef.current.gain.setValueAtTime(droneGainRef.current.gain.value, audioContext.currentTime);
        droneGainRef.current.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + fadeOutDuration);
        
        const oldOscs = [...oscillatorsRef.current];
        setTimeout(() => {
          oldOscs.forEach(o => {
            try { o.stop(); o.disconnect(); } catch(e){}
          });
        }, fadeOutDuration * 1000 + 100);
      } catch (e) {
        console.error("Error stopping drone", e);
      }
    }
    oscillatorsRef.current = [];
    droneGainRef.current = null;
  };

  // --- Main Audio Logic ---

  const updateProgress = () => {
    if (!sourceRef.current) return;

    const elapsed = audioContext.currentTime - startTimeRef.current;
    if (elapsed >= audioBuffer.duration) return; // source.onended handles completion

    const p = Math.min((elapsed / audioBuffer.duration) * 100, 100);
    setProgress(p);
    reportStatus(true, elapsed);

    animationFrameRef.current = requestAnimationFrame(updateProgress);
  };

  const handlePlaybackEnd = () => {
    setCurrentPlayState(false);
    pauseTimeRef.current = 0;
    setProgress(100);
    stopDrone(3);
    reportStatus(false, audioBuffer.duration);
  };

  const playAudio = async (offsetTime = pauseTimeRef.current) => {
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch(e){}
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    startDrone();

    const source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContext.destination);
    
    const safeOffset = Math.min(Math.max(0, offsetTime), audioBuffer.duration);
    
    source.start(0, safeOffset);
    sourceRef.current = source;

    // Detect natural playback end (fires even in background tabs, unlike rAF)
    source.onended = () => {
      // Only handle natural end — not manual stop/seek (where sourceRef is already cleared)
      if (sourceRef.current === source) {
        handlePlaybackEnd();
      }
    };

    startTimeRef.current = audioContext.currentTime - safeOffset;
    pauseTimeRef.current = safeOffset;
    
    setCurrentPlayState(true);
    reportStatus(true, safeOffset);

    cancelAnimationFrame(animationFrameRef.current);
    animationFrameRef.current = requestAnimationFrame(updateProgress);
  };

  const stopAudio = () => {
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch (e) {}
      sourceRef.current = null;
    }
    stopDrone(0.5);
    
    if (currentPlayState) {
        pauseTimeRef.current = audioContext.currentTime - startTimeRef.current;
    }
    
    setCurrentPlayState(false);
    reportStatus(false, pauseTimeRef.current);
    cancelAnimationFrame(animationFrameRef.current);
  };

  // Effect to synchronize with external control
  useEffect(() => {
    if (isPlayingControlled && !currentPlayState) {
      playAudio();
    } else if (!isPlayingControlled && currentPlayState) {
      stopAudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayingControlled]);

  // Initial play on mount
  useEffect(() => {
    if (isPlayingControlled) {
        playAudio(0);
    } else {
        stopAudio(); // Ensure it's stopped if initially not playing
    }
    return () => {
      if (sourceRef.current) {
        try { sourceRef.current.stop(); } catch(e){}
      }
      stopDrone(0);
      cancelAnimationFrame(animationFrameRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run on mount and unmount


  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const seekValue = parseFloat(e.target.value);
    const newTime = (seekValue / 100) * audioBuffer.duration;
    
    setProgress(seekValue);
    pauseTimeRef.current = newTime;
    startTimeRef.current = audioContext.currentTime - newTime;
    reportStatus(currentPlayState, newTime);

    if (currentPlayState) {
        if (sourceRef.current) {
            try { sourceRef.current.stop(); } catch(e){}
            sourceRef.current.disconnect();
            sourceRef.current = null;
        }
        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContext.destination);
        source.start(0, newTime);
        sourceRef.current = source;
    }
  };

  const toggleAmbience = () => {
    if (ambienceEnabled) {
        if (currentPlayState) stopDrone(0.5);
        setAmbienceEnabled(false);
    } else {
        setAmbienceEnabled(true);
        if (currentPlayState) startDrone(); 
    }
  };

  const [isContextSuspended, setIsContextSuspended] = useState(audioContext.state === 'suspended');

  // Monitor Context State
  useEffect(() => {
      const interval = setInterval(() => {
          setIsContextSuspended(audioContext.state === 'suspended');
      }, 1000);
      return () => clearInterval(interval);
  }, [audioContext]);

  const handleResumeContext = async () => {
      await audioContext.resume();
      setIsContextSuspended(false);
      // Auto-play if we were supposed to be playing
      if (isPlayingControlled) playAudio();
  };

  const currentTime = (progress / 100) * audioBuffer.duration;

  return (
    <div className="w-full max-w-2xl mx-auto space-y-8">
      
      {/* Visualizer / Status Area */}
      <div className="relative bg-black/40 backdrop-blur-xl border border-white/10 rounded-3xl p-8 flex flex-col items-center justify-center min-h-[300px] overflow-hidden group">
        
        {/* SUSPENDED STATE OVERLAY */}
        {isContextSuspended && (
            <div className="absolute inset-0 z-50 bg-black/80 flex items-center justify-center">
                <button 
                    onClick={handleResumeContext}
                    className="px-8 py-4 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-full animate-bounce shadow-[0_0_30px_rgba(245,158,11,0.6)]"
                >
                    CLICK TO START AUDIO
                </button>
            </div>
        )}

        {/* Animated Background Glow */}
        <div className={`absolute inset-0 bg-gradient-to-t from-purple-900/50 to-transparent transition-opacity duration-1000 ${currentPlayState ? 'opacity-100' : 'opacity-30'}`}></div>
        
        {/* Central Icon */}
        <div className="relative z-10 flex flex-col items-center gap-6">
           <div className={`p-6 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 shadow-[0_0_50px_rgba(139,92,246,0.3)] transition-all duration-700 ${currentPlayState ? 'scale-110 shadow-[0_0_80px_rgba(139,92,246,0.6)] animate-pulse' : ''}`}>
             <Headphones className="w-16 h-16 text-white" />
           </div>
           
           <div className="text-center space-y-2">
             <h3 className="text-2xl font-bold text-white tracking-wide">
               {currentPlayState ? 'Playing Horoscope...' : 'Ready to Listen'}
             </h3>
             <p className="text-indigo-200 text-sm">
               Please ensure the devotee has earphones plugged in.
             </p>
           </div>
        </div>

        {/* Fake Waveform Bars */}
        <div className="absolute bottom-0 left-0 right-0 h-32 flex items-end justify-center gap-1 opacity-20 pointer-events-none">
           {Array.from({ length: 40 }).map((_, i) => (
             <div 
                key={i} 
                className={`w-2 bg-indigo-400 rounded-t-full transition-all duration-300 ease-in-out`}
                style={{
                  height: currentPlayState ? `${Math.random() * 100}%` : '10%',
                  animation: currentPlayState ? `bounce 1s infinite ${i * 0.05}s` : 'none'
                }}
             ></div>
           ))}
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
        
        {/* Scrubber */}
        <div className="mb-6 relative w-full">
          <input 
            type="range" 
            min="0" 
            max="100" 
            step="0.1"
            value={progress}
            onChange={handleSeek}
            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer focus:outline-none 
              [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 
              [&::-webkit-slider-thumb]:bg-amber-500 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(245,158,11,0.5)]
              [&::-webkit-slider-thumb]:transition-all [&::-webkit-slider-thumb]:hover:scale-125
              [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:bg-amber-500 [&::-moz-range-thumb]:border-none [&::-moz-range-thumb]:rounded-full"
            style={{
              background: `linear-gradient(to right, #f59e0b ${progress}%, #334155 ${progress}%)`
            }}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="text-xs text-slate-400 font-mono w-16">
             {formatTime(currentTime)}
          </div>

          <div className="flex items-center gap-6">
            <button 
              onClick={onReset}
              className="p-3 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-all"
              title="Reset / New User"
            >
              <RotateCcw className="w-6 h-6" />
            </button>

            <button
              onClick={() => currentPlayState ? stopAudio() : playAudio()}
              className="p-6 rounded-full bg-white text-indigo-900 hover:bg-indigo-50 hover:scale-105 active:scale-95 transition-all shadow-lg shadow-indigo-900/20"
            >
              {currentPlayState ? <Pause className="w-8 h-8 fill-current" /> : <Play className="w-8 h-8 fill-current ml-1" />}
            </button>

            {/* Ambience Toggle */}
            <button 
               onClick={toggleAmbience}
               className={`p-3 rounded-full transition-all ${ambienceEnabled ? 'text-amber-400 bg-amber-400/10' : 'text-slate-500'}`}
               title="Toggle Background Ambience"
            >
               {ambienceEnabled ? <Music className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
            </button>
          </div>
          
          <div className="text-xs text-slate-400 font-mono w-16 text-right">
            {formatTime(audioBuffer.duration)}
          </div>
        </div>
      </div>

      {/* Telugu Text Preview (Optional / Collapsible) */}
      <div className="bg-white/5 border border-white/10 rounded-xl p-6">
         <h4 className="text-xs font-uppercase tracking-wider text-slate-400 mb-4">TELUGU TRANSCRIPT</h4>
         <p className="font-telugu text-lg leading-relaxed text-indigo-100 text-center">
           {text}
         </p>
      </div>
    </div>
  );
};

export default AudioPlayer;