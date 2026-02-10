export interface UserDetails {
  name: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth?: string;
  placeOfBirth?: string;
  profession?: string; // Added profession
  age?: number; // Added for Quick Mode
  problem?: string; // Added specific problem/worry
  generateImage?: boolean; // Whether to generate prophecy image (default true)
  premium?: boolean; // Use premium (pro) models for higher quality generation
  photo?: string; // Base64 JPEG of captured webcam photo
}

export enum AppState {
  INPUT = 'INPUT',
  GENERATING_TEXT = 'GENERATING_TEXT',
  GENERATING_AUDIO = 'GENERATING_AUDIO',
  READY_TO_PLAY = 'READY_TO_PLAY',
  PLAYING = 'PLAYING',
  ERROR = 'ERROR'
}

export interface Session {
  id: string;
  userDetails: UserDetails;
  status: 'pending' | 'generating' | 'ready' | 'playing' | 'completed' | 'failed';
  progress?: string;
  error?: string;
  createdAt: number;
  isPersisted: boolean;
}

export interface GenerationResult {
  text: string;
  audioBuffer: AudioBuffer | null;
}