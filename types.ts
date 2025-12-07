export interface UserDetails {
  name: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth?: string;
  placeOfBirth?: string;
  profession?: string; // Added profession
  age?: number; // Added for Quick Mode
  problem?: string; // Added specific problem/worry
}

export enum AppState {
  INPUT = 'INPUT',
  GENERATING_TEXT = 'GENERATING_TEXT',
  GENERATING_AUDIO = 'GENERATING_AUDIO',
  READY_TO_PLAY = 'READY_TO_PLAY',
  PLAYING = 'PLAYING',
  ERROR = 'ERROR'
}

export interface GenerationResult {
  text: string;
  audioBuffer: AudioBuffer | null;
}