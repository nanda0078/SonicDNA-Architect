
export interface MusicAnalysis {
  songStructure: string;
  tempoRhythm: string;
  harmonyDna: string;
  melodyStyle: string;
  soundDesign: string;
  vocalProfile: string;
  mixingStyle: string;
  styleRecreationGuide: string;
  genre: string;
  mood: string;
  energy: 'Low' | 'Medium' | 'High' | 'Rising' | 'Falling';
}

export interface AudioMetadata {
  name: string;
  size: number;
  type: string;
  duration?: number;
}

export enum AppState {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  ANALYZING = 'ANALYZING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}
