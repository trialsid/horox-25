import React, { useState, useRef, useMemo } from 'react';
import { UserDetails } from '../../types';

const SERVER_URL = window.location.port === '3000' ? window.location.origin : `http://${window.location.hostname}:3000`;

// Pricing per 1M tokens (USD) — source: ai.google.dev/gemini-api/docs/pricing
const PRICING = {
  text: {
    flash: { input: 0.50, output: 3.00, model: 'gemini-3-flash-preview' },
    pro:   { input: 2.00, output: 12.00, model: 'gemini-3-pro-preview' },
  },
  image: {
    flash: { perImage: 0.039, model: 'gemini-2.5-flash-image' },
    pro:   { perImage: 0.134, model: 'gemini-3-pro-image-preview' },
  },
  audio: {
    flash: { input: 0.50, output: 10.00, model: 'gemini-2.5-flash-preview-tts' },
    pro:   { input: 1.00, output: 20.00, model: 'gemini-2.5-pro-preview-tts' },
  },
};

function calcTextCost(premium: boolean, inputTokens: number, outputTokens: number): number {
  const p = premium ? PRICING.text.pro : PRICING.text.flash;
  return (inputTokens / 1_000_000) * p.input + (outputTokens / 1_000_000) * p.output;
}

function calcAudioCost(premium: boolean, inputTokens: number, outputTokens: number): number {
  const p = premium ? PRICING.audio.pro : PRICING.audio.flash;
  return (inputTokens / 1_000_000) * p.input + (outputTokens / 1_000_000) * p.output;
}

function calcImageCost(premium: boolean): number {
  return premium ? PRICING.image.pro.perImage : PRICING.image.flash.perImage;
}

function formatCost(usd: number): string {
  if (usd < 0.001) return '<$0.001';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(3)}`;
}

interface UsageData {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

interface AudioResult {
  id: number;
  premium: boolean;
  elapsed: number;
  blobUrl: string;
  duration: number;
  usage: UsageData | null;
  cost: number;
}

interface TextResult {
  id: number;
  premium: boolean;
  elapsed: number;
  text: string;
  charCount: number;
  timestamp: string;
  userSnapshot: UserDetails;
  audios: AudioResult[];
  usage: UsageData | null;
  cost: number;
}

interface ImageResult {
  id: number;
  premium: boolean;
  elapsed: number;
  imageUrl: string;
  timestamp: string;
  cost: number;
}

const TestView: React.FC = () => {
  const [logs, setLogs] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<string | null>(null);
  const [textResults, setTextResults] = useState<TextResult[]>([]);
  const [imageResults, setImageResults] = useState<ImageResult[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const nextId = useRef(1);

  const [userDetails, setUserDetails] = useState<UserDetails>({
    name: "Test User",
    gender: "Male",
    age: 35,
    profession: "Farmer",
    placeOfBirth: "Gadwal",
    problem: "Rainfall issues"
  });

  const [testPhoto, setTestPhoto] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Cost totals
  const totalCost = useMemo(() => {
    let total = 0;
    for (const t of textResults) {
      total += t.cost;
      for (const a of t.audios) total += a.cost;
    }
    for (const img of imageResults) total += img.cost;
    return total;
  }, [textResults, imageResults]);

  const flashCost = useMemo(() => {
    let total = 0;
    for (const t of textResults) {
      if (!t.premium) total += t.cost;
      for (const a of t.audios) if (!a.premium) total += a.cost;
    }
    for (const img of imageResults) if (!img.premium) total += img.cost;
    return total;
  }, [textResults, imageResults]);

  const proCost = useMemo(() => totalCost - flashCost, [totalCost, flashCost]);

  const addLog = (msg: string) => {
    console.log(msg);
    setLogs(prev => [...prev, `${new Date().toLocaleTimeString()}: ${msg}`]);
  };

  const updateField = (field: keyof UserDetails, value: string | number) => {
    setUserDetails(prev => ({ ...prev, [field]: value }));
  };

  const testText = async (premium: boolean) => {
    const tier = premium ? 'Pro' : 'Flash';
    setIsLoading(`text-${tier}`);
    const id = nextId.current++;
    addLog(`--- Text ${tier} #${id} ---`);
    try {
      const startTime = Date.now();
      const res = await fetch(`${SERVER_URL}/api/test/text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...userDetails, premium }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const elapsed = (Date.now() - startTime) / 1000;
      const usage: UsageData | null = data.usage || null;
      const cost = usage
        ? calcTextCost(premium, usage.promptTokenCount || 0, usage.candidatesTokenCount || 0)
        : 0;
      const result: TextResult = {
        id, premium, elapsed, cost, usage,
        text: data.text,
        charCount: data.text.length,
        timestamp: new Date().toLocaleTimeString(),
        userSnapshot: { ...userDetails },
        audios: [],
      };
      setTextResults(prev => [result, ...prev]);
      setExpandedId(id);
      const tokenInfo = usage ? ` [${usage.promptTokenCount}→${usage.candidatesTokenCount} tok, ${formatCost(cost)}]` : '';
      addLog(`#${id} ${tier} text — ${elapsed.toFixed(1)}s, ${result.charCount} chars${tokenInfo}`);
    } catch (e: any) {
      addLog(`ERROR: ${e.message}`);
    } finally {
      setIsLoading(null);
    }
  };

  const testAudio = async (textId: number, text: string, premium: boolean) => {
    const tier = premium ? 'Pro' : 'Flash';
    const loadingKey = `audio-${tier}-${textId}`;
    setIsLoading(loadingKey);
    addLog(`--- Audio ${tier} for #${textId} ---`);
    try {
      const startTime = Date.now();
      const res = await fetch(`${SERVER_URL}/api/test/audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, premium }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const elapsed = (Date.now() - startTime) / 1000;

      const binaryString = atob(data.audio);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const blobUrl = URL.createObjectURL(blob);

      const ctx = new AudioContext();
      const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const duration = audioBuffer.duration;
      ctx.close();

      const usage: UsageData | null = data.usage || null;
      const cost = usage
        ? calcAudioCost(premium, usage.promptTokenCount || 0, usage.candidatesTokenCount || 0)
        : 0;

      const audioResult: AudioResult = {
        id: nextId.current++, premium, elapsed, blobUrl, duration, usage, cost,
      };

      setTextResults(prev => prev.map(t =>
        t.id === textId ? { ...t, audios: [...t.audios, audioResult] } : t
      ));
      const tokenInfo = usage ? ` [${usage.promptTokenCount}→${usage.candidatesTokenCount} tok, ${formatCost(cost)}]` : '';
      addLog(`#${textId} ${tier} audio — ${elapsed.toFixed(1)}s, ${duration.toFixed(1)}s dur${tokenInfo}`);
    } catch (e: any) {
      addLog(`ERROR: ${e.message}`);
    } finally {
      setIsLoading(null);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      // Resize to cap at 1024px
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1024 / Math.max(img.width, img.height), 1);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setTestPhoto(canvas.toDataURL('image/jpeg', 0.8));
          addLog(`Photo loaded: ${canvas.width}x${canvas.height}`);
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const testImage = async (premium: boolean) => {
    const tier = premium ? 'Pro' : 'Flash';
    const mode = testPhoto ? 'edit' : 'generate';
    setIsLoading(`image-${tier}`);
    const id = nextId.current++;
    addLog(`--- Image ${tier} #${id} (${mode}) ---`);
    try {
      const startTime = Date.now();
      const res = await fetch(`${SERVER_URL}/api/test/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...userDetails, premium, ...(testPhoto ? { photo: testPhoto } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const elapsed = (Date.now() - startTime) / 1000;
      const cost = calcImageCost(premium);
      setImageResults(prev => [{ id, premium, elapsed, imageUrl: data.image, timestamp: new Date().toLocaleTimeString(), cost }, ...prev]);
      addLog(`#${id} ${tier} image (${mode}) — ${elapsed.toFixed(1)}s, ${formatCost(cost)}`);
    } catch (e: any) {
      addLog(`ERROR: ${e.message}`);
    } finally {
      setIsLoading(null);
    }
  };

  const tierBadge = (premium: boolean) => (
    <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${
      premium ? 'bg-amber-500/20 text-amber-400' : 'bg-blue-500/20 text-blue-400'
    }`}>
      {premium ? 'PRO' : 'FLASH'}
    </span>
  );

  const costBadge = (cost: number) => (
    <span className="text-xs px-1.5 py-0.5 rounded bg-green-900/30 text-green-400 font-mono">
      {formatCost(cost)}
    </span>
  );

  const inputClass = "bg-gray-800 border border-gray-600 rounded px-3 py-1.5 text-sm text-white focus:border-amber-500 focus:outline-none w-full";
  const btnFlash = "px-3 py-1.5 bg-blue-700 hover:bg-blue-600 rounded text-xs font-medium disabled:opacity-50";
  const btnPro = "px-3 py-1.5 bg-amber-700 hover:bg-amber-600 rounded text-xs font-medium disabled:opacity-50";

  return (
    <div className="min-h-screen bg-gray-900 text-white flex">
      {/* Left: Controls + Logs */}
      <div className="w-80 flex-shrink-0 border-r border-gray-700 p-4 flex flex-col gap-4 overflow-y-auto">
        <h1 className="text-lg font-bold text-amber-400">Server Gemini Test</h1>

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
        <div className="space-y-3">
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Text Generation</label>
            <div className="flex gap-2">
              <button onClick={() => testText(false)} disabled={!!isLoading} className={`flex-1 ${btnFlash}`}>
                {isLoading === 'text-Flash' ? 'Generating...' : 'Flash'}
              </button>
              <button onClick={() => testText(true)} disabled={!!isLoading} className={`flex-1 ${btnPro}`}>
                {isLoading === 'text-Pro' ? 'Generating...' : 'Pro'}
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Image Generation</label>
            {/* Photo upload for image editing */}
            <div className="mb-2">
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              {testPhoto ? (
                <div className="flex items-center gap-2 p-2 bg-gray-800 rounded border border-gray-600">
                  <img src={testPhoto} alt="Test" className="w-10 h-8 object-cover rounded" />
                  <span className="text-xs text-green-400 flex-1">Photo attached</span>
                  <button onClick={() => setTestPhoto(null)} className="text-xs text-gray-500 hover:text-red-400">X</button>
                </div>
              ) : (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded text-xs text-gray-400 border border-dashed border-gray-600"
                >
                  + Upload Photo (for editing)
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button onClick={() => testImage(false)} disabled={!!isLoading} className={`flex-1 ${btnFlash}`}>
                {isLoading === 'image-Flash' ? 'Generating...' : testPhoto ? 'Edit Flash' : 'Flash'}
              </button>
              <button onClick={() => testImage(true)} disabled={!!isLoading} className={`flex-1 ${btnPro}`}>
                {isLoading === 'image-Pro' ? 'Generating...' : testPhoto ? 'Edit Pro' : 'Pro'}
              </button>
            </div>
          </div>
          <button
            onClick={() => { setTextResults([]); setImageResults([]); }}
            className="w-full px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-xs"
          >
            Clear All
          </button>
        </div>

        {/* Cost Summary */}
        {totalCost > 0 && (
          <div className="bg-gray-800 rounded-lg border border-gray-700 p-3 space-y-2">
            <h2 className="text-xs text-gray-400 font-medium">Session Cost</h2>
            <div className="flex justify-between text-sm">
              <span className="text-gray-300">Total</span>
              <span className="text-green-400 font-mono font-bold">{formatCost(totalCost)}</span>
            </div>
            {flashCost > 0 && (
              <div className="flex justify-between text-xs">
                <span className="text-blue-400">Flash</span>
                <span className="text-blue-300 font-mono">{formatCost(flashCost)}</span>
              </div>
            )}
            {proCost > 0 && (
              <div className="flex justify-between text-xs">
                <span className="text-amber-400">Pro</span>
                <span className="text-amber-300 font-mono">{formatCost(proCost)}</span>
              </div>
            )}
          </div>
        )}

        {/* Pricing Reference */}
        <details className="text-xs text-gray-600">
          <summary className="cursor-pointer hover:text-gray-400">Pricing reference</summary>
          <div className="mt-2 space-y-1 pl-2 border-l border-gray-700">
            <p><span className="text-blue-400">Text Flash:</span> $0.50/$3.00 per 1M tok</p>
            <p><span className="text-amber-400">Text Pro:</span> $2.00/$12.00 per 1M tok</p>
            <p><span className="text-blue-400">Audio Flash:</span> $0.50/$10.00 per 1M tok</p>
            <p><span className="text-amber-400">Audio Pro:</span> $1.00/$20.00 per 1M tok</p>
            <p><span className="text-blue-400">Image Flash:</span> $0.039/image</p>
            <p><span className="text-amber-400">Image Pro:</span> $0.134/image</p>
          </div>
        </details>

        {/* Logs */}
        <div className="flex-1 min-h-0">
          <h2 className="text-xs text-gray-500 mb-1">Logs</h2>
          <div className="bg-black p-2 rounded border border-gray-800 h-40 overflow-y-auto text-xs font-mono">
            {logs.length === 0 && <span className="text-gray-600">...</span>}
            {logs.map((log, i) => (
              <div key={i} className="text-gray-400 mb-0.5">{log}</div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Results */}
      <div className="flex-1 p-4 overflow-y-auto">

        {/* Image results row */}
        {imageResults.length > 0 && (
          <div className="mb-6">
            <h2 className="text-xs text-gray-500 mb-2">Images</h2>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {imageResults.map(img => (
                <div key={img.id} className="flex-shrink-0 bg-gray-800 rounded-lg border border-gray-700 p-2">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-amber-400 font-bold text-xs">#{img.id}</span>
                    {tierBadge(img.premium)}
                    <span className="text-xs text-gray-500">{img.elapsed.toFixed(1)}s</span>
                    {costBadge(img.cost)}
                  </div>
                  <img src={img.imageUrl} alt="prophecy" className="w-64 h-64 object-cover rounded border border-gray-600" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Text results */}
        <h2 className="text-xs text-gray-500 mb-2">
          {textResults.length} text generation{textResults.length !== 1 ? 's' : ''}
        </h2>

        {textResults.length === 0 && imageResults.length === 0 && (
          <div className="text-gray-600 text-center mt-20">
            Generate text or images to compare Flash vs Pro.
          </div>
        )}

        <div className="space-y-3">
          {textResults.map((r) => {
            const isExpanded = expandedId === r.id;
            return (
              <div key={r.id} className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
                {/* Header */}
                <div
                  className="flex items-center justify-between px-4 py-2 cursor-pointer hover:bg-gray-750"
                  onClick={() => setExpandedId(isExpanded ? null : r.id)}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-amber-400 font-bold text-sm">#{r.id}</span>
                    {tierBadge(r.premium)}
                    <span className="text-xs text-gray-500">{r.elapsed.toFixed(1)}s</span>
                    <span className="text-xs text-gray-500">{r.charCount} chars</span>
                    {r.usage && (
                      <span className="text-xs text-gray-600">{r.usage.promptTokenCount}→{r.usage.candidatesTokenCount} tok</span>
                    )}
                    {costBadge(r.cost)}
                    {r.audios.length > 0 && (
                      <span className="text-xs text-emerald-500">{r.audios.length} audio{r.audios.length > 1 ? 's' : ''}</span>
                    )}
                  </div>
                  <span className="text-gray-500 text-xs">{isExpanded ? '▲' : '▼'}</span>
                </div>

                {/* Collapsed preview */}
                {!isExpanded && (
                  <div className="px-4 pb-2 text-xs text-gray-400 truncate">
                    {r.text.substring(0, 120)}...
                  </div>
                )}

                {/* Expanded */}
                {isExpanded && (
                  <div className="border-t border-gray-700">
                    <div className="px-4 py-3">
                      <pre className="text-sm text-gray-200 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                        {r.text}
                      </pre>
                    </div>

                    {/* Audio section */}
                    <div className="px-4 py-3 bg-gray-850 border-t border-gray-700">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs text-gray-400 font-medium">Audio Narrations</span>
                        <div className="flex gap-2">
                          <button
                            onClick={(e) => { e.stopPropagation(); testAudio(r.id, r.text, false); }}
                            disabled={!!isLoading}
                            className={btnFlash}
                          >
                            {isLoading === `audio-Flash-${r.id}` ? 'Generating...' : '+ Flash Audio'}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); testAudio(r.id, r.text, true); }}
                            disabled={!!isLoading}
                            className={btnPro}
                          >
                            {isLoading === `audio-Pro-${r.id}` ? 'Generating...' : '+ Pro Audio'}
                          </button>
                        </div>
                      </div>

                      {r.audios.length === 0 && (
                        <p className="text-xs text-gray-600">No audio generated yet. Click a button above.</p>
                      )}

                      <div className="space-y-2">
                        {r.audios.map((a) => (
                          <div key={a.id} className="flex items-center gap-3 bg-gray-900 rounded-lg px-3 py-2 border border-gray-700">
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {tierBadge(a.premium)}
                              <span className="text-xs text-gray-500">{a.elapsed.toFixed(1)}s gen</span>
                              <span className="text-xs text-gray-500">{a.duration.toFixed(1)}s dur</span>
                              {costBadge(a.cost)}
                            </div>
                            <audio controls className="flex-1 h-8" style={{ minWidth: 0 }}>
                              <source src={a.blobUrl} type="audio/wav" />
                            </audio>
                          </div>
                        ))}
                      </div>
                    </div>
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
