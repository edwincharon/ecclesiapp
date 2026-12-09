// EcclesiApp · funciones del servidor (necesitan el plan Blaze de Firebase).
// nuevaCita: aviso push al clero y recibo por correo al feligrés.
// recordatorios: correo un día antes y una hora antes, con botones "Confirmo" / "No puedo ir".
// responder: recibe la respuesta de esos botones.
// canceladaPorParroquia: avisa por correo cuando la parroquia cancela una cita.
// limpieza: borra las citas de hace más de un año (los certificados se conservan).
//
// REGION debe ser la misma ubicación de su base de datos Firestore (por ejemplo us-east1 o nam5 → us-central1).
const REGION = 'us-east1';
const {onDocumentCreated, onDocumentUpdated} = require('firebase-functions/v2/firestore');
const {onSchedule} = require('firebase-functions/v2/scheduler');
const {onRequest} = require('firebase-functions/v2/https');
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

exports.nuevaCita = onDocumentCreated({document: 'bookings/{id}', region: REGION}, async event => {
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


/* ---------- recordatorios ---------- */
const PR = -4; // Puerto Rico: UTC-4 todo el año
const cuandoMs = b => { const [y,m,d] = b.date.split('-').map(Number); const [h,mi] = b.time.split(':').map(Number); return Date.UTC(y,m-1,d,h-PR,mi); };
const ymdPR = ms => new Date(ms + PR*3600e3).toISOString().slice(0,10);
const respUrl = (b, r) => `https://${REGION}-${process.env.GCLOUD_PROJECT}.cloudfunctions.net/responder?id=${encodeURIComponent(b.id)}&t=${encodeURIComponent(b.tok||'')}&r=${r}`;

exports.recordatorios = onSchedule({schedule: 'every 30 minutes', timeZone: 'America/Puerto_Rico', region: REGION}, async () => {
  const now = Date.now();
  const q = await db.collection('bookings').where('date', 'in', [ymdPR(now), ymdPR(now + 864e5)]).get();
  for (const doc of q.docs) {
    const b = doc.data();
    if (!b.email || String(b.serv).startsWith('c_')) continue;
    const left = cuandoMs(b) - now;
    let tipo = null;
    if (left > 0 && left <= 75*60e3 && !b.rem1) tipo = 'rem1';
    else if (left > 75*60e3 && left <= 24.5*3600e3 && !b.rem24) tipo = 'rem24';
    if (!tipo) continue;
    const slot = await db.doc('slots/' + b.slot).get();
    if (!slot.exists || slot.data().status === 'cancelada') continue;
    const servicio = SERV[b.serv] || 'Cita';
    const cuando = `${fecha(b.date)}, ${hora(b.time)}`;
    const btn = (href, txt, bg) => `<a href="${href}" style="display:inline-block;padding:12px 18px;border-radius:10px;background:${bg};color:#fff;text-decoration:none;font-weight:bold;margin:4px 6px 4px 0">${txt}</a>`;
    await db.collection('mail').add({
      to: b.email,
      message: {
        subject: `${tipo === 'rem1' ? 'En una hora' : 'Mañana'}: su cita de ${servicio}`,
        text: `Le recordamos su cita de ${servicio} en ${b.pName}: ${cuando}.\nConfirmo que voy: ${respUrl(b,'si')}\nNo puedo ir: ${respUrl(b,'no')}\n\nEcclesiApp`,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1d1724">
          <h2 style="color:#4a2a6a;margin:0 0 8px">Recordatorio de su cita</h2>
          <p><b>${esc(servicio)}</b><br>${esc(b.pName)}<br>${esc(cuando)}${b.prName ? '<br>' + esc(b.prName) : ''}</p>
          ${!slot.data().asiste ? `<p>¿Va a poder ir?</p>${btn(respUrl(b,'si'),'Confirmo que voy','#1f6b45')}${btn(respUrl(b,'no'),'No puedo ir','#b3122b')}` : '<p>Gracias por confirmar que va.</p>'}
          <p style="color:#655c70;font-size:13px;margin-top:18px">EcclesiApp · Agenda tus sacramentos en tu parroquia</p></div>`
      }
    });
    await doc.ref.update({[tipo]: true});
  }
});

exports.responder = onRequest({region: REGION}, async (req, res) => {
  const {id, t, r} = req.query;
  const page = (title, msg) => res.set('Content-Type','text/html; charset=utf-8').send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>EcclesiApp</title><div style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;padding:0 20px;color:#1d1724"><h2 style="color:#4a2a6a">${title}</h2><p>${msg}</p></div>`);
  if (!id || !t) return page('Enlace no válido', 'Abra EcclesiApp para ver su cita.');
  const bs = await db.doc('bookings/' + String(id)).get();
  if (!bs.exists || !bs.data().tok || bs.data().tok !== String(t)) return page('Enlace no válido', 'Abra EcclesiApp para ver su cita.');
  const b = bs.data();
  const ref = db.doc('slots/' + b.slot), sl = await ref.get();
  if (!sl.exists || sl.data().status === 'cancelada') return page('Cita cancelada', 'Esta cita ya estaba cancelada. Puede hacer otra reserva en EcclesiApp.');
  if (r === 'no') { await ref.update({status: 'cancelada'}); return page('Cita cancelada', 'Gracias por avisar. La parroquia ya sabe que no podrá ir. Puede hacer otra reserva cuando guste.'); }
  await ref.update({asiste: true});
  return page('¡Gracias!', `Confirmó que va a su cita de ${esc(SERV[b.serv] || 'Cita')}: ${esc(fecha(b.date))}, ${esc(hora(b.time))}. Le esperamos.`);
});

exports.canceladaPorParroquia = onDocumentUpdated({document: 'slots/{id}', region: REGION}, async event => {
  const a = event.data.before.data(), n = event.data.after.data();
  if (!a || !n || a.status === 'cancelada' || n.status !== 'cancelada' || n.cby !== 'parroquia') return;
  const q = await db.collection('bookings').where('slot', '==', event.params.id).limit(1).get();
  if (q.empty) return;
  const b = q.docs[0].data();
  if (!b.email) return;
  const servicio = SERV[b.serv] || 'Cita';
  await db.collection('mail').add({
    to: b.email,
    message: {
      subject: `Su cita de ${servicio} fue cancelada por la parroquia`,
      text: `Lamentamos informarle que la parroquia canceló su cita de ${servicio} del ${fecha(b.date)}, ${hora(b.time)}${n.motivo ? '. Motivo: ' + n.motivo : ''}.\nPuede hacer otra reserva en EcclesiApp.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1d1724"><h2 style="color:#b3122b;margin:0 0 8px">Su cita fue cancelada</h2>
        <p>La parroquia canceló su cita de <b>${esc(servicio)}</b> del ${esc(fecha(b.date))}, ${esc(hora(b.time))} en ${esc(b.pName)}.${n.motivo ? '<br>Motivo: ' + esc(n.motivo) : ''}</p>
        <p>Disculpe la molestia. Puede hacer otra reserva en EcclesiApp cuando guste.</p></div>`
    }
  });
});

/* ---------- limpieza anual ---------- */
exports.limpieza = onSchedule({schedule: 'every day 03:15', timeZone: 'America/Puerto_Rico', region: REGION}, async () => {
  const limite = ymdPR(Date.now() - 365 * 864e5);
  const q = await db.collection('bookings').where('date', '<', limite).limit(400).get();
  const batch = db.batch(); let n = 0;
  q.docs.forEach(d => { const b = d.data(); if (String(b.serv).startsWith('c_')) return; batch.delete(d.ref); if (b.slot) batch.delete(db.doc('slots/' + b.slot)); n++; });
  if (n) await batch.commit();
  console.log('Citas borradas:', n);
});
