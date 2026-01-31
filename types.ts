
export type NoteCategory = 'Personal' | 'Work' | 'Ideas' | 'Urgent' | 'Study';

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Note {
  id: string;
  userId: string;
  title: string;
  content: string;
  category: NoteCategory;
  updatedAt: number;
  isFavorite: boolean;
  tags: string[];
}

export enum ViewMode {
  GRID = 'GRID',
  LIST = 'LIST'
}

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error';
}
