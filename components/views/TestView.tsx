import React, { useState, useRef } from 'react';
import { UserDetails } from '../../types';

const SERVER_URL = window.location.port === '3000' ? window.location.origin : `http://${window.location.hostname}:3000`;

interface GenerationResult {
  id: number;
  text: string;
  elapsed: number;
  charCount: number;
  timestamp: string;
  userSnapshot: UserDetails;
}

const TestView: React.FC = () => {
  const [logs, setLogs] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<GenerationResult[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const nextId = useRef(1);
  const audioContextRef = useRef<AudioContext | null>(null);

  const [userDetails, setUserDetails] = useState<UserDetails>({
    name: "Test User",
    gender: "Male",
    age: 35,
    profession: "Farmer",
    placeOfBirth: "Gadwal",
    problem: "Rainfall issues"
  });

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

  const updateField = (field: keyof UserDetails, value: string | number) => {
    setUserDetails(prev => ({ ...prev, [field]: value }));
  };

  const testText = async () => {
    setIsLoading(true);
    addLog(`--- Text Gen #${nextId.current} ---`);
    try {
      const startTime = Date.now();
      const res = await fetch(`${SERVER_URL}/api/test/text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userDetails),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const elapsed = (Date.now() - startTime) / 1000;
      const result: GenerationResult = {
        id: nextId.current++,
        text: data.text,
        elapsed,
        charCount: data.text.length,
        timestamp: new Date().toLocaleTimeString(),
        userSnapshot: { ...userDetails },
      };
      setResults(prev => [result, ...prev]);
      addLog(`#${result.id} done — ${elapsed.toFixed(1)}s, ${result.charCount} chars`);
    } catch (e: any) {
      addLog(`ERROR: ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const testAudio = async (text: string, id: number) => {
    setIsLoading(true);
    addLog(`--- Audio for #${id} ---`);
    try {
      const ctx = getAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();
      const startTime = Date.now();
      const res = await fetch(`${SERVER_URL}/api/test/audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const binaryString = atob(data.audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const audioBuffer = await ctx.decodeAudioData(bytes.buffer);
      addLog(`Audio #${id}: ${elapsed}s, duration ${audioBuffer.duration.toFixed(1)}s`);
      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      source.start();
    } catch (e: any) {
      addLog(`ERROR: ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const testImage = async () => {
    setIsLoading(true);
    addLog("--- Image Gen ---");
    try {
      const startTime = Date.now();
      const res = await fetch(`${SERVER_URL}/api/test/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userDetails),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      addLog(`Image done — ${elapsed}s`);
      const img = new Image();
      img.onload = () => addLog(`Image: ${img.width}x${img.height}`);
      img.src = data.image;
    } catch (e: any) {
      addLog(`ERROR: ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass = "bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-sm text-white focus:border-amber-500 focus:outline-none w-full";

  return (
    <div className="min-h-screen bg-gray-900 text-white flex">
      {/* Left: Controls + Logs */}
      <div className="w-80 flex-shrink-0 border-r border-gray-700 p-4 flex flex-col gap-4 overflow-y-auto">
        <h1 className="text-lg font-bold text-amber-400">Server Gemini Test</h1>

        {/* Editable User Details */}
        <div className="space-y-2">
          <div>
            <label className="text-xs text-gray-400">Name</label>
            <input className={inputClass} value={userDetails.name} onChange={e => updateField('name', e.target.value)} />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-xs text-gray-400">Age</label>
              <input className={inputClass} type="number" value={userDetails.age || ''} onChange={e => updateField('age', parseInt(e.target.value) || 0)} />
            </div>
            <div className="flex-1">
              <label className="text-xs text-gray-400">Gender</label>
              <select className={inputClass} value={userDetails.gender} onChange={e => updateField('gender', e.target.value)}>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-400">Profession</label>
            <input className={inputClass} value={userDetails.profession || ''} onChange={e => updateField('profession', e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-gray-400">Place</label>
            <input className={inputClass} value={userDetails.placeOfBirth || ''} onChange={e => updateField('placeOfBirth', e.target.value)} />
          </div>
          <div>
            <label className="text-xs text-gray-400">Problem / Query</label>
            <input className={inputClass} value={userDetails.problem || ''} onChange={e => updateField('problem', e.target.value)} />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          <button
            onClick={testText}
            disabled={isLoading}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm font-medium disabled:opacity-50"
          >
            {isLoading ? 'Generating...' : 'Generate Text'}
          </button>
          <div className="flex gap-2">
            <button
              onClick={testImage}
              disabled={isLoading}
              className="flex-1 px-3 py-1.5 bg-purple-600 hover:bg-purple-500 rounded text-xs disabled:opacity-50"
            >
              Test Image
            </button>
            <button
              onClick={() => setResults([])}
              className="flex-1 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-xs"
            >
              Clear Results
            </button>
          </div>
        </div>

        {/* Logs */}
        <div className="flex-1 min-h-0">
          <h2 className="text-xs text-gray-500 mb-1">Logs</h2>
          <div className="bg-black p-2 rounded border border-gray-800 h-48 overflow-y-auto text-xs font-mono">
            {logs.length === 0 && <span className="text-gray-600">...</span>}
            {logs.map((log, i) => (
              <div key={i} className="text-gray-400 mb-0.5">{log}</div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Results comparison */}
      <div className="flex-1 p-4 overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm text-gray-400">{results.length} generation{results.length !== 1 ? 's' : ''}</h2>
        </div>

        {results.length === 0 && (
          <div className="text-gray-600 text-center mt-20">
            Generate text to see results here. Each generation is preserved for comparison.
          </div>
        )}

        <div className="space-y-3">
          {results.map((r) => {
            const isExpanded = expandedId === r.id;
            return (
              <div key={r.id} className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
                {/* Header */}
                <div
                  className="flex items-center justify-between px-4 py-2 cursor-pointer hover:bg-gray-750"
                  onClick={() => setExpandedId(isExpanded ? null : r.id)}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-amber-400 font-bold text-sm">#{r.id}</span>
                    <span className="text-xs text-gray-400">{r.timestamp}</span>
                    <span className="text-xs text-gray-500">{r.elapsed.toFixed(1)}s</span>
                    <span className="text-xs text-gray-500">{r.charCount} chars</span>
                    {r.userSnapshot.profession !== userDetails.profession && (
                      <span className="text-xs text-yellow-600 bg-yellow-900/30 px-1.5 rounded">{r.userSnapshot.profession}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); testAudio(r.text, r.id); }}
                      disabled={isLoading}
                      className="text-xs px-2 py-1 bg-emerald-700 hover:bg-emerald-600 rounded disabled:opacity-50"
                    >
                      Play Audio
                    </button>
                    <span className="text-gray-500 text-xs">{isExpanded ? '▲' : '▼'}</span>
                  </div>
                </div>

                {/* Collapsed preview */}
                {!isExpanded && (
                  <div className="px-4 pb-2 text-xs text-gray-400 truncate">
                    {r.text.substring(0, 120)}...
                  </div>
                )}

                {/* Expanded full text */}
                {isExpanded && (
                  <div className="px-4 pb-4 border-t border-gray-700">
                    <pre className="text-sm text-gray-200 whitespace-pre-wrap leading-relaxed mt-3 max-h-96 overflow-y-auto">
                      {r.text}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default TestView;
