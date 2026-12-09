// Configuración de Firebase para EcclesiApp (no es secreta).
// Proyecto de Firebase: EcclesiApp (ecclesiapp-8f373).
self.FIREBASE_CONFIG = {
  apiKey: "AIzaSyA_iwPBsLSwa8Sm_p48NkA0k4bne6COMd8",
  authDomain: "ecclesiapp-8f373.firebaseapp.com",
  projectId: "ecclesiapp-8f373",
  storageBucket: "ecclesiapp-8f373.firebasestorage.app",
  messagingSenderId: "309648385615",
  appId: "1:309648385615:web:57a497efd1efe090c8ac3a",
  measurementId: "G-B3W13XZ0ET"
};

// Clave para los avisos push (Firebase → Configuración del proyecto → Cloud Messaging →
// Certificados push web → "Par de claves"). Déjela en null si todavía no usa avisos.
self.FIREBASE_VAPID_KEY = null;

// App Check (opcional): clave de sitio de reCAPTCHA v3. Vea el README, paso 10. Déjela en null si no lo usa.
self.APPCHECK_SITE_KEY = null;
