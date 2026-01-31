
import { Note } from '../types';
import { db } from './firebase';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  setDoc, 
  doc, 
  deleteDoc,
  orderBy
} from 'firebase/firestore';

export const apiService = {
  fetchNotes: async (userId: string): Promise<Note[]> => {
    try {
      const notesRef = collection(db, 'notes');
      // Query notes for the specific user
      const q = query(notesRef, where("userId", "==", userId));
      
      const querySnapshot = await getDocs(q);
      const notes: Note[] = [];
      querySnapshot.forEach((doc) => {
        notes.push(doc.data() as Note);
      });
      
      // Sort in client or use composite index in Firestore (requires creating index in console)
      return notes.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (error) {
      console.error("Error fetching notes:", error);
      throw error;
    }
  },

  syncNote: async (userId: string, note: Note): Promise<void> => {
    try {
      // Use setDoc to create or overwrite the note document based on note.id
      await setDoc(doc(db, "notes", note.id), {
        ...note,
        userId: userId // Ensure userId is always consistent
      });
    } catch (error) {
      console.error("Error syncing note:", error);
      throw error;
    }
  },

  deleteNote: async (userId: string, noteId: string): Promise<void> => {
    try {
      await deleteDoc(doc(db, "notes", noteId));
    } catch (error) {
      console.error("Error deleting note:", error);
      throw error;
    }
  }
};
