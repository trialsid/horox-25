import React, { useState } from 'react';
import { UserDetails } from '../types';
import { User, MapPin, Sparkles, Dices, ToggleLeft, ToggleRight, UserCircle2, Zap, Briefcase, HeartHandshake, Image, Crown, Camera, X } from 'lucide-react';

interface OperatorFormProps {
  onSubmit: (details: UserDetails) => void;
  isLoading: boolean;
  capturedPhoto: string | null;
  onOpenCamera: () => void;
  onRemovePhoto: () => void;
}

const OperatorForm: React.FC<OperatorFormProps> = ({ onSubmit, isLoading, capturedPhoto, onOpenCamera, onRemovePhoto }) => {
  const [mode, setMode] = useState<'detailed' | 'quick'>('detailed');
  
  // Detailed Form State
  const [formData, setFormData] = useState<UserDetails>({
    name: '',
    placeOfBirth: '',
    gender: 'Male',
    profession: '',
    problem: '',
    age: 30,
    generateImage: true,
    premium: false,
  });

  // Quick Form State
  const [quickGender, setQuickGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [quickAge, setQuickAge] = useState<number>(30);
  const [quickProfession, setQuickProfession] = useState<string>('General / Other');
  const [isCustomProfession, setIsCustomProfession] = useState<boolean>(false);
  const [quickProblem, setQuickProblem] = useState<string>('');
  const [quickGenerateImage, setQuickGenerateImage] = useState<boolean>(true);
  const [quickPremium, setQuickPremium] = useState<boolean>(false);

  const commonProfessions = [
    "General / Other",
    "Farmer (Rythu)", 
    "Homemaker",
    "Student", 
    "Driver", 
    "Laborer / Coolie",
    "Shopkeeper / Business",
    "Private Employee", 
    "Govt Job / Police",
    "Teacher",
    "Tailor / Weaver",
    "Enter Manually..."
  ];

  const handleDetailedChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const fillRandomData = () => {
    const names = ["Ravi Kumar", "Sita Devi", "Krishna Murthy", "Lakshmi Priya", "Arjun Reddy", "Priya Darshini", "Vikram Singh", "Anjali Rao"];
    const cities = ["Hyderabad", "Vijayawada", "Visakhapatnam", "Tirupati", "Warangal", "Guntur", "Nellore", "Kurnool", "Bangalore", "Chennai"];
    const professions = ["Farmer", "Student", "Teacher", "Driver", "Business", "Nurse", "Mason", "Clerk"];
    const problems = ["Children are not studying well", "Crop failure this year", "Health issues in legs", "Financial debts are high", "Marriage is getting delayed", ""];

    const randomName = names[Math.floor(Math.random() * names.length)];
    const randomCity = cities[Math.floor(Math.random() * cities.length)];
    const randomProfession = professions[Math.floor(Math.random() * professions.length)];
    const randomProblem = problems[Math.floor(Math.random() * problems.length)];
    const randomGender: 'Male' | 'Female' | 'Other' = Math.random() > 0.5 ? 'Male' : 'Female';
    // Random Age between 8 and 90
    const randomAge = Math.floor(Math.random() * (90 - 8 + 1)) + 8;
    
    setFormData({
      name: randomName,
      placeOfBirth: randomCity,
      gender: randomGender,
      profession: randomProfession,
      problem: randomProblem,
      age: randomAge
    });
  };

  const currentGenerateImage = mode === 'detailed' ? formData.generateImage : quickGenerateImage;
  const needsPhoto = currentGenerateImage !== false;
  const canSubmit = !isLoading && (!needsPhoto || !!capturedPhoto);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (mode === 'detailed') {
      onSubmit({ ...formData, photo: capturedPhoto || undefined });
    } else {
      onSubmit({
        name: 'Guest',
        gender: quickGender,
        age: quickAge,
        profession: quickProfession || 'General',
        problem: quickProblem,
        generateImage: quickGenerateImage,
        premium: quickPremium,
        photo: capturedPhoto || undefined,
      });
    }
  };

  return (
    <div className="w-full max-w-lg mx-auto bg-white/10 backdrop-blur-md rounded-2xl shadow-2xl overflow-hidden border border-white/20 transition-all">
      
      {/* Header / Toggle */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
           {/* Title Section */}
           <div>
             <h2 className="text-2xl font-bold text-white flex items-center gap-2">
               {mode === 'detailed' ? <Sparkles className="w-6 h-6" /> : <Zap className="w-6 h-6" />}
               <span>{mode === 'detailed' ? 'Detailed Session' : 'Quick Mode'}</span>
             </h2>
             <p className="text-indigo-100 text-sm mt-1">
               {mode === 'detailed' ? 'Complete birth chart details' : 'Fast, anonymous prediction'}
             </p>
           </div>
           
           {/* Actions Toolbar */}
           <div className="flex items-center bg-black/20 rounded-xl p-1 border border-white/10 self-end sm:self-auto shadow-inner">
             
             {mode === 'detailed' && (
               <>
                 <button 
                  type="button" 
                  onClick={fillRandomData}
                  className="p-2 text-indigo-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors flex items-center gap-2"
                  title="Autofill Random Data"
                >
                  <Dices className="w-5 h-5" />
                  <span className="text-xs font-medium sm:hidden">Random</span>
                </button>
                <div className="w-px h-5 bg-white/10 mx-1"></div>
               </>
             )}

             <button 
               onClick={() => setMode(mode === 'detailed' ? 'quick' : 'detailed')}
               className="flex items-center gap-2 px-3 py-1.5 hover:bg-white/10 rounded-lg text-sm font-medium text-white transition-colors"
             >
               <span>{mode === 'detailed' ? 'Quick' : 'Detailed'}</span>
               {mode === 'detailed' ? (
                 <ToggleLeft className="w-5 h-5 text-indigo-300" />
               ) : (
                 <ToggleRight className="w-5 h-5 text-green-300" />
               )}
             </button>
           </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        
        {/* --- DETAILED MODE --- */}
        {mode === 'detailed' && (
          <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="space-y-2">
              <label className="text-sm font-medium text-indigo-200 flex items-center gap-2">
                <User className="w-4 h-4" /> Name
              </label>
              <input
                type="text"
                name="name"
                required
                value={formData.name}
                onChange={handleDetailedChange}
                placeholder="Enter full name"
                className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-indigo-200 flex items-center gap-2">
                <MapPin className="w-4 h-4" /> Place of Birth
              </label>
              <input
                type="text"
                name="placeOfBirth"
                required
                value={formData.placeOfBirth}
                onChange={handleDetailedChange}
                placeholder="City, State"
                className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
              />
            </div>

            {/* Detailed Mode Age Slider */}
            <div className="space-y-4 pt-2">
                <div className="flex justify-between items-end px-1">
                  <label className="text-sm font-medium text-indigo-200">Age</label>
                  <span className="text-2xl font-bold text-amber-400 font-mono">{formData.age}</span>
                </div>
                
                <div className="relative h-8 flex items-center">
                  <input 
                    type="range" 
                    min="8" 
                    max="90" 
                    step="1"
                    value={formData.age || 30}
                    onChange={(e) => setFormData(prev => ({...prev, age: parseInt(e.target.value)}))}
                    className="w-full h-3 bg-slate-700 rounded-full appearance-none cursor-pointer focus:outline-none 
                    [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-6 [&::-webkit-slider-thumb]:h-6 
                    [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full 
                    [&::-webkit-slider-thumb]:shadow-[0_0_15px_rgba(255,255,255,0.5)]
                    [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110"
                    style={{
                      background: `linear-gradient(to right, #8b5cf6 ${(((formData.age || 30) - 8) / (90 - 8)) * 100}%, #334155 ${(((formData.age || 30) - 8) / (90 - 8)) * 100}%)`
                    }}
                  />
                </div>
            </div>

             <div className="space-y-2">
              <label className="text-sm font-medium text-indigo-200 flex items-center gap-2">
                <Briefcase className="w-4 h-4" /> Profession
              </label>
              <input
                type="text"
                name="profession"
                value={formData.profession}
                onChange={handleDetailedChange}
                placeholder="e.g. Farmer, Student, Driver..."
                className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-indigo-200">Gender</label>
              <div className="flex gap-4">
                {['Male', 'Female', 'Other'].map((g) => (
                  <label key={g} className="flex-1 cursor-pointer">
                    <input
                      type="radio"
                      name="gender"
                      value={g}
                      checked={formData.gender === g}
                      onChange={handleDetailedChange}
                      className="peer sr-only"
                    />
                    <div className="text-center py-2 rounded-lg border border-slate-600 bg-slate-800/30 text-slate-300 peer-checked:bg-purple-600 peer-checked:border-purple-500 peer-checked:text-white transition-all">
                      {g}
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-emerald-300 flex items-center gap-2">
                <HeartHandshake className="w-4 h-4" /> Specific Problem / Worry (Optional)
              </label>
              <textarea
                name="problem"
                value={formData.problem}
                onChange={handleDetailedChange}
                placeholder="What is troubling you? (e.g. Health, Debts, Marriage...)"
                rows={2}
                className="w-full bg-emerald-900/10 border border-emerald-700/50 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all resize-none"
              />
            </div>
          </div>
        )}

        {/* --- QUICK MODE --- */}
        {mode === 'quick' && (
           <div className="space-y-8 animate-in fade-in slide-in-from-left-4 duration-300 py-4">
             
             {/* Gender Big Buttons */}
             <div className="space-y-3">
               <label className="text-sm font-medium text-indigo-200 flex items-center justify-center gap-2">
                  Select Gender
               </label>
               <div className="flex gap-4 justify-center">
                 {['Male', 'Female'].map((g) => {
                   const isSelected = quickGender === g;
                   return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setQuickGender(g as any)}
                      className={`flex flex-col items-center justify-center w-32 h-32 rounded-2xl border-2 transition-all duration-300 ${
                        isSelected 
                          ? 'bg-purple-600 border-purple-400 text-white shadow-[0_0_20px_rgba(147,51,234,0.5)] scale-105' 
                          : 'bg-slate-800/50 border-slate-600 text-slate-400 hover:bg-slate-800 hover:border-slate-500'
                      }`}
                    >
                      <UserCircle2 className={`w-12 h-12 mb-2 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                      <span className="text-lg font-semibold">{g}</span>
                    </button>
                   );
                 })}
               </div>
             </div>

             {/* Profession Select */}
             <div className="space-y-2">
                <label className="text-sm font-medium text-indigo-200 flex items-center justify-center gap-2">
                  <Briefcase className="w-4 h-4" /> Profession / Role
                </label>
                <div className="space-y-2">
                  <div className="relative">
                    <select 
                      value={isCustomProfession ? "Enter Manually..." : quickProfession}
                      onChange={(e) => {
                        if (e.target.value === "Enter Manually...") {
                          setIsCustomProfession(true);
                          setQuickProfession(""); // Clear or keep default
                        } else {
                          setIsCustomProfession(false);
                          setQuickProfession(e.target.value);
                        }
                      }}
                      className="w-full bg-slate-800/50 border border-slate-600 rounded-lg px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-purple-500 appearance-none text-center font-medium"
                    >
                      {commonProfessions.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                    <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                      <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                  
                  {isCustomProfession && (
                    <input
                      type="text"
                      value={quickProfession}
                      onChange={(e) => setQuickProfession(e.target.value)}
                      placeholder="Type specific profession..."
                      className="w-full bg-indigo-900/20 border border-indigo-500/50 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all text-center animate-in slide-in-from-top-2 fade-in duration-200"
                      autoFocus
                    />
                  )}
                </div>
             </div>

             {/* Age Slider */}
             <div className="space-y-6">
                <div className="flex justify-between items-end px-2">
                  <label className="text-sm font-medium text-indigo-200">Approximate Age</label>
                  <span className="text-4xl font-bold text-amber-400 font-mono">{quickAge}</span>
                </div>
                
                <div className="relative h-12 flex items-center">
                  <input 
                    type="range" 
                    min="8" 
                    max="90" 
                    step="1"
                    value={quickAge}
                    onChange={(e) => setQuickAge(parseInt(e.target.value))}
                    className="w-full h-4 bg-slate-700 rounded-full appearance-none cursor-pointer focus:outline-none 
                    [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-8 [&::-webkit-slider-thumb]:h-8 
                    [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full 
                    [&::-webkit-slider-thumb]:shadow-[0_0_15px_rgba(255,255,255,0.5)]
                    [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110"
                    style={{
                      background: `linear-gradient(to right, #8b5cf6 ${((quickAge - 8) / (90 - 8)) * 100}%, #334155 ${((quickAge - 8) / (90 - 8)) * 100}%)`
                    }}
                  />
                </div>
                <div className="flex justify-between text-xs text-slate-500 font-mono px-1">
                  <span>8 Yrs</span>
                  <span>90 Yrs</span>
                </div>
             </div>

            {/* Quick Problem Input */}
            <div className="space-y-2">
              <label className="text-sm font-medium text-emerald-300 flex items-center justify-center gap-2">
                <HeartHandshake className="w-4 h-4" /> Any specific trouble? (Optional)
              </label>
              <textarea
                value={quickProblem}
                onChange={(e) => setQuickProblem(e.target.value)}
                placeholder="Briefly type your problem..."
                rows={2}
                className="w-full bg-emerald-900/10 border border-emerald-700/50 rounded-lg px-4 py-3 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all resize-none text-center"
              />
            </div>

           </div>
        )}

        {/* Image Generation Toggle (Both Modes) */}
        <div className="pt-4 border-t border-slate-700/50">
          <label className="flex items-center justify-between cursor-pointer group">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg transition-colors ${(mode === 'detailed' ? formData.generateImage : quickGenerateImage) ? 'bg-purple-600/20 text-purple-400' : 'bg-slate-700/30 text-slate-500'}`}>
                <Image className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Generate Prophecy Image</p>
                <p className="text-xs text-slate-400">Show AI visual or sacred geometry</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (mode === 'detailed') {
                  const next = !formData.generateImage;
                  setFormData(prev => ({ ...prev, generateImage: next }));
                  if (!next) onRemovePhoto();
                } else {
                  const next = !quickGenerateImage;
                  setQuickGenerateImage(next);
                  if (!next) onRemovePhoto();
                }
              }}
              className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${
                (mode === 'detailed' ? formData.generateImage : quickGenerateImage)
                  ? 'bg-purple-600'
                  : 'bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  (mode === 'detailed' ? formData.generateImage : quickGenerateImage)
                    ? 'translate-x-8'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        </div>

        {/* Photo Capture Area (when generateImage is ON) */}
        {needsPhoto && (
          <div className="pt-2">
            {capturedPhoto ? (
              <div className="flex items-center gap-3 p-3 bg-emerald-900/20 border border-emerald-500/30 rounded-xl">
                <img
                  src={capturedPhoto}
                  alt="Captured"
                  className="w-16 h-12 object-cover rounded-lg border border-emerald-500/40"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-emerald-300">Photo attached</p>
                  <button
                    type="button"
                    onClick={onOpenCamera}
                    className="text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    Recapture
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onRemovePhoto}
                  className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenCamera}
                className="w-full flex items-center justify-center gap-2 py-3 bg-slate-800/50 border-2 border-dashed border-slate-600 hover:border-purple-500/50 hover:bg-purple-900/10 rounded-xl text-slate-400 hover:text-purple-300 transition-all"
              >
                <Camera className="w-5 h-5" />
                <span className="text-sm font-medium">Capture Photo</span>
              </button>
            )}
          </div>
        )}

        {/* Premium Mode Toggle (Both Modes) */}
        <div>
          <label className="flex items-center justify-between cursor-pointer group">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg transition-colors ${(mode === 'detailed' ? formData.premium : quickPremium) ? 'bg-amber-600/20 text-amber-400' : 'bg-slate-700/30 text-slate-500'}`}>
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">Premium Models</p>
                <p className="text-xs text-slate-400">Higher quality, slower generation</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (mode === 'detailed') {
                  setFormData(prev => ({ ...prev, premium: !prev.premium }));
                } else {
                  setQuickPremium(!quickPremium);
                }
              }}
              className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${
                (mode === 'detailed' ? formData.premium : quickPremium)
                  ? 'bg-amber-500'
                  : 'bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  (mode === 'detailed' ? formData.premium : quickPremium)
                    ? 'translate-x-8'
                    : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className={`w-full py-4 mt-4 rounded-xl font-bold text-lg shadow-lg transition-all transform ${
            !canSubmit
              ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
              : 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white hover:scale-[1.02] active:scale-[0.98]'
          }`}
        >
          {isLoading ? 'Consulting the Stars...' : !canSubmit && needsPhoto ? 'Capture Photo to Submit' : (mode === 'detailed' ? 'Generate Detailed Horoscope' : 'Generate Quick Horoscope')}
        </button>
      </form>
    </div>
  );
};

export default OperatorForm;