import React, { useState, useEffect } from 'react';
import { 
  Upload, Music, Zap, Layers, ChevronRight, Binary, BarChart3, 
  Settings, LogOut, Info, AlertTriangle, Loader2, Key, X, Check, FileAudio, Cpu, RefreshCw, ShieldCheck 
} from 'lucide-react';
import { GlassPanel } from './components/ui/GlassPanel';
import { Waveform } from './components/analyzer/Waveform';
import { AnalysisResult } from './components/analyzer/AnalysisResult';
import { AppState, MusicAnalysis } from './types';
import { 
  analyzeMusicWithGemini, 
  getStoredApiKey, 
  setStoredApiKey,
  getStoredModel,
  setStoredModel,
  fetchAvailableGeminiModels,
  testGeminiApiKey,
  GeminiModelInfo,
  DEFAULT_GEMINI_MODEL
} from './services/geminiService';

export const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<MusicAnalysis | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string>('');
  
  // Settings, Model & API Key modal state
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState(DEFAULT_GEMINI_MODEL);
  const [keySavedNotification, setKeySavedNotification] = useState(false);
  const [availableModels, setAvailableModels] = useState<GeminiModelInfo[]>([]);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [modelFetchError, setModelFetchError] = useState('');
  const [modelFetchInfo, setModelFetchInfo] = useState('');
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [keyTestSuccess, setKeyTestSuccess] = useState('');
  const [keyTestError, setKeyTestError] = useState('');

  const handleTestApiKey = async () => {
    setIsTestingKey(true);
    setKeyTestSuccess('');
    setKeyTestError('');
    try {
      const res = await testGeminiApiKey(apiKeyInput, modelInput);
      if (res.fallbackUsed) {
        setModelInput(res.model);
        setKeyTestSuccess(
          `API Key valid! ${res.primaryModel} sedang sibuk (503), otomatis dialihkan ke ${res.model} (${res.latencyMs} ms).`
        );
      } else {
        setKeyTestSuccess(`API Key valid! Model ${res.model} aktif (${res.latencyMs} ms).`);
      }
    } catch (err: any) {
      setKeyTestError(err?.message || 'Uji API Key gagal.');
    } finally {
      setIsTestingKey(false);
    }
  };

  const loadModelsForKey = async (keyOverride?: string) => {
    const keyToUse = (keyOverride ?? apiKeyInput).trim();
    if (!keyToUse || keyToUse === 'PLACEHOLDER_API_KEY') {
      setModelFetchError('Masukkan Gemini API Key terlebih dahulu.');
      setModelFetchInfo('');
      return;
    }

    setIsFetchingModels(true);
    setModelFetchError('');
    setModelFetchInfo('');
    try {
      const models = await fetchAvailableGeminiModels(keyToUse);
      setAvailableModels(models);
      setModelFetchInfo(`Terdeteksi ${models.length} model aktif untuk API Key ini.`);
      if (!models.some((m) => m.id === modelInput)) {
        const preferred =
          models.find((m) => m.id === DEFAULT_GEMINI_MODEL) ||
          models.find((m) => m.id.includes('flash')) ||
          models[0];
        if (preferred) {
          setModelInput(preferred.id);
        }
      }
    } catch (err: any) {
      setModelFetchError(err?.message || 'Gagal membaca daftar model dari API Key.');
    } finally {
      setIsFetchingModels(false);
    }
  };

  useEffect(() => {
    const storedKey = getStoredApiKey();
    setApiKeyInput(storedKey);
    setModelInput(getStoredModel());
  }, []);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const trimmed = apiKeyInput.trim();
    if (!trimmed || trimmed === 'PLACEHOLDER_API_KEY' || trimmed.length < 30) return;

    const timer = setTimeout(() => {
      loadModelsForKey(trimmed);
    }, 500);
    return () => clearTimeout(timer);
  }, [isSettingsOpen, apiKeyInput]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (uploadedFile) {
      setFile(uploadedFile);
      setAppState(AppState.IDLE);
      setAnalysis(null);
      setErrorMessage('');
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type.startsWith('audio/') || droppedFile.name.match(/\.(mp3|wav|ogg|m4a|flac|aac)$/i)) {
        setFile(droppedFile);
        setAppState(AppState.IDLE);
        setAnalysis(null);
        setErrorMessage('');
      } else {
        alert('Please drop a valid audio file (.mp3, .wav, .ogg, etc.)');
      }
    }
  };

  const readFileAsBase64 = (audioFile: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(audioFile);
    });
  };

  const startAnalysisWithModel = async (overrideModel?: string) => {
    if (!file) return;

    const currentKey = getStoredApiKey();
    if (!currentKey || currentKey === 'PLACEHOLDER_API_KEY') {
      setIsSettingsOpen(true);
      return;
    }
    
    setAppState(AppState.ANALYZING);
    setProgress(15);
    setErrorMessage('');

    const timer = setInterval(() => {
      setProgress(p => (p < 85 ? p + 10 : p));
    }, 400);

    try {
      let base64Audio: string | undefined;
      // Convert audio under 25MB for inline analysis
      if (file.size <= 25 * 1024 * 1024) {
        setProgress(30);
        base64Audio = await readFileAsBase64(file);
      }

      setProgress(60);
      const mimeType = file.type || 'audio/mpeg';
      const activeModel = overrideModel || modelInput || DEFAULT_GEMINI_MODEL;
      const result = await analyzeMusicWithGemini(file.name, base64Audio, mimeType, undefined, activeModel);
      
      clearInterval(timer);
      setProgress(100);
      setAnalysis(result);
      setAppState(AppState.COMPLETED);
    } catch (error: any) {
      clearInterval(timer);
      setErrorMessage(error?.message || 'We encountered an error while processing the musical metadata.');
      setAppState(AppState.ERROR);
    }
  };

  const startAnalysis = () => startAnalysisWithModel();

  const switchToGemini38AndRetry = () => {
    setModelInput('gemini-3.8-flash');
    setStoredModel('gemini-3.8-flash');
    startAnalysisWithModel('gemini-3.8-flash');
  };

  const saveSettings = () => {
    setStoredApiKey(apiKeyInput);
    setStoredModel(modelInput);
    setKeySavedNotification(true);
    setTimeout(() => {
      setKeySavedNotification(false);
      setIsSettingsOpen(false);
    }, 1200);
  };

  const SidebarItem: React.FC<{ 
    icon: React.ReactNode; 
    label: string; 
    active?: boolean;
    onClick?: () => void;
  }> = ({ icon, label, active, onClick }) => (
    <button 
      onClick={onClick}
      className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-300 ${
        active 
          ? 'bg-cyan-500/20 text-cyan-400' 
          : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'
      }`}
    >
      {icon}
      <span className="text-sm font-medium">{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen flex bg-[#050614]">
      {/* Sidebar Navigation */}
      <aside className="hidden lg:flex flex-col w-64 border-r border-white/5 p-6 space-y-8 sticky top-0 h-screen">
        <div className="flex items-center space-x-2 px-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-400 to-purple-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Binary size={18} className="text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
            SonicDNA
          </span>
        </div>

        <nav className="flex-grow space-y-2">
          <SidebarItem icon={<Layers size={20} />} label="Dashboard" active />
          <SidebarItem icon={<BarChart3 size={20} />} label="Archives" onClick={() => alert('Archives feature: analyzed tracks will appear here.')} />
          <SidebarItem icon={<Music size={20} />} label="Library" onClick={() => alert('Audio library management')} />
          <SidebarItem 
            icon={<Zap size={20} />} 
            label="Engines" 
            onClick={() => alert(`Active engine: ${modelInput || DEFAULT_GEMINI_MODEL}`)} 
          />
        </nav>

        <div className="space-y-2 pt-6 border-t border-white/5">
          <SidebarItem 
            icon={<Settings size={20} />} 
            label="API Settings" 
            onClick={() => setIsSettingsOpen(true)} 
          />
          <SidebarItem 
            icon={<LogOut size={20} />} 
            label="Reset Session" 
            onClick={() => {
              setFile(null);
              setAnalysis(null);
              setAppState(AppState.IDLE);
            }} 
          />
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col h-screen overflow-y-auto relative">
        {/* Decorative elements */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-purple-600/10 blur-[120px] rounded-full pointer-events-none -z-10"></div>
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-cyan-600/10 blur-[120px] rounded-full pointer-events-none -z-10"></div>

        <header className="p-8 flex items-center justify-between sticky top-0 z-10 backdrop-blur-sm bg-[#050614]/50 border-b border-white/5">
          <div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
              <span>Architect Dashboard</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 font-mono font-normal">
                {modelInput}
              </span>
            </h1>
            <p className="text-slate-500 text-sm">Decode the musical DNA of any production</p>
          </div>
          <div className="flex items-center space-x-3">
            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="flex items-center space-x-2 text-xs font-mono px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors text-slate-300"
              title="Configure Gemini API Settings"
            >
              <Key size={14} className="text-cyan-400" />
              <span>{getStoredApiKey() && getStoredApiKey() !== 'PLACEHOLDER_API_KEY' ? 'Key Configured' : 'Set API Key'}</span>
            </button>
            <button 
              onClick={() => alert('SonicDNA Architect deconstructs track harmony, rhythm, instrumentation, mixing profile, and generates recreation prompts for AI music tools.')}
              className="p-2 text-slate-400 hover:text-white transition-colors"
            >
              <Info size={20} />
            </button>
          </div>
        </header>

        <section className="p-8 max-w-6xl mx-auto w-full space-y-8 pb-20">
          {/* Upload & Preview Zone */}
          <GlassPanel className="p-0 overflow-hidden">
            {!file ? (
              <div 
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                className="p-12 text-center group cursor-pointer relative"
              >
                <input 
                  type="file" 
                  accept="audio/*"
                  onChange={handleFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
                <div className="w-20 h-20 bg-white/5 rounded-3xl flex items-center justify-center mx-auto mb-6 group-hover:bg-cyan-500/10 transition-colors border border-white/10">
                  <Upload size={32} className="text-slate-500 group-hover:text-cyan-400 transition-colors animate-bounce" />
                </div>
                <h2 className="text-xl font-bold mb-2">Initialize Sonic Mapping</h2>
                <p className="text-slate-400 max-w-md mx-auto text-sm">
                  Drag and drop your audio file (<span className="text-cyan-400">.wav, .mp3, .flac, .m4a</span>) or click to browse.
                </p>
              </div>
            ) : (
              <div className="p-8 animate-in fade-in zoom-in duration-300">
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center space-x-4">
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-500/20 text-indigo-400">
                      <FileAudio size={32} />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold truncate max-w-md">{file.name}</h2>
                      <p className="text-slate-500 text-sm font-mono">
                        {(file.size / (1024 * 1024)).toFixed(2)} MB • {file.type || 'audio/mpeg'} • READY FOR EXTRACTION
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => { setFile(null); setAnalysis(null); setAppState(AppState.IDLE); }}
                    className="text-xs font-bold text-slate-500 hover:text-red-400 transition-colors px-3 py-1.5 rounded-lg border border-white/5 hover:border-red-500/30"
                  >
                    DISCARD TRACK
                  </button>
                </div>

                <Waveform file={file} />

                <div className="mt-8 flex justify-center">
                  {appState === AppState.IDLE && (
                    <button 
                      onClick={startAnalysis}
                      className="group flex items-center space-x-3 bg-gradient-to-r from-cyan-500 to-blue-600 px-8 py-4 rounded-2xl font-bold text-white shadow-xl shadow-cyan-500/20 hover:scale-105 transition-all duration-300 neon-glow-cyan"
                    >
                      <Zap size={20} className="fill-current" />
                      <span>DECONSTRUCT TRACK</span>
                      <ChevronRight size={18} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                  )}

                  {appState === AppState.ANALYZING && (
                    <div className="w-full max-w-md space-y-4">
                      <div className="flex items-center justify-between text-xs font-bold text-cyan-400 uppercase tracking-widest">
                        <span className="flex items-center">
                          <Loader2 size={14} className="animate-spin mr-2" />
                          Analyzing with {modelInput}...
                        </span>
                        <span>{progress}%</span>
                      </div>
                      <div className="h-2 bg-white/5 rounded-full overflow-hidden border border-white/5">
                        <div 
                          className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-500"
                          style={{ width: `${progress}%` }}
                        ></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </GlassPanel>

          {/* Results Area */}
          {appState === AppState.COMPLETED && analysis && (
            <AnalysisResult analysis={analysis} />
          )}

          {appState === AppState.ERROR && (
            <GlassPanel className="border-red-500/30 bg-red-500/5">
              <div className="flex flex-col items-center text-center p-8 space-y-4">
                <div className="p-4 rounded-full bg-red-500/20 text-red-500">
                  <AlertTriangle size={48} />
                </div>
                <h2 className="text-xl font-bold text-white">Analysis Engine Failed</h2>
                <div className="w-full max-w-2xl bg-black/60 p-4 rounded-xl border border-white/10 text-left font-mono text-xs text-rose-300 overflow-x-auto">
                  {errorMessage || 'Failed to perform AI analysis on the track.'}
                </div>
                
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button 
                    onClick={switchToGemini38AndRetry}
                    className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-sm shadow-lg shadow-cyan-500/20 transition-all"
                  >
                    USE GEMINI 3.8 FLASH & RETRY
                  </button>
                  <button 
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-5 py-2.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-400 transition-colors border border-cyan-500/30 font-bold text-sm"
                  >
                    CHECK API KEY & MODEL
                  </button>
                  <button 
                    onClick={() => setAppState(AppState.IDLE)}
                    className="px-5 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors border border-white/10 font-bold text-sm text-slate-300"
                  >
                    RETRY MAPPING
                  </button>
                </div>
              </div>
            </GlassPanel>
          )}

          {/* Footer Branding */}
          <footer className="pt-12 flex flex-col items-center opacity-40 hover:opacity-100 transition-opacity">
            <div className="flex items-center space-x-2 text-xs font-bold tracking-[0.4em] uppercase mb-4">
              <span className="h-[1px] w-8 bg-slate-700"></span>
              <span>Architected by SonicDNA Core</span>
              <span className="h-[1px] w-8 bg-slate-700"></span>
            </div>
            <div className="text-[10px] text-slate-600 font-mono">
              SECURE AUDIO DECONSTRUCTION • GEMINI 3.8 MULTIMODAL PIPELINE • CLIENT ENCRYPTION
            </div>
          </footer>
        </section>
      </main>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-in fade-in duration-200">
          <div className="glass max-w-md w-full rounded-2xl p-6 border border-white/10 relative shadow-2xl bg-[#090b1e]">
            <button 
              onClick={() => setIsSettingsOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
            
            <div className="flex items-center space-x-3 mb-4">
              <div className="p-2.5 rounded-xl bg-cyan-500/20 text-cyan-400">
                <Key size={20} />
              </div>
              <div>
                <h3 className="font-bold text-lg text-white">Gemini API & Model Settings</h3>
                <p className="text-xs text-slate-400">Configure your model and API key for audio analysis</p>
              </div>
            </div>

            <div className="space-y-4 mt-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-mono text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Key size={14} className="text-cyan-400" />
                    <span>Gemini API Key</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => loadModelsForKey()}
                    disabled={isFetchingModels}
                    className="flex items-center gap-1 text-[11px] font-mono text-cyan-400 hover:text-cyan-300 disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw size={12} className={isFetchingModels ? 'animate-spin' : ''} />
                    <span>{isFetchingModels ? 'Memeriksa...' : 'Deteksi Model'}</span>
                  </button>
                </div>
                <input 
                  type="password" 
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full px-4 py-3 rounded-xl bg-black/50 border border-white/10 text-white font-mono text-sm focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-slate-400 mb-2 uppercase tracking-wider flex items-center gap-1.5">
                  <Cpu size={14} className="text-cyan-400" />
                  <span>Gemini Model {availableModels.length > 0 ? `(${availableModels.length} Tersedia)` : ''}</span>
                </label>
                <select
                  value={modelInput}
                  onChange={(e) => setModelInput(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-black/50 border border-white/10 text-white font-mono text-sm focus:outline-none focus:border-cyan-500 transition-colors"
                >
                  {availableModels.length > 0 ? (
                    availableModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id}{m.id === DEFAULT_GEMINI_MODEL ? ' (Recommended)' : ''}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="gemini-3.8-flash">gemini-3.8-flash (Recommended)</option>
                      <option value="gemini-3.5-flash">gemini-3.5-flash</option>
                      <option value="gemini-3.1-flash">gemini-3.1-flash</option>
                      <option value="gemini-3.1-pro">gemini-3.1-pro</option>
                      <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                      <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                      <option value="gemini-1.5-flash">gemini-1.5-flash</option>
                    </>
                  )}
                </select>
                {modelFetchInfo && (
                  <p className="text-[11px] font-mono text-emerald-400 mt-1.5">{modelFetchInfo}</p>
                )}
                {modelFetchError && (
                  <p className="text-[11px] font-mono text-rose-400 mt-1.5">{modelFetchError}</p>
                )}
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Your key and model choice are stored locally in your browser session.
              </p>

              {keyTestSuccess && (
                <div className="flex items-start space-x-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-lg font-mono">
                  <ShieldCheck size={16} className="shrink-0 mt-0.5" />
                  <span>{keyTestSuccess}</span>
                </div>
              )}

              {keyTestError && (
                <div className="flex items-start space-x-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-lg font-mono break-words">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span>{keyTestError}</span>
                </div>
              )}

              {keySavedNotification && (
                <div className="flex items-center space-x-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-lg">
                  <Check size={16} />
                  <span>Settings saved successfully!</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleTestApiKey}
                  disabled={isTestingKey}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 text-cyan-400 border border-cyan-500/30 disabled:opacity-50 transition-all"
                >
                  {isTestingKey ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <ShieldCheck size={14} />
                  )}
                  <span>{isTestingKey ? 'Menguji...' : 'Uji API Key'}</span>
                </button>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setIsSettingsOpen(false)}
                    className="px-4 py-2 rounded-lg text-xs font-bold text-slate-400 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveSettings}
                    className="px-5 py-2 rounded-lg text-xs font-bold bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20 hover:scale-105 transition-all"
                  >
                    Save Configuration
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
