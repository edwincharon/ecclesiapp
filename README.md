# EcclesiApp · app web (PWA)

Agenda de citas para las parroquias: **Confesión**, **Dirección Espiritual** y **Unción de los Enfermos**.
Funciona en cualquier celular y se puede instalar en la pantalla de inicio, sin App Store.

## Qué incluye
- `index.html`: toda la app (Reservar, Mis citas y Panel Parroquial).
- `firebase-config.js`: aquí se pega la configuración de Firebase. Mientras esté en `null`, la app funciona en **modo de demostración** (todo se guarda solo en ese celular).
- `manifest.webmanifest`, `icon-192.png`, `icon-512.png`: permiten instalarla como app.
- `sw.js`: hace que funcione sin conexión y recibe los avisos push.
- `firestore.rules`: las reglas de seguridad de la base de datos.
- `functions/`: el código que envía los avisos push al clero y el recibo por correo (opcional, paso 9).
- `firebase.json` y `firestore.indexes.json`: solo se usan al instalar las funciones.

---

## 1. Publicar en GitHub Pages
1. En GitHub, crea un repositorio nuevo llamado `ecclesiapp` (público).
2. Toca **Add file → Upload files** y sube **todos** los archivos de esta carpeta, incluida la carpeta `functions`.
3. En el repositorio: **Settings → Pages → Source: "Deploy from a branch"**, rama `main`, carpeta `/ (root)` → Save.
4. En unos minutos la app estará en `https://edwincharon.github.io/ecclesiapp/`.

En este punto la app ya abre, pero en modo de demostración. Para que las citas lleguen a la parroquia, sigue con Firebase.

## 2. Crear el proyecto de Firebase
1. Entra a https://console.firebase.google.com y crea un proyecto nuevo, por ejemplo `EcclesiApp`. Google Analytics no hace falta.
   (Usa un proyecto aparte del Pasaporte de Misas para que las cuentas y las reglas no se mezclen.)

## 3. Activar las cuentas
1. **Authentication → Comenzar → Método de acceso**. Activa:
   - **Correo electrónico/contraseña** (para sacerdotes, diáconos y secretarios/as).
   - **Anónimo** (para que los feligreses reserven sin crear cuenta).
2. **Authentication → Configuración → Dominios autorizados** → añade `edwincharon.github.io`.
3. Opcional: **Authentication → Plantillas** → "Restablecimiento de contraseña" → cambia el idioma a Español.

## 4. Crear la base de datos
1. **Firestore Database → Crear base de datos** → modo de producción → ubicación `us-east1`.
2. Pestaña **Reglas** → borra lo que hay, pega todo el contenido de `firestore.rules` y toca **Publicar**.

## 5. Código de invitación
En **Firestore → Datos**:
1. **Iniciar colección** → ID: `config`.
2. ID del documento: `invitacion` → campo `codigo` (texto) = tu código, por ejemplo `ARECIBO2027` (en MAYÚSCULAS).

Ese es el código que le das al clero y a las secretarías para crear su cuenta. No lo subas a GitHub.

## 6. Conectar la app con Firebase
1. **Configuración del proyecto** (engranaje) → **Tus apps** → icono `</>` (Web) → registra la app con el nombre `EcclesiApp`.
2. Copia el objeto `firebaseConfig` que aparece.
3. En GitHub abre `firebase-config.js` → lápiz (editar) → cambia `self.FIREBASE_CONFIG = null;` por:
   ```js
   self.FIREBASE_CONFIG = { apiKey: "…", authDomain: "…", projectId: "…", storageBucket: "…", messagingSenderId: "…", appId: "…" };
   ```
4. **Commit changes**. En un par de minutos la app deja de decir "Modo de demostración".

## 7. Crear el Administrador
1. Abre la app → **Panel Parroquial → Crear cuenta** → llena tus datos con el código de invitación (escoge "Sacerdote" o "Secretario/a parroquial").
2. En **Firestore → Datos → staff**, abre el documento con tu nombre y cambia el campo `rol` a `Administrador`.
3. Cierra sesión y vuelve a entrar. Ahora puedes abrir cualquier parroquia y entrar a **Diócesis, parroquias y cuentas**.

Por seguridad nadie puede escoger "Administrador" al crear su cuenta: solo se asigna desde Firestore.

## 8. Cómo se usa
- **Feligreses**: abren la app, escogen diócesis, parroquia, servicio, sacerdote, día y hora. Pueden añadir la cita a Google Calendar y verla en **Mis citas**.
  Para instalarla: en iPhone, Safari → Compartir → "Añadir a pantalla de inicio"; en Android, menú ⋮ → "Instalar app".
- **Clero y secretarías**: **Panel Parroquial** → entran con correo, contraseña y su PIN de 6 números. Ahí confirman citas, ponen el teléfono, los sacerdotes y diáconos, los horarios y los días libres.
- **Olvidé mi contraseña**: la app envía un enlace al correo para escoger una contraseña nueva.
- **Regla fija**: los sábados desde las 12:00 del mediodía y los domingos no se reciben citas.

### Administrar cuentas
- En la app: **Diócesis, parroquias y cuentas → Cuentas → Borrar cuenta** quita el acceso al panel.
- Para borrarla del todo, elimina también el usuario en **Firebase → Authentication → Usuarios**.
- Para cambiar el código de invitación: en la app (Administrador) o en **Firestore → config → invitacion → codigo**.

---

## 9. Avisos push y recibo por correo (opcional)
Esto necesita el plan **Blaze** de Firebase (pago por uso). Con el uso de una diócesis normalmente queda dentro de lo gratis, pero Google pide una tarjeta para activarlo. Sin este paso la app funciona igual: el clero ve un aviso dentro del panel cuando está abierto.

### 9a. Cambiar al plan Blaze
Consola de Firebase → abajo a la izquierda **Spark → Actualizar → Blaze**. Recomendado: pon una alerta de presupuesto de $1.

### 9b. Clave para avisos push
1. **Configuración del proyecto → Cloud Messaging → Certificados push web → Generar par de claves**.
2. Copia la clave y pégala en `firebase-config.js`:
   ```js
   self.FIREBASE_VAPID_KEY = "BEl…";
   ```

### 9c. Recibo por correo
1. **Extensions** → busca **Trigger Email from Firestore** → Instalar.
2. Cuando pida los datos:
   - *Email documents collection*: `mail`
   - *SMTP connection URI*: si usas Gmail, crea una "contraseña de aplicación" en tu cuenta de Google y escribe `smtps://TU-CORREO@gmail.com:CONTRASEÑA-DE-APLICACION@smtp.gmail.com:465`
   - *Default FROM address*: `EcclesiApp <TU-CORREO@gmail.com>`
   - Ubicación: `us-east1`.

### 9d. Instalar las funciones (sin instalar nada en tu computadora)
Las funciones son: aviso push y recibo al agendar, **recordatorios** por correo un día antes y una hora antes (con los botones "Confirmo que voy" / "No puedo ir"), aviso por correo cuando la parroquia cancela una cita, y la **limpieza** automática de citas de hace más de un año.
Antes de instalarlas, revise en `functions/index.js` la línea `const REGION = 'us-east1';`: debe coincidir con la ubicación de su Firestore (si su base de datos dice `nam5`, cambie a `us-central1`).

1. Entra a https://console.cloud.google.com, escoge el proyecto `EcclesiApp` y abre **Cloud Shell** (icono `>_` arriba a la derecha).
2. Escribe, una línea a la vez:
   ```
   git clone https://github.com/edwincharon/ecclesiapp.git
   cd ecclesiapp
   npm install -g firebase-tools
   firebase login --no-localhost
   firebase use --add        (escoge tu proyecto)
   cd functions && npm install && cd ..
   firebase deploy --only functions
   ```
3. Cuando termine, cada cita nueva envía:
   - un aviso al celular de los sacerdotes, diáconos y secretarías de esa parroquia que tocaron **"Recibir avisos en este celular"** en Panel Parroquial → Citas;
   - el recibo al correo de la persona, si lo escribió.

**iPhone**: los avisos solo llegan si la app está instalada en la pantalla de inicio (iOS 16.4 o más reciente).


## 10. App Check (opcional, recomendado)
Evita que alguien use su base de datos desde fuera de la app.
1. Entre a https://www.google.com/recaptcha/admin, cree una clave **reCAPTCHA v3** con el dominio `edwincharon.github.io` y copie la **clave de sitio**.
2. Firebase → **App Check** → Apps → su app web → **reCAPTCHA v3** → pegue la **clave secreta** y guarde.
3. En `firebase-config.js` ponga `self.APPCHECK_SITE_KEY = "SU-CLAVE-DE-SITIO";`.
4. Espere un día usando la app y, en App Check, toque **Aplicar** (Enforce) para Firestore.

## 11. Qué incluye la app
- **Feligreses:** reservar por parroquia, horarios sin cita, "Cómo llegar", preparación para la confesión, Google Calendar, recordatorios, estado del certificado y descarga del certificado en PDF.
- **Panel Parroquial:** citas, vista de la **semana**, agenda del día en PDF, "Hoy no puedo atender", certificados (llenar, generar PDF con escudo, firma y sello, registro en Excel), datos, horarios, días libres, **código QR** y afiche de la parroquia.
- **Administrador:** diócesis, parroquias, cuentas, código de invitación, **estadísticas** y lista de parroquias por configurar.
- **Ordo:** el color litúrgico sale del Ordo. Para los años nuevos, la app lee el Ordo publicado en la página de la Liturgia de las Horas (`https://edwincharon.github.io/liturgia-de-las-horas/`).
- **Privacidad:** la página "Cómo cuidamos sus datos" está al pie de la app.

Cada vez que cambie `firestore.rules`, vuelva a pegarlas en Firestore → Reglas → Publicar.
