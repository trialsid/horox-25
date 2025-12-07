import React, { useState, useRef } from 'react';
import { generateHoroscopeText, generateHoroscopeAudio, generateProphecyImage } from '../../services/geminiService';
import { UserDetails } from '../../types';

const TestView: React.FC = () => {
  const [logs, setLogs] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  const mockUser: UserDetails = {
    name: "Test User",
    gender: "Male",
    age: 35,
    profession: "Farmer",
    placeOfBirth: "Gadwal",
    problem: "Rainfall issues"
  };

  const addLog = (msg: string) => {
    console.log(msg);
    setLogs(prev => [...prev, `${new Date().toLocaleTimeString()}: ${msg}`]);
  };

  const getAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioContextRef.current;
  };

  const testText = async () => {
    setIsLoading(true);
    addLog("--- Starting Text Generation Test ---");
    try {
      const text = await generateHoroscopeText(mockUser);
      addLog(`SUCCESS: Text generated (${text.length} chars)`);
      addLog(`Preview: ${text.substring(0, 100)}...`);
    } catch (e: any) {
      addLog(`ERROR: Text generation failed - ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const testImage = async () => {
    setIsLoading(true);
    addLog("--- Starting Image Generation Test ---");
    try {
      const url = await generateProphecyImage(mockUser);
      addLog(`SUCCESS: Image generated`);
      // Create a temporary image to verify it loads
      const img = new Image();
      img.onload = () => addLog(`Image loaded successfully (Dimensions: ${img.width}x${img.height})`);
      img.src = url;
    } catch (e: any) {
      addLog(`ERROR: Image generation failed - ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const testAudio = async () => {
    setIsLoading(true);
    addLog("--- Starting Audio Generation Test ---");
    try {
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      
      const dummyText = "Om Namah Shivaya. This is a test of the audio system.";
      addLog("Sending request to Gemini TTS...");
      
      const buffer = await generateHoroscopeAudio(dummyText, "Male", ctx);
      addLog(`SUCCESS: Audio buffer created`);
      addLog(`Duration: ${buffer.duration.toFixed(2)}s, Channels: ${buffer.numberOfChannels}, Rate: ${buffer.sampleRate}`);
      
      // Attempt playback
      addLog("Attempting playback...");
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
      addLog("Playback started (if you hear bells/voice, it works)");
      
    } catch (e: any) {
      addLog(`ERROR: Audio generation failed - ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-8 font-mono">
      <h1 className="text-2xl font-bold mb-6 text-amber-400">Gemini Service Diagnostics</h1>
      
      <div className="mb-8 p-4 bg-gray-800 rounded-lg border border-gray-700">
        <h2 className="text-sm text-gray-400 mb-2">Test Data:</h2>
        <pre className="text-xs text-green-400">{JSON.stringify(mockUser, null, 2)}</pre>
      </div>

      <div className="flex flex-wrap gap-4 mb-8">
        <button 
          onClick={testText} 
          disabled={isLoading}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50"
        >
          Test Text Gen
        </button>
        <button 
          onClick={testImage} 
          disabled={isLoading}
          className="px-6 py-3 bg-purple-600 hover:bg-purple-500 rounded disabled:opacity-50"
        >
          Test Image Gen
        </button>
        <button 
          onClick={testAudio} 
          disabled={isLoading}
          className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 rounded disabled:opacity-50"
        >
          Test Audio Gen
        </button>
      </div>

      <div className="bg-black p-4 rounded-lg border border-gray-800 h-96 overflow-y-auto">
        {logs.length === 0 && <span className="text-gray-600">Logs will appear here...</span>}
        {logs.map((log, i) => (
          <div key={i} className="mb-1 border-b border-gray-800 pb-1">{log}</div>
        ))}
      </div>
    </div>
  );
};

export default TestView;