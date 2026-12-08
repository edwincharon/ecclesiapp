// EcclesiApp · se ejecuta en Firebase cada vez que alguien agenda una cita.
// 1) Envía un aviso push al celular del sacerdote o diácono (y al personal de la parroquia).
// 2) Si la persona escribió su correo, le envía el recibo (con la extensión "Trigger Email").
const {onDocumentCreated} = require('firebase-functions/v2/firestore');
const {initializeApp} = require('firebase-admin/app');
const {getFirestore, FieldValue} = require('firebase-admin/firestore');
const {getMessaging} = require('firebase-admin/messaging');

initializeApp();
const db = getFirestore();

const SERV = {conf: 'Confesión', dir: 'Dirección Espiritual', unc: 'Unción de los Enfermos', c_bau: 'Certificado de Bautismo', c_pc: 'Certificado de Primera Comunión', c_conf: 'Certificado de Confirmación', c_mat: 'Certificado de Matrimonio'};
const DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const fecha = s => { const [y,m,d] = s.split('-').map(Number); const t = new Date(Date.UTC(y,m-1,d)); return `${DIAS[t.getUTCDay()]} ${d} de ${MESES[m-1]}`; };
const hora = t => { let [h,m] = t.split(':').map(Number); const ap = h >= 12 ? 'p.m.' : 'a.m.'; h = h % 12 || 12; return `${h}:${String(m).padStart(2,'0')} ${ap}`; };
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

exports.nuevaCita = onDocumentCreated({document: 'bookings/{id}', region: 'us-east1'}, async event => {
  const b = event.data && event.data.data();
  if (!b) return;
  const servicio = SERV[b.serv] || 'Cita';
  const cuando = `${fecha(b.date)}, ${hora(b.time)}`;
  const recibo = String(b.id || event.params.id).slice(-8).toUpperCase();

  // 1) Aviso push al personal de la parroquia que tenga avisos encendidos
  const staff = await db.collection('staff').where('p', '==', b.p).get();
  const tokens = [];
  const dueño = {};
  staff.forEach(d => {
    const s = d.data();
    if (s.notify === false) return;
    const para = !s.prId || s.prId === 'all' || !b.pr || b.pr === s.prId;
    if (!para) return;
    (s.tokens || []).forEach(t => { tokens.push(t); dueño[t] = d.id; });
  });
  if (tokens.length) {
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      notification: {title: `Nueva cita · ${servicio}`, body: `${cuando}${b.prName ? ' · ' + b.prName : ''}`},
      webpush: {fcmOptions: {link: './'}, notification: {icon: 'icon-192.png', tag: 'cita-' + recibo}}
    });
    // Quita los celulares que ya no reciben avisos
    const malos = [];
    res.responses.forEach((r, i) => {
      const code = r.error && r.error.code;
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') malos.push(tokens[i]);
    });
    await Promise.all(malos.map(t => db.doc('staff/' + dueño[t]).update({tokens: FieldValue.arrayRemove(t)})));
  }

  // 2) Recibo por correo para la persona que agendó
  if (b.email) {
    const filas = [
      ['Servicio', servicio], ['Parroquia', b.pName], ['Día', fecha(b.date)], ['Hora', hora(b.time)],
      String(b.serv).startsWith('c_') ? ['Lugar', 'Oficina parroquial (traiga identificación con foto)'] : ['Sacerdote', b.prName || 'El sacerdote disponible'], ['Nombre', b.name], ['Teléfono', b.phone], ['Recibo', recibo]
    ];
    await db.collection('mail').add({
      to: b.email,
      message: {
        subject: `Su cita de ${servicio} · ${cuando}`,
        text: `Su solicitud de cita fue recibida.\n\n${filas.map(([k,v]) => `${k}: ${v}`).join('\n')}\n\nLa parroquia le avisará al teléfono si hace falta algún cambio.\n\nEcclesiApp`,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1d1724">
          <h2 style="color:#4a2a6a;margin:0 0 8px">Su cita fue solicitada</h2>
          <p>La parroquia recibió su solicitud. Le avisarán al teléfono si hace falta algún cambio.</p>
          <table style="border-collapse:collapse;width:100%">${filas.map(([k,v]) => `<tr><td style="padding:6px 0;color:#655c70">${esc(k)}</td><td style="padding:6px 0;font-weight:bold">${esc(v)}</td></tr>`).join('')}</table>
          <p style="color:#655c70;font-size:13px;margin-top:18px">EcclesiApp · Agenda tus sacramentos en tu parroquia</p></div>`
      }
    });
  }
});
