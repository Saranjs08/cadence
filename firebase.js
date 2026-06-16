import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";

import {
  getFirestore,
  collection,
  addDoc,
  getDocs
}
from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC5U0ddcuxZg9GuNmBeuZQJpe831tGCaVw",
  authDomain: "cadence-813b4.firebaseapp.com",
  projectId: "cadence-813b4",
  storageBucket: "cadence-813b4.firebasestorage.app",
  messagingSenderId: "475014479508",
  appId: "1:475014479508:web:5852bd5005abf25304fe81",
  measurementId: "G-V4MXTWFBG7"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export {
  collection,
  addDoc,
  getDocs
};