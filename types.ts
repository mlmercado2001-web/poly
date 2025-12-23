
export interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: Date;
  isAudio?: boolean;
}

export interface UserProfile {
  name?: string;
  isAdult: boolean;
  confirmedAdult: boolean;
}

export enum AppView {
  WELCOME = 'welcome',
  CHAT = 'chat'
}

export enum ChatStep {
  START = 0,         // Just sent welcome, waiting for name
  CURIOSITY = 1,     // Received name, sent compliment + curiosity prompt
  LINK_SENT = 2      // Sent link
}
