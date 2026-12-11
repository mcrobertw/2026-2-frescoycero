const firebaseConfig = {
  apiKey: "AIzaSyClXATACHMU3Ytd3YNYJXUQ2CsSU1Vy9fc",
  authDomain: "frescoycero.firebaseapp.com",
  projectId: "frescoycero",
  messagingSenderId: "264024498465",
  appId: "1:264024498465:web:4b9280731759184d715e60"
};

// Cloudinary (para las imágenes)
const CLOUDINARY_NOMBRE = "pqgvzuia";
const CLOUDINARY_PRESET = "frescoycero";

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();