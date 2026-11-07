
import React from 'react';
import { MusicAnalysis } from '../../types';
import { GlassPanel } from '../ui/GlassPanel';
import { 
  Activity, 
  Music, 
  Zap, 
  Layers, 
  Mic2, 
  Mic, 
  Maximize2, 
  Share2, 
  Copy,
  Layout
} from 'lucide-react';

interface AnalysisResultProps {
  analysis: MusicAnalysis;
}

export const AnalysisResult: React.FC<AnalysisResultProps> = ({ analysis }) => {
  const stats = [
    { label: 'Genre', value: analysis.genre, icon: Music, color: 'text-cyan-400' },
    { label: 'Energy', value: analysis.energy, icon: Zap, color: 'text-yellow-400' },
    { label: 'Mood', value: analysis.mood, icon: Activity, color: 'text-purple-400' },
  ];

  const details = [
    { title: 'Song Structure', content: analysis.songStructure, icon: Layout },
    { title: 'Tempo & Rhythm', content: analysis.tempoRhythm, icon: Activity },
    { title: 'Harmony DNA', content: analysis.harmonyDna, icon: Music },
    { title: 'Melody Style', content: analysis.melodyStyle, icon: Maximize2 },
    { title: 'Sound Design', content: analysis.soundDesign, icon: Layers },
    { title: 'Vocal Profile', content: analysis.vocalProfile, icon: Mic2 },
    { title: 'Mixing Style', content: analysis.mixingStyle, icon: Mic },
  ];

  const copyToClipboard = () => {
    navigator.clipboard.writeText(analysis.styleRecreationGuide);
    alert('Blueprint copied to clipboard!');
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Quick Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {stats.map((stat, idx) => (
          <GlassPanel key={idx} className="flex items-center space-x-4 border-l-4 border-l-cyan-500/50">
            <div className={`p-3 rounded-xl bg-white/5 ${stat.color}`}>
              <stat.icon size={24} />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{stat.label}</p>
              <p className="text-lg font-bold text-white">{stat.value}</p>
            </div>
          </GlassPanel>
        ))}
      </div>

      {/* Main Analysis Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {details.map((detail, idx) => (
          <GlassPanel key={idx} title={detail.title}>
            <div className="flex items-start space-x-3">
              <div className="mt-1 p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
                <detail.icon size={18} />
              </div>
              <p className="text-slate-300 leading-relaxed font-mono text-sm">
                {detail.content}
              </p>
            </div>
          </GlassPanel>
        ))}
      </div>

      {/* Style Recreation Guide Blueprint */}
      <GlassPanel className="bg-gradient-to-br from-indigo-900/20 to-purple-900/20 border-indigo-500/30">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-400">
              <Share2 size={24} />
            </div>
            <h2 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-purple-400">
              STYLE RECREATION GUIDE
            </h2>
          </div>
          <button 
            onClick={copyToClipboard}
            className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold transition-all border border-white/10 group"
          >
            <Copy size={14} className="group-hover:text-cyan-400" />
            <span>COPY PROMPT</span>
          </button>
        </div>
        
        <div className="p-6 rounded-xl bg-black/40 border border-white/5 font-mono text-sm leading-loose text-slate-300 italic">
          "{analysis.styleRecreationGuide}"
        </div>
        
        <div className="mt-4 flex items-center justify-center space-x-2">
          <div className="h-[1px] flex-grow bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent"></div>
          <p className="text-[10px] text-slate-500 uppercase tracking-[0.2em] font-bold">SonicDNA System v2.5</p>
          <div className="h-[1px] flex-grow bg-gradient-to-r from-transparent via-purple-500/50 to-transparent"></div>
        </div>
      </GlassPanel>
    </div>
  );
};
