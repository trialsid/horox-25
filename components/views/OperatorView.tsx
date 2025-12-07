import React, { useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { UserDetails } from '../../types';
import OperatorForm from '../OperatorForm';
import { Wifi, Stars, Play, Pause, RotateCcw, Volume2, AlertTriangle, X } from 'lucide-react';

const SOCKET_URL = `http://${window.location.hostname}:3000`;

const OperatorView: React.FC = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState<string | null>(null);
  const [isDisplayPlaying, setIsDisplayPlaying] = useState(false); 
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null); // New error state

  const socketRef = useRef<any>(null);

  useEffect(() => {
    socketRef.current = io(SOCKET_URL);
    const socket = socketRef.current;

    socket.on('connect', () => {
      console.log('Connected to server as Operator');
      setIsConnected(true);
      setErrorMsg(null);
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from server');
      setIsConnected(false);
      setIsDisplayPlaying(false);
      setErrorMsg("Disconnected from server");
    });

    // New: Handle Session Sync (Server Source of Truth)
    socket.on('session-sync', (session: any) => {
        console.log('Session Sync:', session);
        
        // Sync User
        if (session.userDetails) {
            setLastSubmitted(session.userDetails.name);
        } else if (session.status === 'idle') {
            // Optional: clear last submitted on idle? Maybe keep it for history.
        }

        // Sync Audio State
        if (session.audioProgress) {
            setIsDisplayPlaying(session.audioProgress.isPlaying);
            setAudioCurrentTime(session.audioProgress.currentTime);
            setAudioDuration(session.audioProgress.duration);
        } else {
            setIsDisplayPlaying(false);
            setAudioCurrentTime(0);
            setAudioDuration(0);
        }

        // Sync Status Flags
        if (session.status === 'playing') {
            setIsDisplayPlaying(true);
        } else if (session.status === 'error') {
            setErrorMsg("The session encountered an error. Please reset.");
        }
    });

    socket.on('display-audio-status', (status: { isPlaying: boolean, currentTime: number, duration: number }) => {
      setIsDisplayPlaying(status.isPlaying);
      setAudioCurrentTime(status.currentTime);
      setAudioDuration(status.duration);
    });

    socket.on('display-session-status', (status: string, message?: string) => {
        if (status === 'error') {
            setErrorMsg(message || "Unknown error occurred on Display");
        } else if (status === 'form-data-received') {
            setErrorMsg(null); 
        } else if (status === 'session-complete') {
            setErrorMsg(null);
            setIsDisplayPlaying(false);
        }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const handleFormSubmit = async (details: UserDetails) => {
    if (socketRef.current && isConnected) {
        setErrorMsg(null); // Clear previous errors
        console.log("Operator sending data to display:", details);
        socketRef.current.emit('submit-horoscope-request', details);
        setLastSubmitted(details.name);
    } else {
        alert("Not connected to Display Server. Please ensure the server is running and your network is connected.");
    }
  };

  const sendAudioControl = (command: 'play' | 'pause' | 'reset') => {
      if (socketRef.current && isConnected) {
          console.log("Operator sending audio control:", command);
          socketRef.current.emit('operator-audio-control', command);
          if (command === 'reset') {
            setErrorMsg(null);
          }
      } else {
          alert("Cannot send control: Not connected to Display Server!");
      }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center p-4">
      <header className="w-full max-w-lg flex justify-between items-center mb-8 bg-slate-800/50 p-4 rounded-xl border border-slate-700 shadow-lg">
         <div className="flex items-center gap-2">
            <Stars className="text-amber-400 w-6 h-6" />
            <h1 className="text-xl font-bold text-white">Operator Console</h1>
         </div>
         <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${isConnected ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>
            <Wifi className="w-3 h-3" />
            {isConnected ? 'Online' : 'Offline'}
         </div>
      </header>

      {/* Error Alert Banner */}
      {errorMsg && (
        <div className="w-full max-w-lg mb-6 animate-in slide-in-from-top-2 fade-in duration-300">
            <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-4 flex items-start justify-between">
                <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                    <div>
                        <h3 className="text-red-500 font-semibold text-sm">Display Error</h3>
                        <p className="text-red-200 text-sm mt-1">{errorMsg}</p>
                    </div>
                </div>
                <button 
                    onClick={() => setErrorMsg(null)}
                    className="text-red-400 hover:text-red-300 transition-colors"
                >
                    <X className="w-5 h-5" />
                </button>
            </div>
        </div>
      )}

      <main className="w-full max-w-lg">
         <OperatorForm onSubmit={handleFormSubmit} isLoading={false} />
         
         {lastSubmitted && (
             <div className="mt-6 p-4 bg-emerald-900/20 border border-emerald-500/30 rounded-lg text-emerald-200 text-sm text-center shadow-md">
                 Last horoscope request for: <strong>{lastSubmitted}</strong>
             </div>
         )}

         {/* Audio Playback Controls for Display */}
         <div className="mt-8 p-6 bg-slate-800/50 border border-slate-700 rounded-xl shadow-lg flex flex-col items-center space-y-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2"><Volume2 className="w-5 h-5 text-indigo-400" /> Display Audio Control</h3>
            
            <div className="flex items-center gap-4">
                <button 
                    onClick={() => sendAudioControl(isDisplayPlaying ? 'pause' : 'play')}
                    disabled={!isConnected}
                    className={`p-4 rounded-full transition-all shadow-md ${!isConnected ? 'bg-slate-700 text-slate-500' : 'bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white'}`}
                >
                    {isDisplayPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-1" />}
                </button>
                
                <button 
                    onClick={() => sendAudioControl('reset')}
                    disabled={!isConnected}
                    className={`p-4 rounded-full transition-all shadow-md ${!isConnected ? 'bg-slate-700 text-slate-500' : 'bg-red-600 hover:bg-red-500 text-white'}`}
                    title="Reset Display Session"
                >
                    <RotateCcw className="w-6 h-6" />
                </button>
            </div>

            {/* Audio Progress Bar / Time */} 
            <div className="w-full text-center mt-4">
                <div className="text-xs text-slate-400 font-mono">
                    {formatTime(audioCurrentTime)} / {formatTime(audioDuration)}
                </div>
            </div>

         </div>
      </main>
    </div>
  );
};

export default OperatorView;