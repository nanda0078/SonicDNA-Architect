
import React, { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { Play, Pause, SkipBack, Volume2 } from 'lucide-react';

interface WaveformProps {
  file: File | null;
  onDurationChange?: (duration: number) => void;
}

export const Waveform: React.FC<WaveformProps> = ({ file, onDurationChange }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const wavesurfer = useRef<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(0);

  useEffect(() => {
    if (!containerRef.current || !file) return;

    wavesurfer.current = WaveSurfer.create({
      container: containerRef.current,
      waveColor: '#4f46e5',
      progressColor: '#00F2FF',
      cursorColor: '#8A2BE2',
      barWidth: 2,
      barRadius: 3,
      responsive: true,
      height: 80,
      normalize: true,
      partialRender: true
    });

    const url = URL.createObjectURL(file);
    wavesurfer.current.load(url);

    wavesurfer.current.on('ready', () => {
      const dur = wavesurfer.current.getDuration();
      setTotalDuration(dur);
      onDurationChange?.(dur);
    });

    wavesurfer.current.on('audioprocess', () => {
      setCurrentTime(wavesurfer.current.getCurrentTime());
    });

    wavesurfer.current.on('play', () => setIsPlaying(true));
    wavesurfer.current.on('pause', () => setIsPlaying(false));

    return () => {
      if (wavesurfer.current) {
        wavesurfer.current.destroy();
      }
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const togglePlay = () => wavesurfer.current?.playPause();
  const stop = () => {
    wavesurfer.current?.stop();
    setIsPlaying(false);
  };

  const formatTime = (time: number) => {
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="w-full space-y-4">
      <div ref={containerRef} className="w-full" />
      
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button 
            onClick={togglePlay}
            className="w-12 h-12 flex items-center justify-center rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:scale-110 transition-transform neon-glow-cyan"
          >
            {isPlaying ? <Pause size={24} fill="white" /> : <Play size={24} fill="white" className="ml-1" />}
          </button>
          <button 
            onClick={stop}
            className="p-2 text-slate-400 hover:text-white transition-colors"
          >
            <SkipBack size={20} />
          </button>
          <div className="flex items-center space-x-2 text-xs font-mono text-slate-500">
            <span className="text-cyan-400">{formatTime(currentTime)}</span>
            <span>/</span>
            <span>{formatTime(totalDuration)}</span>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-slate-400">
          <Volume2 size={18} />
          <div className="w-24 h-1 bg-white/10 rounded-full overflow-hidden">
            <div className="w-3/4 h-full bg-cyan-400"></div>
          </div>
        </div>
      </div>
    </div>
  );
};
