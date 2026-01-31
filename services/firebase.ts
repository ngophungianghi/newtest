
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyAsUOftlzpA-UMWprBkyd7_bup4dGFjBkM",
  authDomain: "ghichudammay.firebaseapp.com",
  projectId: "ghichudammay",
  storageBucket: "ghichudammay.firebasestorage.app",
  messagingSenderId: "61643447810",
  appId: "1:61643447810:web:ee7348c8d59c02b90c911b",
  measurementId: "G-N8G5NHQ99R"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
