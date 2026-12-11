/* La Corraina · tienda y gestión (GitHub Pages + Supabase) */
(async () => {
const CFG = window.LC_CONFIG || {};
const APP_URL = location.origin + location.pathname.replace(/index\.html$/, '');
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => Number(n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const fd = d => d ? new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';
const fdt = d => new Date(d).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fLong = d => new Date(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const r2 = v => Math.round(v * 100) / 100;
const num = v => parseFloat(String(v).replace(',', '.'));
const fx = v => v || v === 0 ? Number(v).toFixed(2).replace('.', ',') : '';
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const CAR = ['SEUR', 'Correos Express', 'Correos', 'MRW', 'GLS'];
const STL = { pendiente_pago: 'Pendiente de pago', pendiente_preparacion: 'Pendiente de preparación', preparado: 'Preparado', enviado: 'Enviado', incidencia: 'Enviado con incidencia', entregado: 'Entregado', cancelado: 'Cancelado' };
const STC = { pendiente_pago: 'nuevo', pendiente_preparacion: 'preparando', preparado: 'preparado', enviado: 'enviado', incidencia: 'incidencia', entregado: 'entregado', cancelado: 'cancelado' };
const SALE = ['pendiente_preparacion', 'preparado', 'enviado', 'incidencia', 'entregado'];
const ACT = { admin: 'Administrador', automatico: 'Automático', cliente: 'Cliente' };
const OA = { preparar: 'Pedido preparado', enviar: 'Pasar a enviado', incidencia: 'Incidencia', entregar: 'Entregado', cancelar: 'Cancelar pedido' };
const FROM = { preparar: ['pendiente_preparacion'], enviar: ['preparado', 'pendiente_preparacion'], incidencia: ['enviado', 'incidencia'], entregar: ['enviado', 'incidencia', 'preparado'], cancelar: ['pendiente_pago', 'pendiente_preparacion', 'preparado', 'enviado', 'incidencia'] };
const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { } } };

if (!CFG.url || !CFG.key || !window.supabase) {
  document.body.classList.add('out');
  $('#login').innerHTML = '<div class="lg"><div class="lgc"><h2>La tienda está en mantenimiento</h2><p>Vuelve a intentarlo en unos minutos.</p></div></div>';
  return;
}

// Enlaces de invitación / recuperación: guardamos el tipo antes de que Supabase limpie la URL
const H0 = location.hash, Q0 = new URLSearchParams(location.search);
const hp = new URLSearchParams(H0.replace(/^#/, ''));
const linkType = hp.get('type');           // invite | recovery | signup | magiclink
const linkErr = hp.get('error_description');
const sb = supabase.createClient(CFG.url, CFG.key, { auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true } });

const S = {
  me: null, guest: false, view: '', ltab: 'in', setpw: false,
  cats: [], prods: [], set: {}, orders: [], users: [], msgs: [], mail: [],
  cart: ls.get('lc-cart', {}), asClient: sessionStorage.getItem('lc-asc') === '1', gtok: ls.get('lc-gtok', []), gmsg: ls.get('lc-gmsg', null),
  cat: '', q: '', aq: '', uq: '', uf: 'todos', cq: '', oq: '', oc: '', ot: 'pend', og: false, et: 'prep', events: [], ho: '', hc: '', hq: '', hs: '', ha: '', hd1: '', hd2: '', hp: 0, pg: {}, dist: {}, pd: [], zt: '', zc: '', zn: '', zd1: '', zd2: '', zr: '', mt: 'conv', mq: '', mf: '', md1: '', md2: '', dy: new Date().getFullYear(), dm: '', gs: 'v', mk: '',
};
const saveCart = () => ls.set('lc-cart', S.cart);
const QTY = {}; const qv = id => QTY[id] || 1;
const SEL = new Set();
let busy = 0, DEFER = null;

// ---------- utilidades de datos ----------
const onOf = p => p.on_offer && p.offer_pct > 0;
const hasP = p => !!p && p.price != null && +p.price > 0;
const isDist = () => !!(S.me && S.me.role === 'distribuidor');
const dpc = p => isDist() ? +(S.dist[p.id] || 0) : 0;
const pvp = p => { const b = onOf(p) ? r2(p.price * (1 - p.offer_pct / 100)) : +p.price, d = dpc(p); return d ? r2(b * (1 - d / 100)) : b };
const ROLE = { admin: 'Administrador', cliente: 'Cliente', distribuidor: 'Distribuidor' };
const dists = () => (S.users || []).filter(u => u.role === 'distribuidor').sort((x, y) => (x.name || x.email).localeCompare(y.name || y.email));
const live = () => S.prods.filter(p => !p.deleted);
const prod = id => S.prods.find(p => p.id == id);
const catName = id => (S.cats.find(c => c.id == id) || {}).name || '';
const pcats = p => ((p.cat_ids && p.cat_ids.length) ? p.cat_ids : p.category_id ? [p.category_id] : []).map(Number);
const inCat = (p, id) => pcats(p).includes(+id);
const isLot = p => !!(p && p.components && p.components.length);
const lotTxt = p => (p.components || []).map(c => { const x = prod(c.id); return x ? c.qty + '× ' + x.name : '' }).filter(Boolean).join(', ');
const lotSum = p => r2((p.components || []).reduce((s, c) => { const x = prod(c.id); return s + (x ? pvp(x) * c.qty : 0) }, 0));
const admList = v => [...new Set(String(v || '').split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean))];
const distSum = p => { const ds = dists(); if (!ds.length) return ''; const v = ds.map(u => (S.pd.find(x => x.product_id === p.id && x.user_id === u.id) || {}).pct).filter(x => x !== undefined).map(Number), miss = ds.length - v.length; const mn = Math.min(...v), mx = Math.max(...v); return (v.length ? ` · Dto. distribuidor: ${mn === mx ? fx(mn).replace(',00', '') : fx(mn).replace(',00', '') + '–' + fx(mx).replace(',00', '')} %` : '') + (miss ? ` · <b style="color:var(--warn)">falta el descuento de ${miss} distribuidor${miss > 1 ? 'es' : ''}</b>` : '') };
const lpr = i => { const v = i.list_price ?? (prod(i.product_id) || {}).price ?? i.unit_price; return Math.max(+v, +i.unit_price) };
const odisc = o => { const its = items(o), web = r2(its.reduce((s, i) => s + lpr(i) * i.qty, 0)), fin = r2(its.reduce((s, i) => s + +i.unit_price * i.qty, 0)), d = r2(web - fin); return { web, fin, d, pct: web > 0 ? d / web * 100 : 0 } };
const pctTxt = x => (Math.round(x * 10) / 10).toLocaleString('es-ES') + ' %';
const buyerType = o => { const u = (S.users || []).find(x => o.user_id && x.id === o.user_id); return u && u.role === 'distribuidor' ? 'Distribuidor' : 'Cliente final' };
const discHTML = o => { const x = odisc(o); return (x.d > 0 ? `<div class="mini dsc">Precio web ${eur(x.web)} · dto. ${pctTxt(x.pct)} (−${eur(x.d)})</div>` : '<div class="mini">Sin descuento</div>') + `<div class="mini">${+o.ship_cost ? 'Envío ' + eur(o.ship_cost) : 'Envío gratis'}</div>` };
const SECRETS_URL = 'https://supabase.com/dashboard/project/mfvztzdodkzcvujwpxkn/functions/secrets';
const payReady = (st, mode) => !!(st && st.fuc && (mode === 'real' ? st.key : (st.keyTest || st.key)));
const loadPst = async () => { try { S.pst = await fn('pay-start', { action: 'status' }) } catch (e) { S.pst = { error: tr(e) } } if (S.view === 'pagos') render() };
const pstHTML = () => {
  const st = S.pst, mode = S.set.pay_mode === 'real' ? 'real' : 'pruebas';
  if (!st) return '<p class="mini">Comprobando la configuración de Redsys…</p>';
  if (st.error) return `<p class="err">No se pudo comprobar la configuración: ${esc(st.error)}</p>`;
  const it = (ok, t, d, opt) => `<li class="${ok ? 'ok' : opt ? 'opt' : 'no'}"><b>${ok ? '✓' : opt ? '·' : '✗'}</b><span>${t}${d ? `<span class="mini">${d}</span>` : ''}</span></li>`;
  const ready = payReady(st, mode), on = [S.set.card_on && 'el pago con tarjeta', S.set.bizum_on && 'el pago con Bizum'].filter(Boolean);
  return `<p class="pst-sum ${ready ? 'ok' : 'no'}">${ready ? `Lista para cobrar en modo <b>${mode}</b>.` : on.length ? `<b>Atención:</b> ${on.join(' y ').replace(/^el/, 'El')} ${on.length > 1 ? 'están activados' : 'está activado'} pero faltan los datos de Redsys. Los clientes pueden hacer el pedido, pero al pagar verán «El pago online aún no está configurado» y el pedido quedará pendiente de pago. ${on.length > 1 ? 'Desactívalos' : 'Desactívalo'} hasta tener los datos del banco.` : `Falta configuración para el modo <b>${mode}</b>: no se pueden activar los pagos todavía.`}</p>
  <ul class="pst">
   ${it(st.fuc && st.fucOk, 'Nº de comercio (REDSYS_FUC)', st.fuc ? (st.fucOk ? 'Guardado · termina en ' + esc(st.fucEnd) : 'Guardado, pero no tiene 9 cifras: revísalo') : 'Lo da el banco: 9 cifras')}
   ${it(true, 'Terminal (REDSYS_TERMINAL): ' + esc(st.terminal), 'Si el banco no indica otro, es el 1')}
   ${it(st.key, 'Clave del entorno real (REDSYS_KEY)', st.key ? 'Guardada' : 'Clave secreta SHA-256 que da el banco')}
   ${it(st.keyTest, 'Clave de pruebas (REDSYS_KEY_TEST)', st.keyTest ? 'Guardada' : 'Opcional: solo si el banco da una clave distinta para pruebas', true)}
   ${it(!!st.bizumTerminal, 'Bizum en terminal propio (REDSYS_BIZUM_TERMINAL)', st.bizumTerminal ? 'Terminal ' + esc(st.bizumTerminal) + (st.bizumKey ? ' con clave propia (REDSYS_BIZUM_KEY)' : ' con la misma clave') : 'Opcional: solo si el banco da un terminal aparte para Bizum. Si no, Bizum usa el de la tarjeta', true)}
   ${it(st.smtp, 'Correo de la tienda', st.smtp ? 'Configurado: el cliente recibe la confirmación del pago' : 'Sin configurar: los pagos funcionan pero no llegan correos')}
  </ul>
  <p class="mini" style="margin:8px 0 0">Los datos se guardan en <a href="${SECRETS_URL}" target="_blank" rel="noopener">Supabase → Edge Functions → Secrets</a> con esos nombres exactos. Al guardarlos, pulsa <button type="button" class="lnk" data-pstre>Comprobar de nuevo</button>.</p>
  <p class="mini" style="margin:6px 0 0">Dirección de notificación online (para el banco o el panel de Redsys): <code class="cpl">${esc(st.notifyUrl)}</code> <button type="button" class="lnk" data-cpy="${esc(st.notifyUrl)}">Copiar</button></p>`;
};
const catNames = p => pcats(p).map(catName).filter(Boolean).join(', ');
const LOGO = '<svg class="ph" viewBox="0 0 300 240" style="padding:14%;color:var(--ink)" aria-hidden="true"><use href="#logo"/></svg>';
const pic = p => p.images && p.images.length ? `<img class="ph" src="${esc(p.images[0])}" alt="" loading="lazy">` : LOGO;
const catPic = c => c.image_url ? `<img class="ph" src="${esc(c.image_url)}" alt="" loading="lazy">` : LOGO;
const realAdmin = () => !!(S.me && S.me.role === 'admin');
const isAdmin = () => realAdmin() && !S.asClient;
const role = () => isAdmin() ? 'admin' : 'cliente';
const isPend = o => o.status === 'pendiente_preparacion';
const paid = o => SALE.includes(o.status);
const dOn = o => o.deliver_on || (o.eta ? o.eta + 'T12:00' : null);
const trkHTML = o => o.tracking_url ? `<a href="${esc(o.tracking_url)}" target="_blank" rel="noopener">${esc(o.tracking || 'Seguir el envío')}</a>` : esc(o.tracking || '');
const nextActs = o => ({ pendiente_preparacion: ['preparar'], preparado: ['enviar'], enviado: ['incidencia', 'entregar'], incidencia: ['incidencia', 'entregar'] }[o.status] || []);
const oaBtn = (k, o, cls) => `<button class="btn ${cls || 'ghost'}" data-oa="${k}" data-oid="${o.id}">${k === 'incidencia' && o.status === 'incidencia' ? 'Nueva incidencia' : OA[k]}</button>`;
const waNum = s => { const d = String(s || '').replace(/\D/g, '').replace(/^00/, ''); return d.length === 9 ? '34' + d : d };
const items = o => o.order_items || [];
const itemsTxt = o => items(o).map(i => i.qty + '× ' + i.name).join(', ');
const units = o => items(o).reduce((a, i) => a + i.qty, 0);
const shipFor = s => s > 0 && !(+S.set.ship_free > 0 && s >= +S.set.ship_free) ? +S.set.ship_cost : 0;
const shipNote = () => `Envío a ${esc(S.set.ship_zone || 'península')}: ${+S.set.ship_cost ? eur(S.set.ship_cost) : 'gratis'}${+S.set.ship_cost && +S.set.ship_free > 0 ? `, gratis desde ${eur(S.set.ship_free)}` : ''}. Precios con IVA.`;
const cartQ = () => Object.values(S.cart).reduce((a, b) => a + b, 0);
const msgKey = () => S.me ? S.me.email : (S.gmsg && S.gmsg.email) || '';
const ERRS = [[/Invalid login credentials/i, 'Correo o contraseña incorrectos.'], [/banned/i, 'Esta cuenta está bloqueada. Contacta con La Corraina.'], [/Email not confirmed/i, 'Aún no has activado tu cuenta: abre el enlace que te enviamos por correo.'], [/rate limit|security purposes/i, 'Demasiados intentos. Espera un minuto y vuelve a probar.'], [/Password should be|weak/i, 'La contraseña es demasiado débil: usa al menos 8 caracteres.'], [/Failed to fetch|NetworkError/i, 'Sin conexión. Revisa tu internet.'], [/same.*password|different from the old/i, 'La nueva contraseña debe ser distinta de la anterior.']];
const tr = e => { const m = String(e && (e.message || e.error_description || e) || 'Error'); const x = ERRS.find(([r]) => r.test(m)); return x ? x[1] : m };
async function fn(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) { let m = error.message; try { const j = await error.context.json(); m = j.error || m } catch { } throw new Error(m) }
  if (data && data.error) throw new Error(data.error);
  return data;
}
const must = r => { if (r.error) throw r.error; return r.data };

// ---------- carga de datos ----------
async function loadCatalog() {
  const [c, p, s] = await Promise.all([
    sb.from('categories').select('*').order('position').order('id'),
    sb.from('products').select('*').order('id'),
    sb.from('settings').select('*').eq('id', 1).single()]);
  S.cats = must(c); S.prods = must(p); S.set = must(s);
  S.dist = {}; if (isDist()) { const dr = await sb.from('product_dist').select('product_id,pct').eq('user_id', S.me.id); S.dist = Object.fromEntries((dr.data || []).map(x => [x.product_id, +x.pct])) }
  for (const id in S.cart) { const x = prod(id); if (!x || x.deleted || !x.visible || !hasP(x)) delete S.cart[id] }
  saveCart();
}
async function loadAdmin() {
  const [o, m, ml, ev, pdr] = await Promise.all([
    sb.from('orders').select('*,order_items(*)').order('id', { ascending: false }),
    sb.from('messages').select('*').order('id'),
    sb.from('mail_log').select('*').order('id', { ascending: false }).limit(3000),
    sb.from('order_events').select('*').order('at', { ascending: false }).order('id', { ascending: false }).limit(5000),
    sb.from('product_dist').select('*')]);
  S.orders = must(o); S.msgs = must(m); S.mail = must(ml); S.events = ev.error ? [] : ev.data; S.pd = pdr.error ? [] : pdr.data;
  try { S.users = await fn('admin-users', { action: 'list' }) } catch (e) { S.users = []; toast(tr(e)) }
}
async function loadClient() {
  if (S.me) {
    S.orders = must(await sb.from('orders').select('*,order_items(*)').eq('user_id', S.me.id).order('id', { ascending: false }));
    S.msgs = must(await sb.from('messages').select('*').eq('thread', S.me.email).order('id'));
  } else {
    S.orders = []; S.msgs = [];
    if (S.gtok.length) {
      const [o, it] = await Promise.all([sb.rpc('guest_orders', { tokens: S.gtok }), sb.rpc('guest_order_items', { tokens: S.gtok })]);
      const its = must(it); S.orders = must(o).map(x => ({ ...x, order_items: its.filter(i => i.order_id === x.id) }));
    }
    if (S.gmsg && S.gmsg.tok) S.msgs = must(await sb.rpc('guest_messages', { tok: S.gmsg.tok }));
  }
}
async function loadAll() {
  busy++;
  try { await loadCatalog(); if (isAdmin()) await loadAdmin(); else await loadClient() }
  catch (e) { toast(tr(e)) }
  finally { busy--; }
}
async function loadProfile(user) {
  const { data } = await sb.from('profiles').select('*').eq('id', user.id).single();
  if (!data) return null;
  if (data.blocked) { await sb.auth.signOut(); return 'blocked' }
  sb.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', user.id).then(() => { });
  return data;
}

// ---------- plantillas ----------
const NAV = {
  admin: [['panel', 'Resumen de ventas', 'i-dash'], ['articulos', 'Artículos', 'i-stk'], ['categorias', 'Categorías', 'i-shop'], ['pedidos', 'Pedidos', 'i-ord'], ['envios', 'Envíos', 'i-env'], ['historial', 'Historial', 'i-hist'], ['clientes', 'Clientes', 'i-cli'], ['usuarios', 'Usuarios', 'i-usr'], ['bandeja', 'Mensajes', 'i-msg'], ['pagos', 'Pagos y envío', 'i-pay'], ['datos', 'Datos de contacto', 'i-home']],
  cliente: [['tienda', 'Tienda', 'i-shop'], ['cesta', 'Cesta', 'i-cart'], ['mis', 'Mis pedidos', 'i-ord'], ['mensajes', 'Mensajes', 'i-msg'], ['contacto', 'Contacto', 'i-cli']]
};
const navHTML = () => NAV[role()].map(([k, l, i]) => {
  const b = k === 'pedidos' ? S.orders.filter(isPend).length : k === 'cesta' ? cartQ() : k === 'bandeja' ? S.msgs.filter(m => m.sender === 'cliente' && !m.read).length : k === 'mensajes' ? S.msgs.filter(m => m.sender === 'admin' && !m.read).length : k === 'envios' ? S.orders.filter(o => o.status === 'preparado').length : 0;
  return `<button class="nv" data-go="${k}" ${S.view === k ? 'aria-current="page"' : ''}><svg><use href="#${i}"/></svg>${l}${b ? `<span class="bd">${b}</span>` : ''}</button>`
}).join('');
const userHTML = () => `<span class="ub"><b>${S.me ? esc(S.me.name || S.me.email) : 'Invitado'}</b><small>${S.me ? ROLE[S.me.role] || 'Cliente' : 'Sin registrar'}</small></span><span class="ubt">${realAdmin() ? `<button class="chip asc" data-asclient title="${S.asClient ? 'Volver al panel de administración' : 'Ver la tienda tal como la ve un cliente'}">${S.asClient ? 'Volver a admin' : 'Ver como cliente'}</button>` : ''}<button class="chip" data-logout>${S.me ? 'Salir' : 'Entrar'}</button></span>`;

const SOC = [['ig', 'Instagram'], ['fb', 'Facebook'], ['tt', 'TikTok'], ['xx', 'X (Twitter)'], ['yt', 'YouTube']];
const SOCPH = { ig: 'instagram.com/lacorraina', fb: 'facebook.com/lacorraina', tt: 'tiktok.com/@lacorraina', xx: 'x.com/lacorraina', yt: 'youtube.com/@lacorraina' };
const SOCD = { ig: /instagram\.com/i, fb: /facebook\.com|fb\.com/i, tt: /tiktok\.com/i, xx: /(^|\/\/|\.)(x|twitter)\.com/i, yt: /youtube\.com|youtu\.be/i };
const SOCB = { ig: 'https://instagram.com/', fb: 'https://facebook.com/', tt: 'https://tiktok.com/@', xx: 'https://x.com/', yt: 'https://youtube.com/@' };
const SOCI = {
  ig: '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.3" fill="currentColor"/>',
  fb: '<path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21z" fill="currentColor"/>',
  tt: '<path d="M14 3.5v11a3.5 3.5 0 1 1-3.5-3.5M14 3.5c.4 2.6 2.3 4.6 5 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  xx: '<path d="M4 4h4.5l11.5 16h-4.5zM19.5 4l-6.3 7.1M4.5 20l6.3-7.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
  yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/>'
};
const fixURL = v => /^https?:\/\//i.test(v) ? v : 'https://' + v.replace(/^\/+/, '');
const socURL = (k, v) => { v = v.trim(); return /^@/.test(v) || !/[./]/.test(v) ? SOCB[k] + v.replace(/^@/, '') : fixURL(v) };

// QR: se dibuja en un lienzo para poder copiarlo o compartirlo como imagen
const loadQR = () => window.qrcode ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js'; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el generador de QR')); document.head.append(s) });
async function drawQR(cv, url) {
  if (!cv) return; await loadQR();
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  const n = q.getModuleCount(), cell = Math.floor(440 / n), m = 32, side = n * cell + m * 2, foot = 64;
  cv.width = side; cv.height = side + foot; const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#3d3d3a';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(m + c * cell, m + r * cell, cell, cell);
  x.fillStyle = '#9b2d20'; x.font = '600 30px Oswald, sans-serif'; x.textAlign = 'center'; x.fillText('LA CORRAINA', side / 2, side + 16);
  x.fillStyle = '#3d3d3a'; x.font = '500 19px Barlow, sans-serif'; x.fillText('Embutidos alleranos · escanea para entrar', side / 2, side + 44);
}
const qrBlob = cv => new Promise(ok => cv.toBlob(ok, 'image/png'));
async function qrCopy(cv) {
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': qrBlob(cv) })]); toast('Código QR copiado: pégalo donde quieras') }
  catch { const l = document.createElement('a'); l.href = cv.toDataURL('image/png'); l.download = 'la-corraina-qr.png'; l.click(); toast('Tu navegador no deja copiar imágenes: se ha descargado el QR') }
}
async function qrShare(cv) {
  const text = 'Embutidos alleranos La Corraina, la receta original de Ca’l Xabú. Entra en la tienda:';
  try {
    const file = new File([await qrBlob(cv)], 'la-corraina-qr.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ title: 'La Corraina', text: text + ' ' + APP_URL, files: [file] });
    else if (navigator.share) await navigator.share({ title: 'La Corraina', text, url: APP_URL });
    else { await navigator.clipboard.writeText(APP_URL); toast('Enlace copiado: compártelo donde quieras') }
  } catch (e) { if (e && e.name !== 'AbortError') toast('No se pudo compartir') }
}
const qrBtns = id => `<div class="qrb"><button type="button" class="btn ghost" data-qrcopy="${id}">Copiar QR</button><button type="button" class="btn ghost" data-qrshare="${id}">Compartir</button></div>`;
const inviteDlg = () => {
  dlg(`<div style="display:flex;justify-content:space-between;align-items:start;gap:10px"><h2>Invita a un amigo</h2><button class="chip" data-dclose aria-label="Cerrar">✕</button></div>
<p class="mini" style="margin:0 0 12px">Enséñale este código, cópialo o compártelo. Lleva a la entrada de La Corraina, donde puede registrarse, comprar como invitado o descargar la app.</p>
<div class="qrw"><canvas id="invqr" aria-label="Código QR de La Corraina"></canvas></div>${qrBtns('invqr')}
<div class="lkr"><input class="in" readonly value="${esc(APP_URL)}" aria-label="Enlace de La Corraina"><button type="button" class="btn" data-lnkcopy>Copiar enlace</button></div>
<form id="finv" style="display:grid;gap:10px;margin-top:16px;border-top:2px solid var(--line, #0002);padding-top:14px"><h3 style="margin:0;font:600 18px Oswald">Enviar por correo</h3>
${S.me ? '' : '<label>Tu nombre<input class="in" id="ivn" required autocomplete="name" maxlength="60"></label>'}<label>Correo de tu amigo<input class="in" id="ive" type="email" required autocomplete="off"></label><p class="err" id="iverr"></p><button class="btn red" type="submit">Enviar invitación</button></form>`);
  drawQR($('#invqr'), APP_URL).catch(e => toast(e.message));
};
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const installHTML = () => standalone() ? '' : `<button class="btn ghost" style="width:100%;display:flex;align-items:center;justify-content:center;gap:10px" data-install><img src="icons/icon-192.png" alt="" width="28" height="28" style="border-radius:6px">Descargar la app</button><div class="plat" role="group" aria-label="Instrucciones de instalación"><button type="button" data-plat="and"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6.5 10h11v7.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1zM6.5 9a5.5 5.5 0 0 1 11 0zM8.5 3.5l1.2 2M15.5 3.5l-1.2 2M4.5 10.5v5M19.5 10.5v5M9.5 18.5V21M14.5 18.5V21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="10" cy="7" r=".9" fill="currentColor"/><circle cx="14" cy="7" r=".9" fill="currentColor"/></svg>Android</button><button type="button" data-plat="ios"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.9-.9-3-.8-1.6 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.2.8 1.1 1.7 2.3 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.2.9-1.3 1.3-2.5 1.3-2.6 0 0-2.5-1-2.5-3.8zM14.1 5.8c.6-.8 1.1-1.8 1-2.9-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.7-1 2.8 1 .1 2.1-.5 2.7-1.3z" fill="currentColor"/></svg>iPhone · iPad</button><button type="button" data-plat="pc"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M3.5 4.5h17v11h-17zM9 20h6M12 15.5V20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>Ordenador</button></div>`;

const loginHTML = () => {
  const t = S.setpw ? 'set' : S.ltab;
  return `<div class="lg"><div class="lgh"><svg class="stamp" viewBox="0 0 300 240" role="img" aria-label="Embutidos La Corraina, alleranos"><use href="#logo"/></svg><a class="cxl" href="https://calxabu.es/" target="_blank" rel="noopener" title="Hotel Restaurante Ca’l Xabú" aria-label="La receta original de Ca’l Xabú. Visitar calxabu.es"><span>La receta original de</span><svg viewBox="0 0 182 106" role="img" aria-hidden="true"><filter id="cxf" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.6 -.6 -.6 0 1.45" result="m"/><feFlood class="cxfl" result="c"/><feComposite in="c" in2="m" operator="in"/></filter><image href="img/calxabu.png" width="182" height="106" filter="url(#cxf)"/></svg></a></div>
<div class="lgc">${t !== 'set' ? `<div class="lt"><button data-ltab="in" aria-pressed="${t === 'in'}">Iniciar sesión</button><button data-ltab="reg" aria-pressed="${t === 'reg'}">Registrarme</button></div>` : ''}
${t === 'in' ? `<form id="fin" class="lf"><label>Correo electrónico<input class="in" id="le" type="email" required autocomplete="username"></label><label>Contraseña<input class="in" id="lp" type="password" required autocomplete="current-password"></label><p class="err" id="lerr">${esc(linkErr ? 'El enlace ha caducado o ya se usó. Pide uno nuevo con «He olvidado mi contraseña».' : '')}</p><button class="btn red" type="submit">Entrar</button><button type="button" class="lnk" data-forgot>He olvidado mi contraseña</button></form>`
  : t === 'reg' ? `<form id="freg" class="lf"><p class="mini" style="margin:0">Crea tu cuenta de cliente. Te enviaremos un correo para que pongas tu contraseña y tendrás tus datos listos en cada compra.</p><label>Nombre y apellidos<input class="in" id="rn" required autocomplete="name"></label><label>Correo electrónico<input class="in" id="re" type="email" required autocomplete="email"></label><label>Teléfono<input class="in" id="rt" type="tel" required autocomplete="tel"></label>
<label>Dirección de envío<input class="in" id="ra" required autocomplete="street-address" placeholder="Calle, número, piso"></label><div class="f2"><label>Código postal<input class="in" id="rc" required inputmode="numeric" pattern="[0-9]{5}" title="5 cifras" autocomplete="postal-code"></label><label>Población<input class="in" id="rp" required autocomplete="address-level2"></label></div><label>Provincia<input class="in" id="rpr" required autocomplete="address-level1"></label>
<label class="ck"><input type="checkbox" required>Acepto la política de privacidad</label><p class="err" id="rerr"></p><button class="btn red" type="submit">Crear cuenta</button></form>`
  : `<form id="fset" class="lf"><h2>Crea tu contraseña</h2><p class="mini" style="margin:0">${S.me ? `Hola${S.me.name ? ', ' + esc(S.me.name.split(' ')[0]) : ''}. ` : ''}Elige una contraseña de al menos 8 caracteres para entrar en La Corraina.</p><label>Nueva contraseña<input class="in" id="np" type="password" minlength="8" required autocomplete="new-password"></label><label>Repítela<input class="in" id="np2" type="password" minlength="8" required autocomplete="new-password"></label><p class="err" id="serr"></p><button class="btn red" type="submit">Guardar y entrar</button></form>`}
${t !== 'set' ? `<div class="or"><span>o</span></div><button class="btn ghost" style="width:100%" data-guest>Entrar sin registrarme</button><p class="mini" style="margin:8px 0 0;text-align:center">Podrás comprar igual: te pediremos los datos de envío al hacer el pedido.</p>` : ''}</div>
${t !== 'set' ? installHTML() + `<div class="lqr"><button type="button" class="qrz" data-qrbig title="Pulsa para ampliar" aria-label="Ampliar el código QR"><canvas id="lgqr"></canvas></button><div><b>Comparte La Corraina</b><p class="mini" style="margin:4px 0 10px">Escanea este código con otro móvil o compártelo: abre esta misma pantalla para entrar o descargar la app.</p>${qrBtns('lgqr')}</div></div>` : ''}<a class="cxl cxd" href="https://calxabu.es/" target="_blank" rel="noopener" title="Hotel Restaurante Ca’l Xabú" aria-label="La receta original de Ca’l Xabú. Visitar calxabu.es"><span>La receta original de</span><svg viewBox="0 0 182 106" role="img" aria-hidden="true"><filter id="cxf2" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -.6 -.6 -.6 0 1.45" result="m"/><feFlood class="cxfl" result="c"/><feComposite in="c" in2="m" operator="in"/></filter><image href="img/calxabu.png" width="182" height="106" filter="url(#cxf2)"/></svg></a>
</div>`
};

const priceHTML = p => !hasP(p) ? `<span class="pr soon">Precio próximamente</span>` : pvp(p) !== +p.price ? `<span class="pw"><span class="pr off">${eur(pvp(p))}</span><s class="old">${eur(p.price)}</s>${dpc(p) ? `<span class="dtag">Precio distribuidor</span>` : ''}</span>` : `<span class="pr">${eur(p.price)}</span>`;
const cardHTML = (p, pre) => {
  const inC = !pre && S.cart[p.id] || 0, dis = pre || !hasP(p) ? 'disabled' : '';
  const ni = !pre && p.images ? p.images.length : 0, fk = pre ? '' : `data-ficha="${p.id}"`;
  return `<article class="card ${onOf(p) ? 'of' : ''}"><div class="art${pre ? '' : ' zm'}" ${fk} ${pre ? '' : `role="button" tabindex="0" aria-label="Ver la ficha de ${esc(p.name)}"`}>${pic(p)}${ni > 1 ? `<span class="nph">${ni} fotos</span>` : ''}${onOf(p) ? `<span class="ofr">-${Math.round(p.offer_pct)}%</span><span class="ofb">Oferta</span>` : ''}<span class="tag">${esc(catName(S.view === 'tienda' && S.cat && inCat(p, S.cat) ? S.cat : (pcats(p)[0] || p.category_id)) || 'Categoría')}</span></div><div class="cb"><h3 ${fk} class="${pre ? '' : 'fkl'}">${esc(p.name || 'Nombre del artículo')}</h3><small>${esc(p.description || '')}</small>${isLot(p) && lotTxt(p) && lotTxt(p) !== p.description ? `<small class="lotc">Incluye: ${esc(lotTxt(p))}</small>` : ''}<div class="row">${priceHTML(p)}${inC ? `<span class="inc">En la cesta: ${inC}</span>` : ''}</div>
 ${`<div class="buy"><span class="qty"><button type="button" ${dis} data-qd="${p.id}" data-d="-1" aria-label="Una unidad menos">−</button><input class="qin" ${dis} type="number" min="1" max="99" value="${pre ? 1 : qv(p.id)}" data-qi="${p.id}" aria-label="Unidades de ${esc(p.name)}"><button type="button" ${dis} data-qd="${p.id}" data-d="1" aria-label="Una unidad más">+</button></span><button type="button" class="btn red" ${dis} data-add="${p.id}">Añadir</button></div>`}</div></article>`
};
const fichaDlg = p => {
  const im = p.images || [], ok = hasP(p), inC = S.cart[p.id] || 0, dis = ok ? '' : 'disabled';
  dlg(`<div class="fch"><div style="display:flex;justify-content:space-between;align-items:start;gap:10px"><div><span class="mini">${esc(catNames(p))}</span><h2>${esc(p.name)}</h2>${p.description ? `<div class="ffmt">${esc(p.description)}</div>` : ''}</div><button class="chip" data-dclose aria-label="Cerrar">✕</button></div>
<div class="fimg">${im.length ? `<img id="fmain" src="${esc(im[0])}" alt="${esc(p.name)}">` : LOGO}${onOf(p) ? `<span class="ofr">-${Math.round(p.offer_pct)}%</span>` : ''}</div>
${im.length > 1 ? `<div class="fths">${im.map((u, k) => `<button type="button" data-fimg="${esc(u)}" aria-pressed="${k === 0}" aria-label="Foto ${k + 1}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>` : ''}
${p.info ? `<div class="finfo">${esc(p.info)}</div>` : ''}${isLot(p) && lotTxt(p) ? `<div class="finfo"><b>Incluye:</b> ${esc(lotTxt(p))}</div>` : ''}
<div class="row">${priceHTML(p)}${inC ? `<span class="inc">En la cesta: ${inC}</span>` : ''}</div>
<div class="buy"><span class="qty"><button type="button" ${dis} data-qd="${p.id}" data-d="-1" aria-label="Una unidad menos">−</button><input class="qin" ${dis} type="number" min="1" max="99" value="${qv(p.id)}" data-qi="${p.id}" aria-label="Unidades de ${esc(p.name)}"><button type="button" ${dis} data-qd="${p.id}" data-d="1" aria-label="Una unidad más">+</button></span><button type="button" class="btn red" ${dis} data-add="${p.id}">Añadir a la cesta</button></div>
<p class="mini" style="margin:0">${shipNote()}</p></div>`);
};
const stHTML = o => `<span class="st s-${STC[o.status]}">${STL[o.status]}</span>`;

const PROV = {'01':[42.85,-2.67,'Álava'],'02':[38.83,-1.98,'Albacete'],'03':[38.48,-0.57,'Alicante'],'04':[37.2,-2.3,'Almería'],'05':[40.58,-4.95,'Ávila'],'06':[38.7,-6.15,'Badajoz'],'07':[39.6,2.9,'Baleares'],'08':[41.7,1.98,'Barcelona'],'09':[42.35,-3.65,'Burgos'],'10':[39.7,-6.15,'Cáceres'],'11':[36.55,-5.75,'Cádiz'],'12':[40.2,-0.15,'Castellón'],'13':[38.95,-3.9,'Ciudad Real'],'14':[37.9,-4.8,'Córdoba'],'15':[43.1,-8.4,'A Coruña'],'16':[40,-2.15,'Cuenca'],'17':[42.1,2.7,'Girona'],'18':[37.3,-3.3,'Granada'],'19':[40.8,-2.6,'Guadalajara'],'20':[43.15,-2.15,'Gipuzkoa'],'21':[37.55,-6.85,'Huelva'],'22':[42.15,-0.15,'Huesca'],'23':[37.95,-3.45,'Jaén'],'24':[42.6,-5.85,'León'],'25':[42,1.05,'Lleida'],'26':[42.3,-2.5,'La Rioja'],'27':[42.95,-7.5,'Lugo'],'28':[40.45,-3.7,'Madrid'],'29':[36.8,-4.65,'Málaga'],'30':[38,-1.5,'Murcia'],'31':[42.7,-1.65,'Navarra'],'32':[42.2,-7.6,'Ourense'],'33':[43.35,-5.95,'Asturias'],'34':[42.35,-4.55,'Palencia'],'35':[28.3,-15,'Las Palmas'],'36':[42.4,-8.55,'Pontevedra'],'37':[40.8,-6.05,'Salamanca'],'38':[28.3,-16.7,'Santa Cruz de Tenerife'],'39':[43.2,-4,'Cantabria'],'40':[41.15,-4.05,'Segovia'],'41':[37.45,-5.65,'Sevilla'],'42':[41.65,-2.6,'Soria'],'43':[41.1,.85,'Tarragona'],'44':[40.6,-.9,'Teruel'],'45':[39.8,-4.15,'Toledo'],'46':[39.4,-.7,'Valencia'],'47':[41.65,-4.8,'Valladolid'],'48':[43.25,-2.85,'Bizkaia'],'49':[41.75,-5.9,'Zamora'],'50':[41.6,-1.05,'Zaragoza'],'51':[35.89,-5.32,'Ceuta'],'52':[35.29,-2.94,'Melilla']};
const zones = (y, m) => {
  const z = {}; S.orders.filter(o => SALE.includes(o.status)).forEach(o => {
    const d = new Date(o.paid_at || o.created_at); if (d.getFullYear() !== y || (m !== '' && d.getMonth() !== +m)) return;
    const k = String(o.cp || '').slice(0, 2), P = PROV[k]; if (!P) return;
    const a = z[k] || (z[k] = { k, lat: P[0], lng: P[1], n: P[2], c: 0, v: 0, cities: {} }); a.c++; a.v += +o.subtotal; const c = (o.city || '').trim(); if (c) a.cities[c] = (a.cities[c] || 0) + 1;
  });
  return Object.values(z).sort((a, b) => b.c - a.c);
};
let MAP = null;
const loadLeaflet = () => window.L ? Promise.resolve() : new Promise((ok, ko) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l); const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s) });
async function drawMap() {
  const el = document.getElementById('map'); if (!el) return;
  try { await loadLeaflet() } catch { el.innerHTML = '<div class="empty">No se pudo cargar el mapa.</div>'; return }
  if (!document.body.contains(el)) return;
  if (MAP) { MAP.remove(); MAP = null }
  MAP = L.map(el, { scrollWheelZoom: false }).setView([40.2, -3.7], 5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, attribution: '© OpenStreetMap' }).addTo(MAP);
  const zs = zones(S.dy, S.dm), mx = Math.max(1, ...zs.map(z => z.c));
  zs.forEach(z => L.circleMarker([z.lat, z.lng], { radius: 7 + 22 * Math.sqrt(z.c / mx), color: '#3d3d3a', weight: 2, fillColor: '#9b2d20', fillOpacity: .72 }).addTo(MAP)
    .bindTooltip(`<b>${esc(z.n)}</b><br>${z.c} pedido${z.c > 1 ? 's' : ''} · ${eur(z.v)}<br>${Object.entries(z.cities).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, n]) => esc(c) + ' (' + n + ')').join(', ')}`));
  if (zs.length) MAP.fitBounds(zs.map(z => [z.lat, z.lng]), { padding: [40, 40], maxZoom: 7 });
}
const agg = (y, m) => {
  const out = { n: 0, v: 0, it: {} };
  S.orders.filter(o => SALE.includes(o.status)).forEach(o => {
    const d = new Date(o.paid_at || o.created_at); if (d.getFullYear() !== y || (m !== '' && d.getMonth() !== +m)) return;
    out.n++; out.v += +o.subtotal;
    items(o).forEach(i => { const k = i.product_id || i.name; const a = out.it[k] || (out.it[k] = { n: i.name, u: 0, v: 0, pid: i.product_id }); a.u += i.qty; a.v += i.qty * i.unit_price });
  });
  out.v = r2(out.v); return out;
};

// ---------- vistas ----------
const V = {
panel() {
  const today = new Date(), y = S.dy, m = S.dm, cm = today.getMonth(), cy = today.getFullYear();
  const months = [...Array(12).keys()].map(i => ({ i, c: agg(y, i), p: agg(y - 1, i) }));
  const mx = Math.max(...months.map(x => Math.max(x.c.v, x.p.v)), 1);
  const yr = agg(y, ''), py = agg(y - 1, '');
  const sm = m === '' ? (y === cy ? cm : 11) : +m, mc = agg(y, sm), mp = agg(y - 1, sm);
  const dlt = (a, b, t) => b ? `<em class="${a >= b ? 'up' : 'dn'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a / b - 1) * 100))}% vs ${t || y - 1}</em>` : '<em>&nbsp;</em>';
  const pend = S.orders.filter(isPend).sort((a, b) => a.id - b.id);
  const per = agg(y, m), rows = Object.values(per.it).map(r => ({ ...r, c: catName((prod(r.pid) || {}).category_id), pc: per.v ? r.v / per.v * 100 : 0 }));
  const k = S.gs; rows.sort((a, b) => k === 'n' ? a.n.localeCompare(b.n) : k === 'u' ? b.u - a.u : b.v - a.v); const tv = Math.max(...rows.map(r => r.v), 1);
  const th = (key, l, r) => `<th${r ? ' style="text-align:right"' : ''}><button data-gs="${key}" ${k === key ? 'aria-sort="descending"' : ''}>${l}${k === key ? ' ▾' : ''}</button></th>`;
  return `<div class="head"><div><h1>Resumen de ventas</h1><p>Hola, ${esc((S.me.name || '').split(' ')[0])}. ${pend.length} pedido${pend.length === 1 ? '' : 's'} pendiente${pend.length === 1 ? '' : 's'} de preparar.</p></div><div class="tools">${[cy - 1, cy].map(v => `<button class="chip" data-dy="${v}" aria-pressed="${y === v}">${v}</button>`).join('')}</div></div>
 <div class="kpis"><div class="kpi"><b>${eur(yr.v)}</b><span>Ventas ${y}${y === cy ? ' hasta hoy' : ''}</span>${dlt(yr.v, py.v)}</div><div class="kpi"><b>${eur(mc.v)}</b><span>Ventas de ${MES[sm]} ${y}</span>${dlt(mc.v, mp.v)}</div><div class="kpi"><b>${yr.n.toLocaleString('es-ES')}</b><span>Pedidos cobrados en ${y} · ticket medio ${eur(yr.n ? yr.v / yr.n : 0)}</span><em>&nbsp;</em></div><div class="kpi"><b>${pend.length}</b><span>Pendientes de preparar · ${eur(pend.reduce((a, o) => a + +o.total, 0))}</span><em>&nbsp;</em></div></div>
 <div class="dash"><div class="box"><h2>Ventas por mes · ${y}</h2><div class="mo">${months.map(x => `<button data-dm="${x.i}" aria-pressed="${m !== '' && +m === x.i}" aria-label="${MES[x.i]}: ${eur(x.c.v)}"><span class="pv" style="height:${x.p.v / mx * 88}%"></span><span class="cv" style="height:${x.c.v / mx * 88}%">${x.c.v ? `<span class="vl" style="bottom:calc(100% + 3px)">${x.c.v >= 1000 ? (x.c.v / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(x.c.v)}</span>` : ''}</span></button>`).join('')}</div><div class="ml">${MES.map(s => `<span>${s}</span>`).join('')}</div>
 <div class="lg2"><span><i></i>${y}</span><span><i class="p"></i>${y - 1}</span><span>Pulsa un mes para ver sus artículos abajo.</span></div></div>
 <div class="box"><h2>Pendientes de preparar</h2>${pend.length ? `<div class="todo">${pend.slice(0, 8).map(o => `<button data-ord="${o.id}"><b style="font-size:16px;min-width:4.6em">LC-${o.id}</b><span>${esc(o.name)}<span class="mini" style="display:block">${fd(o.paid_at || o.created_at)} · ${esc(o.city)}</span></span><span class="num" style="flex:none;font-size:16px">${eur(o.total)}</span></button>`).join('')}</div><div style="margin-top:12px"><button class="btn ghost" data-go="pedidos">Tramitar en Pedidos</button></div>` : '<div class="empty">Nada pendiente de preparar.</div>'}</div></div>
 <div class="box" style="margin-top:18px"><div class="pyh"><h2>Zonas de envío · ${m === '' ? 'año ' + y : MES[+m] + ' ' + y}</h2><span class="mini">Tamaño del círculo: nº de pedidos</span></div><div class="mapw"><div id="map" role="img" aria-label="Mapa de pedidos enviados por provincia"></div><div class="scroll"><table><thead><tr><th>Provincia</th><th style="text-align:right">Pedidos</th><th style="text-align:right">Ventas</th></tr></thead><tbody>${zones(y, m).map(z => `<tr><td><b>${esc(z.n)}</b><div class="mini">${Object.entries(z.cities).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => esc(c) + ' (' + n + ')').join(', ')}</div></td><td class="n">${z.c}</td><td class="n">${eur(z.v)}</td></tr>`).join('') || '<tr><td colspan="3">Sin envíos en este periodo.</td></tr>'}</tbody></table></div></div></div>
 <div class="box" style="margin-top:18px"><div class="pyh"><h2>Ventas por artículo · ${m === '' ? 'año ' + y : MES[+m] + ' ' + y}</h2><div class="tools">${m !== '' ? '<button class="chip" data-dm="">Ver todo el año</button>' : ''}<span class="mini">${eur(per.v)} · ${per.n.toLocaleString('es-ES')} pedidos</span></div></div>
 <div class="scroll"><table><thead><tr>${th('n', 'Artículo')}<th>Categoría</th>${th('u', 'Unidades', 1)}${th('v', 'Ventas', 1)}<th style="text-align:right">% del total</th><th style="min-width:120px">Volumen</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.n)}</b></td><td>${esc(r.c)}</td><td class="n">${r.u.toLocaleString('es-ES')}</td><td class="n">${eur(r.v)}</td><td class="n">${r.pc.toFixed(1).replace('.', ',')} %</td><td><div class="bar"><i style="width:${r.v / tv * 100}%"></i></div></td></tr>`).join('') || '<tr><td colspan="6">Sin ventas en este periodo.</td></tr>'}</tbody></table></div></div>
 <p class="note">Cuentan como ventas los pedidos cobrados (sin gastos de envío). Los pedidos sin pagar o cancelados no suman.</p>`
},
pedidos() {
  const tabs = pedTabs(), list0 = tabs[S.ot] || tabs.pend;
  let list = list0.filter(pedMatch).sort((a, b) => ['pend', 'prep'].includes(S.ot) ? a.id - b.id : b.id - a.id);
  if (S.og) list.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
  [...SEL].forEach(id => { if (!list.some(o => o.id === id)) SEL.delete(id) });
  const selPend = list.filter(o => SEL.has(o.id) && isPend(o));
  const PGx = pager('pedidos', list); list = PGx.list;
  const clients = [...new Set(S.orders.map(o => o.name))].sort((a, b) => a.localeCompare(b));
  const allSel = list.length && list.every(o => SEL.has(o.id));
  const row = o => `<tr><td><input type="checkbox" class="ck2" data-sel="${o.id}" ${SEL.has(o.id) ? 'checked' : ''} aria-label="Seleccionar LC-${o.id}"></td><td><b>LC-${o.id}</b><div class="mini">${fd(o.paid_at || o.created_at)}</div></td><td><b>${esc(o.name)}</b><div class="mini">${esc(o.email)}<br>${esc(o.phone)}</div></td><td class="mini">${esc(o.address)}<br>${esc(o.cp)} ${esc(o.city)}</td><td class="it">${esc(itemsTxt(o))}${o.notes ? `<div class="mini">«${esc(o.notes)}»</div>` : ''}</td><td class="n"><b>${eur(o.total)}</b><div class="mini">${esc(o.pay_method)}</div>${discHTML(o)}</td><td>${stHTML(o)}${o.carrier ? `<div class="mini">${esc(o.carrier)}${o.tracking || o.tracking_url ? ' · ' + trkHTML(o) : ''}${dOn(o) && ['enviado', 'incidencia'].includes(o.status) ? '<br>Entrega prevista: ' + fd(dOn(o)) : ''}</div>` : ''}</td><td><span class="acts">${nextActs(o).slice(0, 1).map(k => oaBtn(k, o, 'red')).join('')}<button class="btn ghost" data-ord="${o.id}">Ver</button></span></td></tr>`;
  let body = ''; if (S.og) { let cur = null; list.forEach(o => { if (o.name !== cur) { cur = o.name; const g = list.filter(x => x.name === cur); body += `<tr class="grp"><td></td><td colspan="4">${esc(cur)} · ${g.length} pedido${g.length > 1 ? 's' : ''}</td><td class="n">${eur(g.reduce((a, x) => a + +x.total, 0))}</td><td colspan="2"></td></tr>` } body += row(o) }) } else body = list.map(row).join('');
  const TB = [['pend', 'Pendientes de preparación'], ['prep', 'Preparados'], ['todos', 'Todos'], ['sinpago', 'Sin pagar'], ['canc', 'Cancelados']];
  return `<div class="head"><div><h1>Pedidos ${ib('Un pedido aparece aquí cuando el cliente lo ha pagado y el pago se ha confirmado: entra como «Pendiente de preparación». Cuando lo tengas preparado y embalado pulsa «Pedido preparado»: pasa a Envíos y, si lo marcas, el cliente recibe un correo.')}</h1><p>${tabs.pend.length ? `${tabs.pend.length} pendiente${tabs.pend.length > 1 ? 's' : ''} de preparar por ${eur(tabs.pend.reduce((a, o) => a + +o.total, 0))}.` : 'Nada pendiente de preparar.'}</p></div><div class="tools"><button class="btn" data-xls>Exportar a Excel${SEL.size ? ` (${SEL.size})` : ''}</button></div></div>
 <div class="otb">${TB.map(([k, l]) => `<button class="chip" data-ot="${k}" aria-pressed="${S.ot === k}">${l} · ${tabs[k].length}</button>`).join('')}
 <select id="oc" aria-label="Filtrar por cliente"><option value="">Todos los clientes</option>${clients.map(c => `<option ${S.oc === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
 <input class="srch" id="oq" type="search" placeholder="Nº, cliente, ciudad, teléfono" value="${esc(S.oq)}" aria-label="Buscar pedido">
 <label class="ck"><input type="checkbox" id="og" ${S.og ? 'checked' : ''}>Agrupar por cliente</label></div>
 ${SEL.size ? `<div class="bulk"><span>${SEL.size} seleccionado${SEL.size > 1 ? 's' : ''}</span><span class="acts">${selPend.length ? `<button class="btn red" data-oasel="preparar">Marcar preparados (${selPend.length})</button>` : ''}<button class="btn" data-xls>Exportar selección</button><button class="btn" data-selnone>Quitar selección</button></span></div>` : ''}
 <div class="scroll"><table><thead><tr><th><input type="checkbox" class="ck2" data-selall ${allSel ? 'checked' : ''} aria-label="Seleccionar todos"></th><th>Pedido</th><th>Cliente</th><th>Envío a</th><th>Artículos</th><th style="text-align:right">Importe</th><th>Estado</th><th></th></tr></thead><tbody>${body || '<tr><td colspan="8">No hay pedidos con este filtro.</td></tr>'}</tbody></table></div>${PGx.html}
 <p class="note">«Sin pagar» son pedidos en los que el cliente no terminó el pago: no hay que prepararlos. La exportación incluye los pedidos de la lista actual (o solo los seleccionados) y una hoja con el resumen por cliente.</p>`
},
envios() {
  const ES = ['preparado', 'enviado', 'incidencia', 'entregado'];
  const tabs = { prep: S.orders.filter(o => o.status === 'preparado').sort((a, b) => a.id - b.id),
    cam: S.orders.filter(o => ['enviado', 'incidencia'].includes(o.status)).sort((a, b) => new Date(dOn(a) || 0) - new Date(dOn(b) || 0)),
    ent: S.orders.filter(o => o.status === 'entregado').sort((a, b) => new Date(b.delivered_at || 0) - new Date(a.delivered_at || 0)),
    todos: S.orders.filter(o => ES.includes(o.status)).sort((a, b) => b.id - a.id) };
  const all = tabs[S.et] || tabs.prep;
  [...SEL].forEach(id => { if (!all.some(o => o.id === id)) SEL.delete(id) });
  const sel = all.filter(o => SEL.has(o.id)), selEnv = sel.filter(o => o.status === 'preparado'), selEnt = sel.filter(o => ['enviado', 'incidencia'].includes(o.status));
  const PGx = pager('envios', all), list = PGx.list, allSel = list.length && list.every(o => SEL.has(o.id));
  const dates = o => o.status === 'preparado' ? `Preparado ${fd(o.prepared_at || o.paid_at)}` : o.status === 'entregado' ? `Enviado ${fd(o.sent_at)}<br>Entregado ${fd(o.delivered_at)}` : `Enviado ${fd(o.sent_at)}<br><b>Entrega ${fd(dOn(o))}</b>`;
  const row = o => `<tr><td><input type="checkbox" class="ck2" data-sel="${o.id}" ${SEL.has(o.id) ? 'checked' : ''} aria-label="Seleccionar LC-${o.id}"></td><td><b>LC-${o.id}</b></td><td class="n"><b>${eur(o.total)}</b>${discHTML(o)}${isAdmin() ? `<div class="mini">${buyerType(o)}</div>` : ''}</td><td><b>${esc(o.name)}</b><div class="mini">${esc(o.address)}<br>${esc(o.cp)} ${esc(o.city)} · ${esc(o.phone)}</div></td><td class="it">${esc(itemsTxt(o))}</td><td>${o.carrier ? esc(o.carrier) + (o.tracking || o.tracking_url ? `<div class="mini">${trkHTML(o)}</div>` : '') : '<span class="mini">—</span>'}</td><td class="mini">${dates(o)}</td><td>${stHTML(o)}${o.status === 'incidencia' && o.incident ? `<div class="mini" style="color:var(--red)">${esc(o.incident)}</div>` : ''}</td><td><span class="acts">${nextActs(o).map((k, i) => oaBtn(k, o, i ? 'ghost' : 'red')).join('')}<button class="btn ghost" data-oedit="${o.id}">Editar</button><button class="btn ghost" data-ord="${o.id}">Ver</button></span></td></tr>`;
  const inc = tabs.cam.filter(o => o.status === 'incidencia').length;
  return `<div class="head"><div><h1>Envíos ${ib('Preparados: pedidos embalados esperando al transportista; pulsa «Pasar a enviado», elige el transportista y pega el enlace de seguimiento. En camino: si el transportista avisa de un retraso, pulsa «Incidencia», escribe lo ocurrido y la nueva fecha. Si no hay incidencias, el pedido se marca solo como entregado 48 horas después del envío (o en la fecha que pongas).')}</h1><p>${tabs.prep.length} preparado${tabs.prep.length === 1 ? '' : 's'} · ${tabs.cam.length} en camino${inc ? ` (${inc} con incidencia)` : ''}.</p></div></div>
 <div class="otb">${[['prep', 'Preparados'], ['cam', 'En camino'], ['ent', 'Entregados'], ['todos', 'Todos']].map(([k, l]) => `<button class="chip" data-et="${k}" aria-pressed="${S.et === k}">${l} · ${tabs[k].length}</button>`).join('')}</div>
 ${sel.length ? `<div class="bulk"><span>${sel.length} seleccionado${sel.length > 1 ? 's' : ''}</span><span class="acts">${selEnv.length ? `<button class="btn red" data-oasel="enviar">Pasar a enviado (${selEnv.length})</button>` : ''}${selEnt.length ? `<button class="btn red" data-oasel="entregar">Marcar entregados (${selEnt.length})</button>` : ''}<button class="btn" data-selnone>Quitar selección</button></span></div>` : ''}
 <div class="scroll"><table><thead><tr><th><input type="checkbox" class="ck2" data-selall ${allSel ? 'checked' : ''} aria-label="Seleccionar todos"></th><th>Pedido</th><th style="text-align:right">Importe</th><th>Cliente y dirección</th><th>Artículos</th><th>Transporte</th><th>Fechas</th><th>Estado</th><th></th></tr></thead><tbody>${list.map(row).join('') || `<tr><td colspan="9">${S.et === 'prep' ? 'No hay pedidos preparados. Se preparan desde Pedidos.' : S.et === 'cam' ? 'No hay pedidos en camino.' : 'No hay envíos.'}</td></tr>`}</tbody></table></div>${PGx.html}`
},
historial() {
  const all = histList(), PGx = pager('historial', all), list = PGx.list, om = new Map(S.orders.map(o => [o.id, o]));
  const sts = Object.keys(STL), f = S.ho || S.hc || S.hq || S.hs || S.ha || S.hd1 || S.hd2;
  return `<div class="head"><div><h1>Historial ${ib('Cada cambio de un pedido queda anotado aquí: quién lo hizo (administrador, el cliente o el sistema de forma automática), de qué estado a cuál pasó, el detalle y si se envió correo al cliente. Filtra por pedido, cliente, estado, tipo o fechas y exporta el resultado a Excel.')}</h1><p>${all.length.toLocaleString('es-ES')} movimiento${all.length === 1 ? '' : 's'}${f ? ' con estos filtros' : ''}.</p></div><div class="tools"><button class="btn" data-hxls>Exportar a Excel</button></div></div>
 <div class="hf box"><label>Nº pedido o de envío<input class="in" id="ho" placeholder="1050 o nº de seguimiento" value="${esc(S.ho)}"></label><label>Cliente<input class="in" id="hc" placeholder="Nombre, correo, teléfono o NIF" value="${esc(S.hc)}"></label>
 <label>Estado<select class="in" id="hs"><option value="">Todos</option>${sts.map(k => `<option value="${k}" ${S.hs === k ? 'selected' : ''}>${STL[k]}</option>`).join('')}</select></label>
 <label>Hecho por<select class="in" id="ha"><option value="">Todos</option>${Object.entries(ACT).map(([k, l]) => `<option value="${k}" ${S.ha === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
 <label>Desde<input class="in" type="date" id="hd1" value="${S.hd1}"></label><label>Hasta<input class="in" type="date" id="hd2" value="${S.hd2}"></label>
 <label class="hq">Buscar<input class="in srch" id="hq" type="search" placeholder="Cualquier dato: detalle, artículo, población, transportista, incidencia…" value="${esc(S.hq)}"></label>${f ? '<button class="btn ghost" data-hclr>Quitar filtros</button>' : ''}</div>
 <div class="scroll"><table><thead><tr><th>Fecha y hora</th><th>Pedido</th><th>Cliente</th><th>Cambio</th><th style="text-align:right">Importe y descuento</th><th>Detalle</th><th>Hecho por</th><th>Correo</th></tr></thead><tbody>${list.map(e => { const o = om.get(e.order_id) || {}; return `<tr><td class="mini" style="white-space:nowrap">${fdt(e.at)}</td><td><b>LC-${e.order_id}</b><div><button class="lnk" data-hdet="${e.order_id}">Ver historial</button></div></td><td>${esc(o.name || '')}<div class="mini">${esc(o.city || '')}</div></td><td>${e.from_status ? `<span class="mini">${STL[e.from_status] || e.from_status} →</span><br>` : ''}${e.to_status ? `<span class="st s-${STC[e.to_status]}">${STL[e.to_status]}</span>` : ''}</td><td class="n">${o.id ? `<b>${eur(o.total)}</b>${discHTML(o)}<div class="mini">${buyerType(o)}</div>` : ''}</td><td class="it">${esc(e.detail)}</td><td>${ACT[e.actor] || e.actor}<div class="mini">${esc(e.actor_name)}</div></td><td>${e.mailed ? '<span title="Correo enviado al cliente">✉ Sí</span>' : '<span class="mini">No</span>'}</td></tr>` }).join('') || '<tr><td colspan="8">No hay movimientos con estos filtros.</td></tr>'}</tbody></table></div>
 ${PGx.html}`
},
articulos() {
  const q = S.aq.trim().toLowerCase();
  const all = live(), list = all.filter(p => !q || (p.name + ' ' + catNames(p)).toLowerCase().includes(q));
  const PGx = pager('articulos', list);
  return `<div class="head"><div><h1>Artículos</h1><p>${all.length} artículos · ${all.filter(onOf).length} en oferta · ${all.filter(p => !p.visible).length} ocultos.</p></div><div class="tools"><input class="srch" id="aq" type="search" placeholder="Buscar artículo" value="${esc(S.aq)}" aria-label="Buscar artículo"><button class="btn red" data-newp>Nuevo artículo</button><button class="btn red" data-newlot>Nuevo lote</button></div></div>
 <div class="scroll"><table><thead><tr><th>Imagen</th><th>Artículo</th><th style="text-align:right">PVP</th><th>Oferta</th><th>En tienda</th><th>Acciones</th></tr></thead><tbody>${PGx.list.map(p => `<tr class="${p.visible ? '' : 'off'}"><td><div class="th">${pic(p)}</div></td><td><b>${esc(p.name)}</b>${isLot(p) ? ' <span class="st s-preparado lotb">Lote</span>' : ''}<div class="mini">${isLot(p) ? esc(lotTxt(p)) + ' · ' : ''}${esc(catNames(p))}${distSum(p)}${p.description ? ' · ' + esc(p.description) : ''}${p.images.length ? ` · ${p.images.length} foto${p.images.length > 1 ? 's' : ''}` : ''}</div></td><td class="n">${!hasP(p) ? '<span class="mini">Sin precio</span>' : onOf(p) ? `<b style="color:var(--red)">${eur(pvp(p))}</b><div class="mini"><s>${eur(p.price)}</s></div>` : eur(p.price)}</td><td>${onOf(p) ? `<span class="st s-nuevo">-${Math.round(p.offer_pct)}%</span>` : '<span class="mini">No</span>'}</td><td><button class="sw" role="switch" aria-checked="${p.visible}" data-vis="${p.id}" aria-label="Visible en tienda"></button></td><td><span class="acts"><button class="btn ghost" data-edp="${p.id}">Editar</button><button class="btn del" data-delp="${p.id}">Eliminar</button></span></td></tr>`).join('') || '<tr><td colspan="6">No hay artículos.</td></tr>'}</tbody></table></div>${PGx.html}
 <p class="note">Ocultar retira el artículo de la tienda sin borrarlo. Eliminar lo quita del catálogo; los pedidos ya hechos conservan su nombre y precio.</p>`
},
categorias() {
  const n = id => live().filter(p => inCat(p, id)).length;
  return `<div class="head"><div><h1>Categorías</h1><p>Son las secciones que ve el cliente al entrar en la tienda, en este orden.</p></div><div class="tools"><button class="btn red" data-newc>Nueva categoría</button></div></div>
 <div class="scroll"><table><thead><tr><th>Orden</th><th>Imagen</th><th>Categoría</th><th style="text-align:right">Artículos</th><th>En tienda</th><th>Acciones</th></tr></thead><tbody>${S.cats.map((c, i) => `<tr class="${c.visible ? '' : 'off'}"><td><span class="qty"><button data-cmv="${i}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Subir">↑</button><button data-cmv="${i}" data-d="1" ${i < S.cats.length - 1 ? '' : 'disabled'} aria-label="Bajar">↓</button></span></td><td><div class="th">${catPic(c)}</div></td><td><b>${esc(c.name)}</b><div class="mini">${esc(c.description)}</div></td><td class="n">${n(c.id)}</td><td><button class="sw" role="switch" aria-checked="${c.visible}" data-cvis="${c.id}" aria-label="Visible en tienda"></button></td><td><span class="acts"><button class="btn ghost" data-edc="${c.id}">Editar</button><button class="btn del" data-delc="${c.id}">Eliminar</button></span></td></tr>`).join('')}</tbody></table></div>
 <p class="note">Solo se puede eliminar una categoría vacía: antes cambia de categoría sus artículos desde Artículos. Ocultarla la retira de la tienda sin tocar sus artículos.</p>`
},
clientes() {
  const um = new Map((S.users || []).map(u => [String(u.email || '').toLowerCase(), u])), m = {};
  S.orders.filter(paid).forEach(o => { const k = String(o.email).toLowerCase(); const c = m[k] || (m[k] = { n: o.name, e: o.email, t: o.phone, city: o.city, k: 0, v: 0, last: 0, reg: !!o.user_id }); c.k++; c.v += +o.total; c.last = Math.max(c.last, new Date(o.created_at).getTime()) });
  (S.users || []).filter(u => u.role !== 'admin').forEach(u => { const k = String(u.email).toLowerCase(); if (!m[k]) m[k] = { n: u.name || u.email, e: u.email, t: u.phone || '', city: u.city || '', k: 0, v: 0, last: 0, reg: true } });
  const all = Object.values(m).map(c => { const u = um.get(String(c.e).toLowerCase()); return { ...c, reg: c.reg || !!u, dist: !!(u && u.role === 'distribuidor'), city: c.city || (u && u.city) || '' } });
  const q = S.cq.trim().toLowerCase(), d1 = S.zd1 ? new Date(S.zd1 + 'T00:00').getTime() : 0, d2 = S.zd2 ? new Date(S.zd2 + 'T23:59:59').getTime() : 0;
  const list = all.filter(c => (!S.zt || (S.zt === 'dist' ? c.dist : !c.dist)) && (!S.zc || c.city === S.zc) && (!S.zr || (S.zr === 'reg' ? c.reg : !c.reg))
    && (S.zn === '' || (S.zn === '0' ? c.k === 0 : c.k >= +S.zn)) && (!d1 || (c.last && c.last >= d1)) && (!d2 || (c.last && c.last <= d2))
    && (!q || (c.n + ' ' + c.e + ' ' + c.city + ' ' + c.t).toLowerCase().includes(q))).sort((a, b) => b.v - a.v || a.n.localeCompare(b.n));
  const PGx = pager('clientes', list), cities = [...new Set(all.map(c => c.city).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const f = S.zt || S.zc || S.zn || S.zd1 || S.zd2 || S.zr || S.cq, nd = all.filter(c => c.dist).length;
  return `<div class="head"><div><h1>Clientes ${ib('Todos los que han comprado (registrados o como invitados) y los clientes y distribuidores registrados aunque aún no hayan comprado. Filtra por tipo, población, número de pedidos, fecha del último pedido o si están registrados.')}</h1><p>${all.filter(c => c.k).length} con compras · ${all.filter(c => c.k > 1).length} han repetido · ${nd} distribuidor${nd === 1 ? '' : 'es'}.</p></div><div class="tools"><input class="srch" id="cq" type="search" placeholder="Buscar cliente" value="${esc(S.cq)}" aria-label="Buscar cliente"></div></div>
 <div class="otb">${[['', 'Todos', all.length], ['final', 'Clientes finales', all.length - nd], ['dist', 'Distribuidores', nd]].map(([k, l, n]) => `<button class="chip" data-zt="${k}" aria-pressed="${S.zt === k}">${l} · ${n}</button>`).join('')}</div>
 <div class="hf box"><label>Población<select class="in" id="zc"><option value="">Todas</option>${cities.map(c => `<option ${S.zc === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
 <label>Pedidos<select class="in" id="zn">${[['', 'Cualquiera'], ['0', 'Sin pedidos'], ['1', '1 o más'], ['2', '2 o más'], ['5', '5 o más'], ['10', '10 o más']].map(([k, l]) => `<option value="${k}" ${S.zn === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
 <label>Último pedido desde<input class="in" type="date" id="zd1" value="${S.zd1}"></label><label>Hasta<input class="in" type="date" id="zd2" value="${S.zd2}"></label>
 <label>Registro<select class="in" id="zr">${[['', 'Todos'], ['reg', 'Registrados'], ['inv', 'Invitados']].map(([k, l]) => `<option value="${k}" ${S.zr === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${f ? '<button class="btn ghost" data-zclr>Quitar filtros</button>' : ''}</div>
 <div class="scroll"><table><thead><tr><th>Cliente</th><th>Tipo</th><th>Contacto</th><th>Población</th><th style="text-align:right">Pedidos</th><th style="text-align:right">Gastado</th><th style="text-align:right">Último pedido</th></tr></thead><tbody>${PGx.list.map(c => `<tr><td><b>${esc(c.n)}</b><div class="mini">${c.reg ? 'Registrado' : 'Invitado'}</div></td><td>${c.dist ? '<span class="st s-preparado">Distribuidor</span>' : '<span class="mini">Cliente final</span>'}</td><td class="mini">${esc(c.e)}<br>${esc(c.t)}</td><td>${esc(c.city)}</td><td class="n">${c.k}</td><td class="n">${eur(c.v)}</td><td class="n">${c.last ? fd(c.last) : '—'}</td></tr>`).join('') || '<tr><td colspan="7">No hay clientes con estos filtros.</td></tr>'}</tbody></table></div>${PGx.html}`
},
usuarios() {
  const q = S.uq.trim().toLowerCase(), f = S.uf;
  const list = S.users.filter(u => (f === 'todos' || (f === 'bloq' ? u.blocked : u.role === f)) && (!q || (u.name + ' ' + u.email + ' ' + u.phone + ' ' + u.city).toLowerCase().includes(q))).sort((a, b) => a.role.localeCompare(b.role) || (a.name || '').localeCompare(b.name || ''));
  const n = k => k === 'todos' ? S.users.length : k === 'bloq' ? S.users.filter(u => u.blocked).length : S.users.filter(u => u.role === k).length;
  const stt = u => u.blocked ? '<span class="st s-incidencia">Bloqueado</span>' : u.pending ? '<span class="st s-preparando">Pendiente de primer acceso</span>' : '<span class="st s-entregado">Activo</span>';
  const PGx = pager('usuarios', list);
  return `<div class="head"><div><h1>Usuarios</h1><p>${n('admin')} administradores y ${n('cliente')} clientes registrados${n('bloq') ? `, ${n('bloq')} bloqueados` : ''}. Cada usuario nuevo recibe un correo para crear su contraseña.</p></div><div class="tools"><input class="srch" id="uq" type="search" placeholder="Nombre, correo o teléfono" value="${esc(S.uq)}" aria-label="Buscar usuario"><button class="btn red" data-newu>Nuevo usuario</button></div></div>
 <div class="tools" style="margin-bottom:14px">${[['todos', 'Todos'], ['admin', 'Administradores'], ['cliente', 'Clientes'], ['distribuidor', 'Distribuidores'], ['bloq', 'Bloqueados']].map(([k, l]) => `<button class="chip" data-uf="${k}" aria-pressed="${f === k}">${l} · ${n(k)}</button>`).join('')}</div>
 <div class="scroll"><table><thead><tr><th>Usuario</th><th>Perfil</th><th>Contacto</th><th>Estado</th><th style="text-align:right">Último acceso</th><th>Acciones</th></tr></thead><tbody>${PGx.list.map(u => { const self = u.id === S.me.id; return `<tr class="${u.blocked ? 'off' : ''}"><td><b>${esc(u.name || '—')}</b>${self ? ' <span class="mini">(tú)</span>' : ''}<div class="mini">${esc(u.email)}</div></td><td>${ROLE[u.role] || u.role}</td><td class="mini">${u.phone ? esc(u.phone) : '—'}${u.city ? '<br>' + esc(u.city) : ''}</td><td>${stt(u)}</td><td class="n">${u.last_sign_in ? fd(u.last_sign_in) : 'Nunca'}</td><td><span class="acts"><button class="btn ghost" data-edu="${u.id}">Editar</button>${self ? '' : `<button class="btn ghost" data-ublk="${u.id}">${u.blocked ? 'Desbloquear' : 'Bloquear'}</button><button class="btn del" data-udel="${u.id}">Eliminar</button>`}</span></td></tr>` }).join('') || '<tr><td colspan="6">No hay usuarios con ese filtro.</td></tr>'}</tbody></table></div>${PGx.html}
 <p class="note">Un usuario bloqueado no puede iniciar sesión, pero conserva sus datos y pedidos. Eliminar borra la cuenta; sus pedidos se mantienen. Los correos de alta y de contraseña los envía el sistema de cuentas y no aparecen en esta lista.</p>`
},
pagos() {
  const s = S.set; if (S.pst === undefined) { S.pst = null; loadPst() }
  const en = [s.card_on && 'tarjeta', s.bizum_on && 'Bizum'].filter(Boolean);
  return `<div class="head"><div><h1>Pagos y envío</h1><p>${en.length ? `El cliente puede pagar con ${en.join(' y ')}.` : 'Ningún método activo: la tienda no puede cobrar pedidos.'} Pasarela: Redsys, en modo <b>${s.pay_mode === 'real' ? 'real' : 'pruebas (no se cobra)'}</b>.</p></div></div>
 <form id="fpay" class="two">
 <div class="box" style="grid-column:1/-1"><div class="pyh"><h2>Pasarela Redsys</h2><label class="pmode">Modo<select class="in" id="pmode"><option value="pruebas" ${S.set.pay_mode !== 'real' ? 'selected' : ''}>Pruebas (no se cobra)</option><option value="real" ${S.set.pay_mode === 'real' ? 'selected' : ''}>Real (se cobra)</option></select></label></div>${pstHTML()}</div>
 <div class="box ${s.card_on ? '' : 'off'}"><div class="pyh"><h2><span class="logo-m" style="background:#1a1f71">VISA</span> <span class="logo-m" style="background:#eb001b">MC</span> Tarjeta</h2><button type="button" class="sw" role="switch" aria-checked="${s.card_on}" data-pyon="card_on" aria-label="Activar pago con tarjeta"></button></div>
 <div style="display:grid;gap:12px"><p class="mini" style="margin:0">Visa y Mastercard a través de la página segura de Redsys, con verificación 3D Secure del banco del cliente.</p><label>Texto para el cliente<input class="in" id="ctxt" value="${esc(s.card_text)}"></label></div></div>
 <div class="box ${s.bizum_on ? '' : 'off'}"><div class="pyh"><h2><span class="logo-m" style="background:#05c3c3">bizum</span> Bizum</h2><button type="button" class="sw" role="switch" aria-checked="${s.bizum_on}" data-pyon="bizum_on" aria-label="Activar Bizum"></button></div>
 <div style="display:grid;gap:12px"><p class="mini" style="margin:0">Bizum para tiendas online se contrata con tu banco y funciona a través de Redsys, con el mismo nº de comercio que la tarjeta. Pide al banco que lo active en tu terminal.</p><label>Texto para el cliente<input class="in" id="btxt" value="${esc(s.bizum_text)}"></label></div></div>
 <div class="box" style="grid-column:1/-1"><div class="pyh"><h2>Gastos de envío</h2><span class="mini">Se suman al total de cada pedido</span></div>
 <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))"><label>Coste por pedido (€, IVA incl.)<input class="in" id="shc" inputmode="decimal" value="${fx(s.ship_cost)}"></label><label>Envío gratis desde (€)<input class="in" id="shf" inputmode="decimal" value="${+s.ship_free ? fx(s.ship_free) : ''}" placeholder="Vacío: nunca gratis"></label><label>Zona de envío<input class="in" id="shz" value="${esc(s.ship_zone)}" placeholder="península"></label></div>
 <p class="mini" style="margin:10px 0 0">El cliente ve: «${shipNote()}» Los pedidos ya hechos conservan el coste que pagaron.</p></div>
 <div style="grid-column:1/-1;display:flex;justify-content:end;gap:10px;flex-wrap:wrap"><button class="btn red" type="submit">Guardar configuración</button></div></form>
 <p class="note">Los datos del comercio en Redsys (nº de comercio, terminal y clave) se guardan cifrados en el servidor y no se ven aquí.</p>`
},
datos() {
  const s = S.set, ct = s.contact || {};
  const F = (id, l, v, ty, ph) => `<label>${l}<input class="in" id="${id}" ${ty ? `type="${ty}"` : ''} value="${esc(v || '')}" placeholder="${ph || ''}"></label>`;
  return `<div class="head"><div><h1>Datos de contacto</h1><p>Es lo que ve el cliente en su apartado Contacto. Los campos vacíos aparecen como «Por definir»; el horario y las redes vacías no se muestran.</p></div></div>
 <form id="fdat" class="two"><div class="box" style="display:grid;gap:12px"><h2>Para el cliente</h2>${F('ktel', 'Teléfono', ct.tel, 'tel', '985 000 000')}${F('kmail', 'Correo de contacto', ct.mail, 'email')}${F('kwa', 'WhatsApp', ct.wa, 'tel')}${F('kdir', 'Dirección', ct.dir, '', 'Calle, nº, Moreda de Aller')}${F('khor', 'Horario', ct.hor, '', 'Lunes a viernes, 9:00–14:00')}${F('kweb', 'Web', ct.web, 'url', APP_URL)}</div><div class="box" style="display:grid;gap:12px;align-content:start"><h2>Redes sociales</h2><p class="mini" style="margin:0">Pega el enlace de cada perfil (o el @usuario). El cliente las verá como iconos. Deja vacías las que no uséis.</p>${SOC.map(([k, l]) => F('k' + k, l, ct[k], '', SOCPH[k])).join('')}</div><div class="box" style="display:grid;gap:12px"><h2>Presentación</h2><label>Texto de presentación<textarea class="in" id="kintro" rows="3" style="height:auto;padding:10px 12px" placeholder="Estamos en Aller (Asturias)…">${esc(ct.intro || '')}</textarea></label></div>
 <div class="box" style="display:grid;gap:12px;align-content:start"><h2>Avisos internos</h2><label>Correos que reciben los avisos<textarea class="in" id="adm" rows="3" style="height:auto;padding:10px 12px" placeholder="uno por línea o separados por comas">${esc(admList(s.admin_email).join('\n'))}</textarea></label><p class="mini" style="margin:0">A estos correos llegan los pedidos cobrados y los mensajes de los clientes. Puedes poner varios, uno por línea. No los ve el cliente.</p><p class="err" id="aderr"></p></div>
 <div style="grid-column:1/-1;display:flex;justify-content:end"><button class="btn red" type="submit">Guardar datos</button></div></form>`
},
tienda() {
  const q = S.q.trim().toLowerCase(), vis = live().filter(p => p.visible), cs = S.cats.filter(c => c.visible);
  const srch = `<input class="srch" id="q" type="search" placeholder="Buscar en toda la tienda" value="${esc(S.q)}" aria-label="Buscar producto">`;
  const btns = `<button class="btn ghost" data-shop>Seguir comprando</button><button class="btn red" data-go="cesta">Ver cesta · ${cartQ()}</button>`;
  const grid = list => list.length ? `<div class="grid">${[...list].sort((a, b) => onOf(b) - onOf(a)).map(p => cardHTML(p)).join('')}</div>` : '<div class="empty">No hay artículos aquí por ahora.</div>';
  if (q) { const list = vis.filter(p => (p.name + ' ' + p.description + ' ' + (p.info || '') + ' ' + catNames(p)).toLowerCase().includes(q)); return `<div class="head"><div><div class="crumb"><button data-shop>Tienda</button>›<span>Búsqueda</span></div><h1>«${esc(S.q)}»</h1><p>${list.length} resultado${list.length === 1 ? '' : 's'}</p></div><div class="tools">${srch}${btns}</div></div>${grid(list)}` }
  if (S.cat) {
    const c = S.cat === 'ofertas' ? { name: 'Ofertas', description: 'Precios rebajados por tiempo limitado' } : S.cats.find(x => x.id == S.cat);
    if (!c) { S.cat = ''; return V.tienda() }
    const list = S.cat === 'ofertas' ? vis.filter(onOf) : vis.filter(p => inCat(p, S.cat));
    return `<div class="head"><div><div class="crumb"><button data-shop>Tienda</button>›<span>${esc(c.name)}</span></div><h1>${esc(c.name)}</h1><p>${esc(c.description || '')}</p></div><div class="tools">${btns}</div></div>${grid(list)}<p class="note">${shipNote()}</p>`
  }
  const of = vis.filter(onOf);
  return `<div class="head"><div><h1>Del ahumadero a tu mesa</h1><p>Productos de Aller, con la receta de Ca’l Xabú. Elige una categoría.</p></div><div class="tools">${srch}<button class="btn red" data-go="cesta">Ver cesta · ${cartQ()}</button></div></div>
 <div class="cg">${of.length ? `<button class="cc ofc" data-cat="ofertas"><div class="art">${pic(of[0])}<span class="ofr">-%</span><span class="ofb">Oferta</span></div><div class="cb"><h3>Ofertas</h3><small>${of.length} artículo${of.length > 1 ? 's' : ''} rebajado${of.length > 1 ? 's' : ''}</small></div></button>` : ''}${cs.map(c => { const n = vis.filter(p => inCat(p, c.id)).length; return `<button class="cc" data-cat="${c.id}"><div class="art">${catPic(c)}</div><div class="cb"><h3>${esc(c.name)}</h3><small>${esc(c.description || '')}</small><small><b>${n} artículo${n === 1 ? '' : 's'}</b></small></div></button>` }).join('')}</div>
 <p class="note">${shipNote()}</p>`
},
cesta() {
  const n = cartQ();
  return `<div class="head"><div><div class="crumb"><button data-shop>Tienda</button>›<span>Cesta</span></div><h1>Tu cesta</h1><p>${n ? `${n} unidad${n > 1 ? 'es' : ''}. Cambia cantidades o quita artículos antes de pagar.` : 'Todavía no has añadido nada.'}</p></div><div class="tools"><button class="btn ghost" data-shop>Seguir comprando</button></div></div>
 ${n ? `<div class="cesta">${cartHTML()}</div>` : '<div class="empty">La cesta está vacía.<div style="margin-top:14px"><button class="btn red" data-shop>Ir a la tienda</button></div></div>'}`
},
mis() {
  const mine = [...S.orders].sort((a, b) => b.id - a.id);
  const PGx = pager('mis', mine);
  return `<div class="head"><div><h1>Mis pedidos</h1><p>${S.me ? `Hola, ${esc(S.me.name || S.me.email)}.` : 'Compras como invitado: aquí verás los pedidos hechos desde este dispositivo. Regístrate para tenerlos siempre.'}</p></div>${S.me ? '' : '<div class="tools"><button class="btn" data-toreg>Crear cuenta</button></div>'}</div>
 <div class="list">${mine.length ? PGx.list.map(o => `<div class="ord"><div><span class="id">LC-${o.id}</span><small>${fd(o.created_at)}</small></div><div class="hide">${stHTML(o)}</div><div class="hide">${['enviado', 'incidencia'].includes(o.status) ? esc(o.carrier) + (o.tracking || o.tracking_url ? ' · ' + trkHTML(o) : '') + (dOn(o) ? '<small>' + (o.status === 'incidencia' ? 'Retrasado: llega el ' : 'Llega el ') + fd(dOn(o)) + '</small>' : '') : o.status === 'entregado' ? 'Entregado' + (o.delivered_at ? '<small>' + fd(o.delivered_at) + '</small>' : '') : o.status === 'pendiente_pago' ? '<small>El pago no se completó</small>' : o.status === 'preparado' ? 'Preparado, sale pronto' : o.status === 'cancelado' ? 'Cancelado' : 'Preparando tu pedido'}</div><div class="num hide">${eur(o.total)}</div><div class="hide">${o.status === 'pendiente_pago' ? `<button class="btn red" data-pay="${o.id}">Pagar</button>` : ''}</div><button class="btn ghost" data-ord="${o.id}">Ver</button></div>`).join('') : '<div class="empty">Aún no has hecho ningún pedido.</div>'}</div>${PGx.html}`
},
mensajes() {
  const th = S.msgs;
  return `<div class="head"><div><h1>Mensajes</h1><p>Escribe a La Corraina. Recibirás una copia de cada mensaje y nuestras respuestas también por correo.</p></div></div>
 <div class="box" style="display:grid;gap:14px;max-width:760px">${th.length ? `<div class="thr">${th.map(m => `<div class="bub ${m.sender === 'cliente' ? 'me' : ''}">${esc(m.body)}<small>${m.sender === 'cliente' ? 'Tú' : 'La Corraina'} · ${fdt(m.created_at)}</small></div>`).join('')}</div>` : '<div class="empty">Aún no hay mensajes.</div>'}
 <form id="fmsg" style="display:grid;gap:10px">${msgKey() ? '' : `<div class="f2"><label>Nombre<input class="in" id="gn" required autocomplete="name"></label><label>Correo electrónico<input class="in" id="ge" type="email" required autocomplete="email"></label></div>`}<label>Tu mensaje<textarea class="in" id="mt" required rows="3" style="height:auto;padding:10px 12px"></textarea></label><button class="btn red" type="submit">Enviar</button></form></div>`
},
contacto() {
  const ct = { ...(S.set.contact || {}) };
  SOC.forEach(([k]) => { if (ct.web && !ct[k] && SOCD[k].test(ct.web)) { ct[k] = ct.web; ct.web = '' } });
  const no = '<span style="color:var(--soft)">Por definir</span>', web = ct.web || APP_URL, soc = SOC.filter(([k]) => ct[k]);
  const rows = [['Teléfono', ct.tel ? `<a href="tel:${esc(ct.tel.replace(/[^\d+]/g, ''))}">${esc(ct.tel)}</a>` : no],
    ['Correo electrónico', ct.mail ? `<a href="mailto:${esc(ct.mail)}">${esc(ct.mail)}</a>` : no],
    ['WhatsApp', ct.wa && waNum(ct.wa).length >= 9 ? `<a href="https://wa.me/${waNum(ct.wa)}" target="_blank" rel="noopener">${esc(ct.wa)}</a>` : ct.wa ? esc(ct.wa) : no],
    ['Dirección', ct.dir ? esc(ct.dir) : no]]
    .concat(ct.hor ? [['Horario', esc(ct.hor)]] : [])
    .concat([['Web', `<a href="${esc(fixURL(web))}" target="_blank" rel="noopener">${esc(web.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>`]])
    .concat(soc.length ? [['Redes sociales', `<span class="soc">${soc.map(([k, l]) => `<a href="${esc(socURL(k, ct[k]))}" target="_blank" rel="noopener" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" width="22" height="22">${SOCI[k]}</svg></a>`).join('')}</span>`]] : []);
  return `<div class="head"><div><h1>Contacto</h1><p>${esc(ct.intro || 'Estamos en Aller (Asturias). Escríbenos para pedidos especiales, lotes de empresa o cualquier duda.')}</p></div></div>
 <div class="two"><div class="box"><h2>Datos de contacto</h2><dl class="cdl">${rows.map(([l, v]) => `<dt class="mini">${l}</dt><dd>${v}</dd>`).join('')}</dl></div>
 <form id="fcon" class="box" style="display:grid;gap:12px"><h2>Escríbenos</h2><label>Nombre<input class="in" id="kn" required autocomplete="name" value="${esc(S.me ? S.me.name : S.gmsg ? S.gmsg.name : '')}"></label><label>Correo electrónico<input class="in" id="ke" type="email" required autocomplete="email" value="${esc(msgKey())}" ${msgKey() ? 'readonly' : ''}></label><label>Mensaje<textarea class="in" id="km" required rows="5" style="height:auto;padding:10px 12px"></textarea></label><button class="btn red" type="submit">Enviar mensaje</button><p class="mini" style="margin:0">Recibirás una copia en tu correo y la respuesta en Mensajes.</p></form></div>`
},
bandeja() {
  const ks = threads(), conv = S.mt !== 'mail', q = S.mq.trim().toLowerCase();
  const inR = d => { const x = ymd(new Date(d)); return (!S.md1 || x >= S.md1) && (!S.md2 || x <= S.md2) };
  const all = conv
    ? ks.filter(x => (!S.mf || (S.mf === 'unread' ? x.un : S.mf === 'pend' ? x.last.sender === 'cliente' : x.last.sender === 'admin')) && inR(x.last.created_at) && (!q || (x.n + ' ' + x.k + ' ' + x.ms.map(m => m.body).join(' ')).toLowerCase().includes(q)))
    : S.mail.filter(m => (!S.mf || (S.mf === 'ok' ? m.ok : !m.ok)) && inR(m.created_at) && (!q || (m.to_email + ' ' + m.subject + ' ' + (m.error || '')).toLowerCase().includes(q)));
  const PGx = pager('bandeja', all), f = S.mq || S.mf || S.md1 || S.md2;
  const unread = ks.filter(x => x.un).length, pend = ks.filter(x => x.last.sender === 'cliente').length, fail = S.mail.filter(m => !m.ok).length;
  const opts = conv ? [['', 'Todas'], ['unread', 'Sin leer'], ['pend', 'Pendientes de responder'], ['resp', 'Respondidas']] : [['', 'Todos'], ['ok', 'Enviados'], ['err', 'No enviados']];
  const est = x => x.un ? `<span class="st s-nuevo">${x.un} sin leer</span>` : x.last.sender === 'cliente' ? '<span class="st s-preparando">Pendiente de responder</span>' : '<span class="st s-entregado">Respondida</span>';
  return `<div class="head"><div><h1>Mensajes ${ib('Conversaciones: los mensajes que escriben los clientes desde la app. Pulsa «Abrir» para leer la conversación y responder; la respuesta le llega también por correo. Correos enviados: registro de todos los correos que manda la tienda (confirmaciones de pedido, envíos, incidencias, invitaciones, respuestas…) y si se pudieron enviar.')}</h1><p>${ks.length} conversaciones · ${unread} sin leer · ${pend} pendiente${pend === 1 ? '' : 's'} de responder${fail ? ` · ${fail} correo${fail === 1 ? '' : 's'} sin enviar` : ''}.</p></div></div>
 <div class="otb">${[['conv', 'Conversaciones', ks.length], ['mail', 'Correos enviados', S.mail.length]].map(([k, l, n]) => `<button class="chip" data-mt="${k}" aria-pressed="${S.mt === k || (k === 'conv' && conv)}">${l} · ${n}</button>`).join('')}</div>
 <div class="hf box"><label class="hq">Buscar<input class="in srch" id="mq" type="search" placeholder="${conv ? 'Nombre, correo o texto del mensaje' : 'Destinatario o asunto'}" value="${esc(S.mq)}"></label>
 <label>Estado<select class="in" id="mf">${opts.map(([k, l]) => `<option value="${k}" ${S.mf === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
 <label>Desde<input class="in" type="date" id="md1" value="${S.md1}"></label><label>Hasta<input class="in" type="date" id="md2" value="${S.md2}"></label>${f ? '<button class="btn ghost" data-mclr>Quitar filtros</button>' : ''}</div>
 ${conv
  ? `<div class="scroll"><table><thead><tr><th>Cliente</th><th>Último mensaje</th><th style="text-align:right">Mensajes</th><th style="text-align:right">Fecha</th><th>Estado</th><th></th></tr></thead><tbody>${PGx.list.map(x => `<tr class="${x.un ? 'unrow' : ''}"><td><b>${esc(x.n)}</b><div class="mini">${esc(x.k)}</div></td><td class="it"><span class="mini">${x.last.sender === 'admin' ? 'La Corraina: ' : ''}</span>${esc(x.last.body.slice(0, 110))}${x.last.body.length > 110 ? '…' : ''}</td><td class="n">${x.ms.length}</td><td class="n mini" style="white-space:nowrap">${fdt(x.last.created_at)}</td><td>${est(x)}</td><td><button class="btn ${x.un || x.last.sender === 'cliente' ? 'red' : 'ghost'}" data-mk="${esc(x.k)}">Abrir</button></td></tr>`).join('') || `<tr><td colspan="6">${ks.length ? 'No hay conversaciones con estos filtros.' : 'Todavía no hay mensajes de clientes.'}</td></tr>`}</tbody></table></div>`
  : `<div class="scroll"><table><thead><tr><th>Fecha y hora</th><th>Destinatario</th><th>Asunto</th><th>Estado</th></tr></thead><tbody>${PGx.list.map(m => `<tr><td class="mini" style="white-space:nowrap">${fdt(m.created_at)}</td><td class="mini">${esc(m.to_email)}</td><td>${esc(m.subject)}</td><td>${m.ok ? '<span class="st s-entregado">Enviado</span>' : `<span class="st s-incidencia">No enviado</span><div class="mini">${esc(m.error || '')}</div>`}</td></tr>`).join('') || `<tr><td colspan="4">${S.mail.length ? 'No hay correos con estos filtros.' : 'Todavía no se ha enviado ningún correo.'}</td></tr>`}</tbody></table></div>`}
 ${PGx.html}`
}};

const cartHTML = () => {
  const its = Object.entries(S.cart).filter(([id, q]) => q > 0 && prod(id));
  const s = its.reduce((a, [id, q]) => a + pvp(prod(id)) * q, 0), env = shipFor(s), me = S.me || {};
  const v = k => esc(me[k] || '');
  return `<div class="box" style="display:grid;gap:12px">${its.map(([id, q]) => { const p = prod(id); return `<div class="li"><div class="art">${pic(p)}</div><div><b>${esc(p.name)}</b><div class="mini">${pvp(p) !== +p.price ? `<b style="color:var(--red)">${eur(pvp(p))}</b> <s>${eur(p.price)}</s>` : eur(p.price)} / ud.${dpc(p) ? ' · precio distribuidor' : ''}${p.description ? ' · ' + esc(p.description) : ''}</div><div class="qty" style="margin-top:6px"><button data-cq="${id}" data-d="-1" aria-label="Quitar uno">−</button><input class="qin" type="number" min="0" max="99" value="${q}" data-ci="${id}" aria-label="Unidades de ${esc(p.name)}"><button data-cq="${id}" data-d="1" aria-label="Añadir uno" ${q >= 99 ? 'disabled' : ''}>+</button><button class="rmv" data-crm="${id}" aria-label="Quitar ${esc(p.name)} de la cesta" title="Quitar de la cesta"><svg width="18" height="18"><use href="#i-del"/></svg></button></div></div><span class="lt2">${eur(pvp(p) * q)}</span></div>` }).join('')}
 <div class="tot"><div><span>Subtotal</span><span>${eur(s)}</span></div><div><span>Envío</span><span>${env ? eur(env) : 'Gratis'}</span></div>${env && +S.set.ship_free > 0 ? `<div class="mini">Te faltan ${eur(S.set.ship_free - s)} para el envío gratis.</div>` : ''}<div class="g"><span>Total</span><span>${eur(s + env)}</span></div></div></div>
 <form id="chk" class="box" style="display:grid;gap:12px">
 <h2>Tus datos</h2>${S.me ? '' : '<p class="mini" style="margin:0">Compras sin registrarte: te enviaremos la confirmación y el seguimiento a tu correo.</p>'}
 <label>Nombre y apellidos<input class="in" id="fn" required autocomplete="name" value="${v('name')}"></label>
 <div class="f2"><label>Correo electrónico<input class="in" id="fm" type="email" required autocomplete="email" value="${v('email')}"></label><label>Teléfono<input class="in" id="ft" required type="tel" autocomplete="tel" value="${v('phone')}" placeholder="Para el repartidor"></label></div>
 <h2 style="margin-top:6px">Dirección de envío</h2>
 <label>Calle, número, piso<input class="in" id="fa" required autocomplete="street-address" value="${v('address')}"></label>
 <div class="f2"><label>Código postal<input class="in" id="fc" required inputmode="numeric" pattern="[0-9]{5}" title="5 cifras" autocomplete="postal-code" value="${v('cp')}"></label><label>Población<input class="in" id="fp" required autocomplete="address-level2" value="${v('city')}"></label></div>
 <label>Provincia<input class="in" id="fpr" required autocomplete="address-level1" value="${v('province')}"></label>
 <label>Indicaciones para el reparto (opcional)<input class="in" id="fno" placeholder="Horario, portal, dejar en la tienda de al lado…"></label>
 <label class="ck"><input type="checkbox" id="ffa">Necesito factura</label>
 <div class="f2" id="fbox" hidden><label>NIF / CIF<input class="in" id="fnif" autocomplete="off"></label><label>Razón social<input class="in" id="frs"></label></div>
 ${S.me ? '' : '<label class="ck"><input type="checkbox" id="facc">Crear una cuenta con estos datos (te enviaremos un correo para poner tu contraseña)</label>'}
 <h2 style="margin-top:6px">Forma de pago</h2>${S.set.card_on || S.set.bizum_on ? `<div class="pm">${S.set.card_on ? `<label><input type="radio" name="pm" value="Tarjeta" required checked><span><b>Tarjeta <span class="logo-m" style="background:#1a1f71;height:22px;font-size:11px">VISA</span> <span class="logo-m" style="background:#eb001b;height:22px;font-size:11px">Mastercard</span></b><span class="mini">${esc(S.set.card_text)}</span></span></label>` : ''}${S.set.bizum_on ? `<label><input type="radio" name="pm" value="Bizum" required ${S.set.card_on ? '' : 'checked'}><span><b>Bizum <span class="logo-m" style="background:#05c3c3;height:22px;font-size:11px">bizum</span></b><span class="mini">${esc(S.set.bizum_text)}</span></span></label>` : ''}</div>
 <label class="ck"><input type="checkbox" id="fok" required>Acepto las condiciones de venta y la política de privacidad</label>
 <button class="btn red" type="submit" id="paybtn">🔒 Ir al pago seguro · ${eur(s + env)}</button>
 <p class="mini" style="margin:0">Pagarás en la página segura de tu banco (Redsys, con verificación 3D Secure). La Corraina no ve ni guarda los datos de tu tarjeta.${S.set.pay_mode !== 'real' ? ' <b>Tienda en pruebas: no se cobra nada.</b>' : ''}</p>` : '<div class="empty">Ahora mismo no se pueden hacer pedidos online. Inténtalo más tarde.</div>'}
 </form>`
};

// ---------- render ----------
const render = () => {
  const out = !S.me && !S.guest || S.setpw; document.body.classList.toggle('out', out);
  if (out) { $('#login').innerHTML = loginHTML(); drawQR($('#lgqr'), APP_URL).catch(() => { const w = $('.lqr'); if (w) w.remove() }); return }
  if (!NAV[role()].some(n => n[0] === S.view)) S.view = NAV[role()][0][0];
  $('#nav1').innerHTML = navHTML(); $('#nav2').innerHTML = navHTML(); $('#nav2').style.setProperty('--n', NAV[role()].length);
  $('#role1').innerHTML = userHTML(); $('#role2').innerHTML = userHTML();
  $('#cartTop').style.display = role() === 'cliente' ? '' : 'none'; $('#invTop').style.display = $('#invSide').style.display = role() === 'cliente' ? '' : 'none';
  $('#view').innerHTML = (S.asClient && realAdmin() ? `<div class="ascb"><span><b>Vista de cliente.</b> Ves la tienda como un cliente con precio de tienda. Los pedidos y mensajes que hagas aquí son reales.</span><button class="btn" data-asclient>Volver a administración</button></div>` : '') + V[S.view](); $('#cartN').textContent = cartQ();
  if (S.view === 'mensajes') markClientRead();
  if (S.view === 'panel') drawMap(); else if (MAP) { MAP.remove(); MAP = null }
  addTips($('#view'));
  if (DEFER) { const f = DEFER; DEFER = null; f() }
};
function markClientRead() {
  const un = S.msgs.filter(m => m.sender === 'admin' && !m.read);
  if (!un.length || !S.me) return;
  un.forEach(m => m.read = true);
  sb.from('messages').update({ read: true }).in('id', un.map(m => m.id)).then(() => { $('#nav1').innerHTML = navHTML(); $('#nav2').innerHTML = navHTML() });
}
const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 2800) };
const go = v => { S.view = v; if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); render(); window.scrollTo(0, 0) };
const dlg = html => { const g = $('#dlg'); g.innerHTML = html; addTips(g); if (!g.open) g.showModal(); return g };
const info = (t, p) => dlg(`<h2>${t}</h2><p>${p}</p><div style="display:flex;justify-content:end"><button class="btn" data-dclose>Entendido</button></div>`);
const confirmDlg = (t, p, btn, attr) => dlg(`<h2>${t}</h2><p>${p}</p><div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap"><button class="btn ghost" data-dclose>Cancelar</button><button class="btn red" ${attr}>${btn}</button></div>`);
async function act(fnc, ok) { try { await fnc(); if (ok) toast(ok); return true } catch (e) { toast(tr(e)); return false } }
const reload = async () => { await loadAll(); render() };

// ---------- paginación (25 por página) ----------
const PGN = 25;
const pager = (k, all) => {
  const pages = Math.max(1, Math.ceil(all.length / PGN)); let p = S.pg[k] || 0; if (p >= pages) p = S.pg[k] = 0;
  const list = all.slice(p * PGN, p * PGN + PGN);
  return { list, html: pages > 1 ? `<div class="pgr"><button class="btn ghost" data-pg="${k}" data-pgn="${p - 1}" ${p ? '' : 'disabled'}>‹ Anterior</button><span>Página <b>${p + 1}</b> de ${pages} · ${p * PGN + 1}–${p * PGN + list.length} de ${all.length}</span><button class="btn ghost" data-pg="${k}" data-pgn="${p + 1}" ${p + 1 < pages ? '' : 'disabled'}>Siguiente ›</button></div>` : '' };
};

// ---------- botones de información ----------
const ib = t => `<button type="button" class="ib" data-tip="${esc(t)}" aria-label="Más información" title="Más información">i</button>`;
const TIPS = {
  pn: 'Nombre del artículo tal como lo verá el cliente en la tienda.',
  pp: 'Precio de venta al público por unidad, con IVA incluido.',
  pw: 'Formato o peso que se muestra bajo el nombre, por ejemplo «Ristra 500 g».',
  pof: 'Marca esta casilla para poner el artículo en oferta: se mostrará el precio rebajado y el original tachado.',
  ppct: 'Porcentaje de descuento sobre el PVP. Si lo cambias, el precio en oferta se calcula solo.',
  ppo: 'Precio final rebajado. Si lo escribes, el porcentaje de descuento se calcula solo.',
  pa: 'Si lo desmarcas, el artículo deja de verse en la tienda pero no se borra.',
  cn: 'Nombre de la categoría tal como aparece en la tienda.',
  cd: 'Frase corta que acompaña a la categoría en la portada de la tienda.',
  shc: 'Lo que paga el cliente por el envío de cada pedido, con IVA incluido. Pon 0 si el envío es siempre gratis.',
  shf: 'A partir de este importe de compra el envío es gratis. Déjalo vacío o en 0 para no ofrecer envío gratis.',
  shz: 'Zona a la que haces envíos; se muestra al cliente junto al coste de envío.',
  ctxt: 'Texto que lee el cliente al elegir pago con tarjeta.',
  btxt: 'Texto que lee el cliente al elegir pago con Bizum.',
  ktel: 'Teléfono de la tienda. En el móvil del cliente, al pulsarlo se abre la llamada.',
  kmail: 'Correo de contacto que ve el cliente. Al pulsarlo se abre su programa de correo.',
  kwa: 'Número de WhatsApp de la tienda. Al pulsarlo, el cliente abre una conversación de WhatsApp con este número. Si no es de España, empieza por el prefijo del país.',
  kdir: 'Dirección del obrador o tienda que verá el cliente.',
  khor: 'Horario de atención. Si lo dejas vacío no aparece.',
  kweb: 'Página web de la tienda. Si la dejas vacía se muestra la dirección de esta app.',
  kintro: 'Texto de presentación que aparece en la pantalla de contacto del cliente.',
  adm: 'Correos en los que La Corraina recibe los avisos de pedidos cobrados y de mensajes de clientes. Escribe uno por línea (o sepáralos con comas): el aviso llega a todos. Si lo dejas vacío, llegan al correo de la tienda.',
  un: 'Nombre y apellidos del usuario.', ue: 'Correo con el que entra en la app. Le llegará el enlace para crear su contraseña.',
  ur: 'Cliente: compra en la tienda. Administrador: gestiona artículos, pedidos, envíos y ajustes.',
  ut: 'Teléfono de contacto para el reparto.', ua: 'Dirección de envío habitual; se rellena sola al comprar.',
  acar: 'Empresa de transporte que recoge y entrega el pedido.',
  atrk: 'Pega el enlace de seguimiento que te da el transportista; el cliente lo recibirá por correo. Si solo tienes el número, escríbelo y el enlace se forma solo para SEUR, Correos, Correos Express, MRW y GLS.',
  adate: 'Día en que el pedido se marcará solo como entregado si no anotas nada más. Por defecto, 48 horas después del envío.',
  atext: 'Explicación que recibirá el cliente por correo. En una incidencia, escribe lo que te ha comunicado el transportista.',
  amail: 'Si está marcada, el cliente recibe un correo con este cambio. Desmárcala para registrar el cambio sin avisarle.',
  est: 'Estado del pedido. Cambiarlo a mano no envía correo salvo que marques la casilla de abajo.',
  ecar: 'Empresa de transporte del envío.',
  etrk: 'Enlace de seguimiento del transportista (o el número).',
  edate: 'Fecha en la que el pedido pasará solo a «Entregado».',
  einc: 'Texto de la incidencia del transporte, si la hay.',
  enot: 'Indicaciones del cliente para el reparto o notas internas del pedido.',
  emsg: 'Texto opcional que se añade al correo para el cliente y queda en el historial.',
  ha: 'Administrador: cambios hechos a mano. Automático: el pago confirmado y la entrega automática. Cliente: la creación del pedido.',
  hq: 'Busca en cualquier dato del movimiento y de su pedido: detalle, artículos, población, teléfono, transportista, nº de seguimiento, referencia de pago, incidencia…',
  fnif: 'Rellénalo solo si necesitas factura a nombre de una empresa o autónomo.',
  fno: 'Cualquier indicación útil para el repartidor: portal, horario, a quién dejarlo…',
};
function addTips(root) {
  if (!root) return;
  for (const id in TIPS) {
    const el = root.querySelector('#' + id); if (!el) continue;
    const lb = el.closest('label'); if (!lb || lb.dataset.tipd) continue; lb.dataset.tipd = '1';
    const tn = [...lb.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    const w = document.createElement('span'); w.className = 'lbt'; w.innerHTML = ib(TIPS[id]);
    if (tn) { tn.before(w); w.prepend(tn) } else lb.appendChild(w);
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tip]');
  const open = document.querySelector('.tipx');
  if (!b) { if (open && !e.target.closest('.tipx')) open.remove(); return }
  e.preventDefault(); e.stopPropagation();
  const was = open && open._b === b; if (open) open.remove(); if (was) return;
  const t = document.createElement('div'); t.className = 'tipx'; t.setAttribute('role', 'note'); t.textContent = b.dataset.tip; t._b = b;
  const host = b.closest('label, h1, h2') || b.parentElement; host.after(t);
}, true);

// ---------- mensajes ----------
const threads = () => [...new Set(S.msgs.map(m => m.thread))].map(k => { const ms = S.msgs.filter(m => m.thread === k); return { k, n: ms[0].name, last: ms[ms.length - 1], un: ms.filter(m => m.sender === 'cliente' && !m.read).length, ms } }).sort((a, b) => b.last.id - a.last.id);
const threadDlg = k => {
  const x = threads().find(t => t.k === k); if (!x) return; S.mk = k;
  if (x.un) { sb.from('messages').update({ read: true }).eq('thread', x.k).eq('sender', 'cliente').eq('read', false).then(() => { }); x.ms.forEach(m => { if (m.sender === 'cliente') m.read = true }); render() }
  const g = dlg(`<div class="pyh"><h2>${esc(x.n)}</h2><span class="mini">${esc(x.k)}</span></div><div class="thr" style="max-height:min(52vh,460px);overflow:auto;margin:12px 0">${x.ms.map(m => `<div class="bub ${m.sender === 'admin' ? 'me' : ''}">${esc(m.body)}<small>${m.sender === 'admin' ? 'La Corraina' : esc(m.name)} · ${fdt(m.created_at)}</small></div>`).join('')}</div>
 <form id="frep" style="display:grid;gap:10px"><label>Respuesta<textarea class="in" id="rt2" required rows="3" style="height:auto;padding:10px 12px" placeholder="Le llegará también por correo"></textarea></label><div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap"><button type="button" class="btn ghost" data-dclose>Cerrar</button><button class="btn red" type="submit">Responder</button></div></form>`);
  const t = g.querySelector('.thr'); if (t) t.scrollTop = t.scrollHeight;
};

// ---------- diálogos ----------
const pedTabs = () => { const pd = S.orders.filter(paid); return { pend: pd.filter(isPend), prep: pd.filter(o => o.status === 'preparado'), todos: [...S.orders], sinpago: S.orders.filter(o => o.status === 'pendiente_pago'), canc: S.orders.filter(o => o.status === 'cancelado') } };
const pedMatch = o => { const q = S.oq.trim().toLowerCase(); return (!S.oc || o.name === S.oc) && (!q || (`lc-${o.id} ${o.name} ${o.city} ${o.email} ${o.phone}`).toLowerCase().includes(q)) };
const histList = () => {
  const om = new Map(S.orders.map(o => [o.id, o])), hn = S.ho.trim().toLowerCase().replace(/\s+/g, ''), on = /^(lc-?)?\d+$/.test(hn) ? hn.replace(/\D/g, '') : '', c = S.hc.trim().toLowerCase(), q = S.hq.trim().toLowerCase();
  return S.events.filter(e => { const o = om.get(e.order_id) || {}, d = ymd(new Date(e.at));
    return (!hn || (on && String(e.order_id).includes(on)) || ((o.tracking || '') + ' ' + (o.tracking_url || '')).toLowerCase().replace(/\s+/g, '').includes(hn)) && (!c || `${o.name || ''} ${o.email || ''} ${o.phone || ''} ${o.company || ''} ${o.nif || ''}`.toLowerCase().includes(c)) && (!S.hs || e.to_status === S.hs) && (!S.ha || e.actor === S.ha)
      && (!S.hd1 || d >= S.hd1) && (!S.hd2 || d <= S.hd2) && (!q || `${e.detail} ${e.actor_name} ${STL[e.from_status] || ''} ${STL[e.to_status] || ''} LC-${e.order_id} ${o.name || ''} ${o.email || ''} ${o.phone || ''} ${o.city || ''} ${o.province || ''} ${o.carrier || ''} ${o.tracking || ''} ${o.incident || ''} ${o.pay_method || ''} ${o.pay_ref || ''} ${itemsTxt(o)}`.toLowerCase().includes(q)) });
};
const in2 = d => ymd(new Date(Date.now() + d * 864e5));
const actDlg = (k, ids) => {
  const os = ids.map(i => S.orders.find(o => o.id === i)).filter(Boolean), one = os.length === 1 ? os[0] : null;
  const cur = one && dOn(one) ? ymd(new Date(dOn(one))) : '';
  const T = { preparar: ['El pedido pasa a Envíos como preparado, listo para que lo recoja el transportista.', 'Le dice al cliente que su pedido ya está preparado y embalado, y que recibirá el enlace de seguimiento cuando salga.', true],
    enviar: ['Elige el transportista y pega el enlace (o el número) de seguimiento que te haya dado.', 'Le envía al cliente el transportista, el enlace de seguimiento y la fecha de entrega prevista.', true],
    incidencia: ['Anota el problema que te ha comunicado el transportista y la nueva fecha de entrega.', 'Le explica al cliente la incidencia y le da la nueva fecha de entrega.', true],
    entregar: ['No hace falta hacerlo a mano: se marca solo en la fecha de entrega prevista.', 'Le confirma al cliente que su pedido figura como entregado.', false],
    cancelar: ['El pedido queda cancelado y deja de contar en las ventas. Si ya estaba cobrado, haz la devolución desde la pasarela de pago.', 'Le avisa al cliente de la cancelación y del motivo, si lo escribes.', true] }[k];
  dlg(`<form id="fact" data-a="${k}" data-ids="${ids.join(',')}" style="display:grid;gap:12px"><h2>${OA[k]} · ${one ? 'LC-' + one.id : ids.length + ' pedidos'}</h2>
 <p class="mini" style="margin:0">${one ? `${esc(one.name)} · ${esc(one.address)}, ${esc(one.cp)} ${esc(one.city)}` : ids.map(i => 'LC-' + i).join(', ')}</p><p style="margin:0">${T[0]}</p>
 ${k === 'enviar' ? `<label>Transportista<select class="in" id="acar">${CAR.map(c => `<option ${one && one.carrier === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>${one ? `<label>Enlace o nº de seguimiento<input class="in" id="atrk" placeholder="Pega aquí el enlace del transportista" value="${esc(one.tracking_url || one.tracking || '')}"></label>` : '<p class="mini" style="margin:0">Con varios pedidos a la vez no se pide el seguimiento; puedes añadirlo luego en cada uno con «Editar».</p>'}<label>Entrega prevista<input class="in" type="date" id="adate" min="${in2(0)}" value="${in2(2)}"></label>` : ''}
 ${k === 'incidencia' ? `<label>Qué ha pasado<textarea class="in" id="atext" rows="3" required placeholder="Ej.: ausente en la entrega, la agencia lo intentará de nuevo mañana">${one && one.status === 'incidencia' ? esc(one.incident || '') : ''}</textarea></label><label>Nueva fecha de entrega<input class="in" type="date" id="adate" min="${in2(0)}" value="${cur && cur > in2(0) ? cur : in2(2)}"></label>` : ''}
 ${k === 'cancelar' ? '<label>Motivo (opcional)<input class="in" id="atext" placeholder="Ej.: a petición del cliente"></label>' : ''}
 <label class="ck"><input type="checkbox" id="amail" ${T[2] ? 'checked' : ''}>Enviar correo al cliente</label><p class="mini" style="margin:-6px 0 0">${T[1]}</p>
 <div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap"><button type="button" class="btn ghost" data-dclose>Volver</button><button class="btn red" type="submit">${OA[k]}</button></div></form>`);
};
const editDlg = o => {
  const dv = dOn(o) ? ymd(new Date(dOn(o))) : '';
  dlg(`<form id="fedit" data-id="${o.id}" style="display:grid;gap:12px"><h2>Editar pedido LC-${o.id}</h2><p class="mini" style="margin:0">${esc(o.name)} · ${esc(o.city)}. Corrige lo que haga falta: el cambio queda anotado en el historial.</p>
 <div class="f2"><label>Estado<select class="in" id="est">${Object.entries(STL).map(([k, l]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Transportista<select class="in" id="ecar"><option value="">—</option>${CAR.map(c => `<option ${o.carrier === c ? 'selected' : ''}>${c}</option>`).join('')}${o.carrier && !CAR.includes(o.carrier) ? `<option selected>${esc(o.carrier)}</option>` : ''}</select></label></div>
 <label>Enlace o nº de seguimiento<input class="in" id="etrk" value="${esc(o.tracking_url || o.tracking || '')}"></label>
 <label>Entrega prevista<input class="in" type="date" id="edate" value="${dv}"></label>
 <label>Incidencia<textarea class="in" id="einc" rows="2">${esc(o.incident || '')}</textarea></label>
 <label>Notas del pedido<textarea class="in" id="enot" rows="2">${esc(o.notes || '')}</textarea></label>
 <label>Mensaje para el cliente (opcional)<textarea class="in" id="emsg" rows="2" placeholder="Se añade al correo y queda en el historial"></textarea></label>
 <label class="ck"><input type="checkbox" id="amail">Enviar correo al cliente con el pedido actualizado</label>
 <div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap"><button type="button" class="btn ghost" data-dclose>Volver</button><button class="btn red" type="submit">Guardar cambios</button></div></form>`);
};
const ordDlg = o => {
  const adm = isAdmin(), evs = adm ? S.events.filter(e => e.order_id === o.id).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : a.id - b.id) : [];
  const ship = o.carrier ? `<br>Envío: ${esc(o.carrier)}${o.tracking || o.tracking_url ? ' · seguimiento ' + trkHTML(o) : ''}${dOn(o) && ['enviado', 'incidencia'].includes(o.status) ? ' · entrega prevista ' + fLong(dOn(o)) : ''}` : '';
  dlg(`<div style="display:flex;justify-content:space-between;gap:10px;align-items:start"><div><h2>Pedido LC-${o.id}</h2><div class="mini">${fdt(o.created_at)} · ${esc(o.name)} · ${esc(o.city)}</div></div>${stHTML(o)}</div><div class="scroll" style="margin:14px 0"><table class="odt"><thead><tr><th>Producto</th><th style="text-align:right">Uds.</th><th style="text-align:right">Precio web</th><th style="text-align:right">Dto.</th><th style="text-align:right">Precio final</th><th style="text-align:right">Importe</th></tr></thead><tbody>${items(o).map(i => { const l = lpr(i), u = +i.unit_price, p = l > 0 ? (l - u) / l * 100 : 0; return `<tr><td>${esc(i.name)}</td><td class="n">${i.qty}</td><td class="n">${eur(l)}</td><td class="n">${p > 0.05 ? pctTxt(p) : '—'}</td><td class="n">${eur(u)}</td><td class="n">${eur(u * i.qty)}</td></tr>` }).join('')}${(() => { const x = odisc(o); return `<tr class="odsum"><td colspan="2">Subtotal a precio web</td><td colspan="3"></td><td class="n">${eur(x.web)}</td></tr><tr class="odsum"><td colspan="2"><b>Descuento aplicado</b>${isAdmin() ? ` <span class="mini">· ${buyerType(o)}</span>` : ''}</td><td colspan="2"></td><td class="n"><b>${x.d > 0 ? pctTxt(x.pct) : '0 %'}</b></td><td class="n"><b>${x.d > 0 ? '−' + eur(x.d) : eur(0)}</b></td></tr><tr class="odsum"><td colspan="5">Subtotal</td><td class="n">${eur(x.fin)}</td></tr>` })()}<tr><td colspan="5">Envío</td><td class="n">${+o.ship_cost ? eur(o.ship_cost) : 'Gratis'}</td></tr><tr><td colspan="5"><b>Total</b></td><td class="n"><b>${eur(o.total)}</b></td></tr></tbody></table></div>
 <p class="mini">${esc(o.address)}, ${esc(o.cp)} ${esc(o.city)} (${esc(o.province)}) · ${esc(o.phone)}${o.notes ? '<br>Indicaciones: ' + esc(o.notes) : ''}${o.nif ? '<br>Factura: ' + esc(o.nif) + ' ' + esc(o.company) : ''}<br>Pago: ${esc(o.pay_method)} · ${o.paid_at ? 'cobrado' + (o.pay_ref ? ' (ref. ' + esc(o.pay_ref) + ')' : '') : '<b style="color:var(--red)">pendiente de cobro</b>'}${ship}${o.status === 'incidencia' && o.incident ? `<br><b style="color:var(--red)">Incidencia:</b> ${esc(o.incident)}` : ''}</p>
 ${adm ? `<h3 style="margin:6px 0 8px;font-size:15px">Historial del pedido</h3><div class="tl">${evs.map(e => `<div><i></i><b>${STL[e.to_status] || 'Cambio'}</b> <span class="mini">${fdt(e.at)} · ${ACT[e.actor] || ''}${e.actor_name ? ' (' + esc(e.actor_name) + ')' : ''}${e.mailed ? ' · ✉ correo al cliente' : ''}</span>${e.detail ? `<div class="mini">${esc(e.detail)}</div>` : ''}</div>`).join('') || '<div class="mini">Sin movimientos registrados.</div>'}</div>` : ''}
 <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:end;margin-top:14px">${adm ? nextActs(o).map((k, i) => oaBtn(k, o, i ? 'ghost' : 'red')).join('') + (FROM.cancelar.includes(o.status) ? oaBtn('cancelar', o) : '') + `<button class="btn ghost" data-oedit="${o.id}">Editar</button><button class="btn ghost" data-hist="${o.id}">Ver en Historial</button>` : ''}${!adm && o.status === 'pendiente_pago' ? `<button class="btn red" data-pay="${o.id}">Pagar</button>` : ''}${!adm && o.tracking_url ? `<a class="btn red" href="${esc(o.tracking_url)}" target="_blank" rel="noopener">Seguir el envío</a>` : ''}<button class="btn ghost" data-dclose>Cerrar</button></div>`)
};

// artículos
let D = null;
const imgsHTML = () => D.imgs.map((x, i) => `<figure class="${i ? '' : 'cov'}"><img src="${esc(x.url)}" alt="Imagen ${i + 1}"><button type="button" class="rm" data-rmi="${i}" aria-label="Quitar imagen">×</button>${i ? `<button type="button" class="cv" data-cvi="${i}">Portada</button>` : '<button type="button" class="cv" tabindex="-1">Portada ✓</button>'}</figure>`).join('') + (D.imgs.length < 6 ? '<label class="drop" title="Añadir imágenes">+<input type="file" id="pimg" accept="image/*" multiple aria-label="Añadir imágenes"></label>' : '');
const pvHTML = () => cardHTML({ ...D, id: 'pre', images: D.imgs.map(x => x.url) }, true) + (onOf(D) ? `<p class="mini" style="margin:0">El cliente ahorra ${eur(D.price - pvp(D))} por unidad.</p>` : '<p class="mini" style="margin:0">Así lo verá el cliente en la tienda.</p>');
const lotHTML = () => {
  const s = lotSum(D), save = s > 0 && D.price > 0 ? s - D.price : 0;
  return (D.components.length ? `<div class="lotr">${D.components.map((c, i) => { const x = prod(c.id); if (!x) return ''; return `<div><span>${esc(x.name)}<small class="mini"> · ${eur(pvp(x))}/ud.</small></span><input class="in" type="number" min="1" max="99" value="${c.qty}" data-lq="${i}" aria-label="Unidades de ${esc(x.name)}"><b>${eur(pvp(x) * c.qty)}</b><button type="button" class="rmv" data-lrm="${i}" aria-label="Quitar ${esc(x.name)} del lote" title="Quitar"><svg width="16" height="16"><use href="#i-del"/></svg></button></div>` }).join('')}</div>` : '<p class="mini" style="margin:0 0 8px">Añade al menos un artículo.</p>')
   + (s ? `<div class="lots"><span>Por separado: <b>${eur(s)}</b>${D.price > 0 ? ` · Precio del lote: <b>${eur(D.price)}</b>${save > 0 ? ` · <span style="color:var(--ok)">ahorro ${eur(save)} (${Math.round(save / s * 100)} %)</span>` : save < 0 ? ' · <span style="color:var(--warn)">más caro que por separado</span>' : ''}` : ''}</span><span class="lotq">Precio:${[0, 5, 10, 15, 20].map(k => `<button type="button" class="chip" data-lpr="${k}">${k ? '−' + k + ' %' : 'Igual'}</button>`).join('')}<button type="button" class="chip" data-ldesc>Usar como descripción</button></span></div>` : '');
};
const refreshPF = () => { if ($('#lotl')) $('#lotl').innerHTML = lotHTML(); $('#pvw').innerHTML = pvHTML(); $('#imgs').innerHTML = imgsHTML(); $('#ofx').classList.toggle('on', D.on_offer); $('#ofx').querySelectorAll('.oi').forEach(x => x.disabled = !D.on_offer) };
const prodForm = (p, lot) => {
  D = p ? { ...p, cat_ids: pcats(p), imgs: p.images.map(url => ({ url })) } : { name: '', category_id: '', cat_ids: [], description: '', info: '', price: 0, on_offer: false, offer_pct: 0, visible: true, imgs: [] };
  D.dist = Object.fromEntries(S.pd.filter(x => p && x.product_id === p.id).map(x => [x.user_id, String(+x.pct).replace('.', ',')]));
  D.lot = !!(lot || isLot(p)); D.components = (p && p.components || []).map(c => ({ id: +c.id, qty: +c.qty || 1 }));
  if (D.lot && !p) { D.cat_ids = [/lote|cesta/i, /^otros$/i].map(rx => (S.cats.find(c => rx.test(c.name)) || {}).id).filter(Boolean); D.category_id = D.cat_ids[0] || '' }
  const T = D.lot ? (p ? 'Editar lote' : 'Nuevo lote') : (p ? 'Editar artículo' : 'Nuevo artículo');
  const g = dlg(`<form id="pf" data-id="${p ? p.id : ''}"><h2 style="margin-bottom:14px">${T}</h2><div class="pfg"><div style="display:grid;gap:12px">
 <label>Nombre<input class="in" id="pn" required value="${esc(D.name)}" ${D.lot ? 'placeholder="Lote La Corraina, Cesta de Navidad…"' : ''}></label>
 ${D.lot ? `<div class="lotx"><div class="lbh">Artículos del lote ${ib('Elige los artículos que forman el lote y cuántas unidades lleva de cada uno. Verás lo que costarían comprados por separado para fijar el precio del lote; los botones de descuento lo calculan por ti.')}</div><div id="lotl"></div><select class="in" id="ladd" aria-label="Añadir artículo al lote"><option value="">+ Añadir artículo al lote…</option>${live().filter(x => !isLot(x) && (!p || x.id !== p.id)).map(x => `<option value="${x.id}">${esc(x.name)} · ${eur(pvp(x))}</option>`).join('')}</select></div>` : ''}
 <label>Precio PVP (€, IVA incl.)<input class="in" id="pp" inputmode="decimal" placeholder="Vacío = «Precio próximamente»" value="${D.price ? fx(D.price) : ''}"></label>
 <div><div class="lbh">Categorías ${ib('Marca todas las secciones de la tienda en las que quieres que aparezca el artículo. La primera que marques es la principal: es la que se ve en la etiqueta de la ficha.')}</div><div class="cks">${S.cats.map(c => `<label class="ck"><input type="checkbox" data-pcat="${c.id}" ${D.cat_ids.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('') || '<span class="mini">Crea antes alguna categoría.</span>'}</div></div>
 ${dists().length ? `<div class="dstx"><div class="lbh">Descuento para distribuidores ${ib('Obligatorio: indica el descuento (%) que tendrá cada distribuidor en este artículo. Se resta del precio final (con la oferta, si la hay) y es el precio que verá y pagará ese distribuidor. Pon 0 si no tiene descuento.')}</div><div class="dstr">${dists().map(u => `<label><span>${esc(u.name || u.email)}${u.blocked ? ' <small class="mini">(bloqueado)</small>' : ''}</span><span class="dpi"><input class="in" inputmode="decimal" required data-dpu="${u.id}" value="${esc(D.dist[u.id] ?? '')}" aria-label="Descuento de ${esc(u.name || u.email)}">%</span></label>`).join('')}</div><div class="dsta"><span class="mini">Mismo descuento para todos:</span><span class="dpi"><input class="in" id="dpallv" inputmode="decimal" aria-label="Descuento para todos">%</span><button type="button" class="chip" data-dpall>Aplicar a todos</button></div></div>` : ''}
 <label>Formato <span class="mini">(se ve en la tarjeta de la tienda)</span><input class="in" id="pw" placeholder="Sobre de 100 g, Pieza 450 g, Paquete 1 kg…" value="${esc(D.description)}"></label>
 <label>Ficha del artículo <span class="mini">(ingredientes, conservación… se ve al pulsar el artículo)</span><textarea class="in" id="pi" rows="6" placeholder="Ingredientes: …">${esc(D.info || '')}</textarea></label>
 <div><div style="font:500 14px Poppins;margin-bottom:6px">Imágenes <span class="mini">(hasta 6; la primera es la portada)</span></div><div class="imgs" id="imgs"></div></div>
 <div class="ofbox" id="ofx"><label class="ck"><input type="checkbox" id="pof" ${D.on_offer ? 'checked' : ''}>Artículo en oferta</label>
 <div class="f2"><label>Descuento (%)<input class="in oi" id="ppct" inputmode="decimal" value="${D.offer_pct ? fx(D.offer_pct).replace(',00', '') : ''}"></label><label>PVP en oferta (€)<input class="in oi" id="ppo" inputmode="decimal" value="${D.on_offer && D.offer_pct ? fx(pvp(D)) : ''}"></label></div><p class="mini" style="margin:0">Escribe el porcentaje o el precio final: el otro se calcula solo.</p></div>
 <label class="ck"><input type="checkbox" id="pa" ${D.visible ? 'checked' : ''}>Visible en la tienda</label>
 <p class="err" id="perr"></p></div>
 <div class="pv"><div style="font:500 14px Poppins">Vista del cliente</div><div id="pvw"></div></div></div>
 <div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap;margin-top:16px"><button type="button" class="btn ghost" data-dclose>Cancelar</button><button class="btn red" type="submit">${p ? 'Guardar cambios' : D.lot ? 'Crear lote' : 'Crear artículo'}</button></div></form>`);
  g.classList.add('wide'); refreshPF();
};
const shrink = f => new Promise((ok, ko) => { const r = new FileReader(); r.onerror = ko; r.onload = () => { const im = new Image(); im.onerror = ko; im.onload = () => { const m = 1200, k = Math.min(1, m / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); c.toBlob(b => b ? ok(b) : ko(), 'image/jpeg', .84) }; im.src = r.result }; r.readAsDataURL(f) });
const upload = async (blob, folder) => { const path = `${folder}/${crypto.randomUUID()}.jpg`; must(await sb.storage.from('media').upload(path, blob, { contentType: 'image/jpeg' })); return sb.storage.from('media').getPublicUrl(path).data.publicUrl };

// categorías
let CD = null;
const cimgHTML = () => CD.img ? `<div class="imgs"><figure class="cov"><img src="${esc(CD.img.url)}" alt="Imagen de la categoría"><button type="button" class="rm" data-rmci aria-label="Quitar imagen">×</button></figure></div>` : '<div class="imgs"><label class="drop" title="Subir imagen">+<input type="file" id="cimg" accept="image/*" aria-label="Subir imagen"></label></div>';
const catForm = c => {
  CD = { img: c && c.image_url ? { url: c.image_url } : null };
  dlg(`<form id="fcat" data-id="${c ? c.id : ''}" style="display:grid;gap:12px"><h2>${c ? 'Editar categoría' : 'Nueva categoría'}</h2>
 <label>Nombre<input class="in" id="cn" required value="${esc(c ? c.name : '')}"></label>
 <label>Descripción corta<input class="in" id="cd" value="${esc(c ? c.description : '')}" placeholder="Se muestra bajo el nombre"></label>
 <div><div style="font:500 14px Poppins;margin-bottom:4px">Imagen</div><div id="cimgs">${cimgHTML()}</div></div>
 <div><div class="lbh">Artículos de esta categoría ${ib('Marca los artículos que quieres que aparezcan en esta categoría. Un artículo puede estar a la vez en varias categorías; en gris se ven las otras en las que ya está.')}</div>${live().length > 6 ? '<input class="in" id="cps" type="search" placeholder="Buscar artículo" aria-label="Buscar artículo" style="margin-bottom:6px">' : ''}<div class="cks cpl" id="cpl">${live().map(p => { const o = pcats(p).filter(x => !c || x !== c.id).map(catName).filter(Boolean).join(', '); return `<label class="ck" data-pn="${esc(p.name.toLowerCase())}"><input type="checkbox" data-cprod="${p.id}" ${c && inCat(p, c.id) ? 'checked' : ''}><span>${esc(p.name)}${o ? `<small class="mini"> · ${esc(o)}</small>` : ''}</span></label>` }).join('') || '<span class="mini">Todavía no hay artículos.</span>'}</div></div>
 <label class="ck"><input type="checkbox" id="ca" ${!c || c.visible ? 'checked' : ''}>Visible en la tienda</label><p class="err" id="cerr"></p>
 <div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap"><button type="button" class="btn ghost" data-dclose>Cancelar</button><button class="btn red" type="submit">${c ? 'Guardar' : 'Crear categoría'}</button></div></form>`)
};

const userForm = u => {
  const e = u || { name: '', email: '', role: 'cliente', phone: '', address: '', cp: '', city: '', province: '' }, self = u && u.id === S.me.id;
  dlg(`<form id="fnu" data-id="${u ? u.id : ''}" style="display:grid;gap:12px"><h2>${u ? 'Editar usuario' : 'Nuevo usuario'}</h2>
 <div class="f2"><label>Nombre<input class="in" id="un" required value="${esc(e.name)}"></label><label>Perfil<select class="in" id="ur" ${self ? 'disabled' : ''}><option value="admin" ${e.role === 'admin' ? 'selected' : ''}>Administrador</option><option value="cliente" ${e.role === 'cliente' ? 'selected' : ''}>Cliente</option><option value="distribuidor" ${e.role === 'distribuidor' ? 'selected' : ''}>Distribuidor</option></select></label></div>
 <div id="udpw" class="ofbox on" ${e.role === 'distribuidor' && u && u.role === 'distribuidor' ? 'hidden' : e.role === 'distribuidor' ? '' : 'hidden'} data-was="${u ? u.role : ''}"><label>Descuento de distribuidor para todos los artículos (%)<input class="in" id="udp" inputmode="decimal" placeholder="Ej.: 15"></label><p class="mini" style="margin:0">Se aplica a todos los artículos actuales. Después puedes ajustarlo artículo por artículo en Artículos → Editar.</p></div>
 <div class="f2"><label>Correo electrónico<input class="in" id="ue" type="email" required value="${esc(e.email)}"></label><label>Teléfono<input class="in" id="ut" type="tel" value="${esc(e.phone)}"></label></div>
 <label>Dirección<input class="in" id="ua" value="${esc(e.address)}"></label>
 <div class="f2"><label>Código postal<input class="in" id="uc" inputmode="numeric" value="${esc(e.cp)}"></label><label>Población<input class="in" id="up" value="${esc(e.city)}"></label></div>
 <label>Provincia<input class="in" id="upr" value="${esc(e.province)}"></label>
 <p class="mini" style="margin:0">${u ? 'Para cambiar la contraseña usa «Enviar correo de contraseña»: le llegará un enlace para crear una nueva.' : 'Le llegará un correo con un enlace para crear su contraseña y entrar por primera vez.'}</p><p class="err" id="uerr"></p>
 <div style="display:flex;gap:10px;justify-content:end;flex-wrap:wrap">${u ? `<button type="button" class="btn ghost" data-repw="${u.id}" style="margin-right:auto">Enviar correo de contraseña</button>` : ''}<button type="button" class="btn ghost" data-dclose>Cancelar</button><button class="btn red" type="submit">${u ? 'Guardar cambios' : 'Crear y enviar'}</button></div></form>`)
};

const CREDITS = [["Chorizos P6021974.jpg", "Amasuela-Luis Lafuente Agudín", "CC BY-SA 4.0"], ["Morcillas P6021975 RET.jpg", "Amasuela - Luis Lafuente Agudín", "CC BY-SA 4.0"], ["Compango fabada.jpg", "Jrfdiaz", "CC BY-SA 3.0"], ["Salchichón cortado en trozos sobre un plato azul.jpg", "JArribasphoto", "CC BY-SA 4.0"], ["Lomo ibérico bellota.jpg", "Ardo Beltz", "CC BY-SA 4.0"], ["Chorizo a la sidra.jpg", "Lu from Seattle, USA", "CC BY 2.0"], ["Fabada asturiana en Tielve (cropped).jpg", "Txo", "CC BY-SA 4.0"], ["Pate (32819820).jpg", "Charles Haynes", "CC BY-SA 2.0"], ["Asturian food, merienda in Pola de Lena.JPG", "Davidwishard", "CC BY 3.0"], ["Spelt flour 01.jpg", "Basotxerri", "CC BY-SA 4.0"], ["Polenta uncooked.jpg", "Popo le Chien", "CC BY-SA 3.0"], ["Afuega el pitu.jpg", "Amasuela - Luis Lafuente Agudín", "CC BY-SA 4.0"], ["Queso Casín.JPG", "Shalbat", "CC BY-SA 3.0"], ["Culín de sidra.jpeg", "Manuel Antonio García Pérez", "Dominio público"], ["Escanciar.jpg", "ECR", "Dominio público"], ["Spelt flour 02.jpg", "Basotxerri", "CC BY-SA 4.0"], ["Variedaes-afuega.jpg", "Denissf", "CC BY-SA 3.0"], ["Tapas de chorizo-2009.jpg", "Tamorlan", "CC BY 3.0"], ["Konservendose-1.jpg", "Rainer Zenz", "CC BY-SA 3.0"], ["Wrapped fruit basket.jpg", "Matthew Hoelscher", "CC BY-SA 2.0"]];

// ---------- Excel ----------
const loadXLSX = async () => {
  if (!window.XLSX) { await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s) }).catch(() => { }) }
  if (!window.XLSX) toast('No se pudo cargar el generador de Excel'); return !!window.XLSX;
};
const xd = v => v ? new Date(v) : '';
const orderRow = o => ({ 'Nº pedido': 'LC-' + o.id, 'Fecha': xd(o.created_at), 'Cliente': o.name, 'Email': o.email, 'Teléfono': o.phone, 'Dirección': o.address, 'CP': o.cp, 'Población': o.city, 'Provincia': o.province, 'Artículos': itemsTxt(o), 'Unidades': units(o), 'Importe (€)': +o.total, 'Tipo de cliente': buyerType(o), 'Precio web (€)': odisc(o).web, 'Descuento (%)': r2(odisc(o).pct), 'Descuento (€)': odisc(o).d, 'Envío (€)': +o.ship_cost, 'Forma de pago': o.pay_method, 'Estado': STL[o.status], 'Transportista': o.carrier || '', 'Nº seguimiento': o.tracking || '', 'Fecha envío': xd(o.sent_at), 'Entrega prevista': xd(dOn(o)), 'Notas reparto': o.notes || '', 'NIF': o.nif || '', 'Razón social': o.company || '', 'Enlace de seguimiento': o.tracking_url || '', 'Incidencia': o.incident || '', 'Preparado': xd(o.prepared_at), 'Entregado': xd(o.delivered_at) });
const orderRowX = o => ({ ...orderRow(o), 'Subtotal (€)': +o.subtotal, 'Cobrado': xd(o.paid_at), 'Ref. pago': o.pay_ref || '', 'Fecha incidencia': xd(o.incident_at), 'Cancelado': xd(o.cancelled_at), 'Registro': o.user_id ? 'Cliente registrado' : 'Invitado', 'Movimientos': S.events.filter(e => e.order_id === o.id).length });
const itemRows = os => os.flatMap(o => items(o).map(i => { const l = lpr(i), u = +i.unit_price; return { 'Nº pedido': 'LC-' + o.id, 'Fecha pedido': xd(o.created_at), 'Cliente': o.name, 'Tipo de cliente': buyerType(o), 'Artículo': i.name, 'Unidades': i.qty, 'Precio web (€)': r2(l), 'Descuento (%)': l > 0 ? r2((l - u) / l * 100) : 0, 'Precio final (€)': u, 'Importe (€)': r2(u * i.qty), 'Ahorro (€)': r2((l - u) * i.qty), 'Estado del pedido': STL[o.status] } }));
const evRow = (e, o = {}) => ({ 'Fecha y hora': new Date(e.at), 'Nº pedido': 'LC-' + e.order_id, 'Cliente': o.name || '', 'Email': o.email || '', 'Población': o.city || '', 'Tipo de cliente': o.id ? buyerType(o) : '', 'Importe pedido (€)': o.id ? +o.total : '', 'Descuento (%)': o.id ? r2(odisc(o).pct) : '', 'Transportista': o.carrier || '', 'Nº seguimiento': o.tracking || '', 'Estado anterior': STL[e.from_status] || '', 'Estado nuevo': STL[e.to_status] || '', 'Detalle': e.detail, 'Hecho por': ACT[e.actor] || e.actor, 'Nombre': e.actor_name, 'Correo al cliente': e.mailed ? 'Sí' : 'No' });
const xSheet = (wb, rows, name, hasTime) => {
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ '': 'Sin datos' }], { cellDates: true }), hd = Object.keys(rows[0] || {});
  ws['!cols'] = hd.map(h => ({ wch: Math.min(60, Math.max(10, h.length + 2, ...rows.slice(0, 200).map(x => x[h] instanceof Date ? 16 : String(x[h] ?? '').length + 1))) }));
  const rg = XLSX.utils.decode_range(ws['!ref']);
  for (let rr = 1; rr <= rg.e.r; rr++) hd.forEach((h, c) => { const cell = ws[XLSX.utils.encode_cell({ r: rr, c })]; if (!cell) return; if (cell.t === 'd') cell.z = hasTime ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy'; else if (cell.t === 'n' && h.includes('(€)')) cell.z = '#,##0.00 "€"' });
  if (rows.length) ws['!autofilter'] = { ref: ws['!ref'] };
  XLSX.utils.book_append_sheet(wb, ws, name);
};
const orderMails = o => (S.mail || []).filter(m => new RegExp('LC-' + o.id + '(?!\\d)').test(m.subject || ''));
const exportXls = async () => {
  if (!await loadXLSX()) return;
  let os = SEL.size ? S.orders.filter(o => SEL.has(o.id)) : (pedTabs()[S.ot] || []).filter(pedMatch);
  os = [...os].sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id); if (!os.length) { toast('No hay pedidos que exportar'); return }
  const rows = os.map(o => ({ ...orderRow(o) }));
  const wb = XLSX.utils.book_new(); const ws = XLSX.utils.json_to_sheet(rows, { cellDates: true });
  ws['!cols'] = [10, 11, 24, 28, 13, 26, 7, 16, 14, 44, 9, 11, 14, 13, 12, 13, 9, 13, 22, 15, 16, 11, 14, 30, 12, 20, 40, 36, 11, 11].map(w => ({ wch: w }));
  const rg = XLSX.utils.decode_range(ws['!ref']); for (let r = 1; r <= rg.e.r; r++) { for (const c of [1, 21, 22, 28, 29]) { const cell = ws[XLSX.utils.encode_cell({ r, c })]; if (cell && cell.t === 'd') cell.z = 'dd/mm/yyyy' } for (const c of [11, 13, 15, 16]) { const im = ws[XLSX.utils.encode_cell({ r, c })]; if (im) im.z = '#,##0.00 "€"' } }
  ws['!autofilter'] = { ref: ws['!ref'] }; XLSX.utils.book_append_sheet(wb, ws, 'Pedidos');
  const m = {}; os.forEach(o => { const c = m[o.email] || (m[o.email] = { 'Cliente': o.name, 'Email': o.email, 'Teléfono': o.phone, 'Población': o.city, 'Pedidos': 0, 'Pendientes de preparar': 0, 'Importe total (€)': 0 }); c.Pedidos++; if (isPend(o)) c['Pendientes de preparar']++; c['Importe total (€)'] = r2(c['Importe total (€)'] + +o.total) });
  const ws2 = XLSX.utils.json_to_sheet(Object.values(m)); ws2['!cols'] = [26, 30, 13, 16, 9, 20, 16].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws2, 'Por cliente');
  XLSX.writeFile(wb, `pedidos-la-corraina-${ymd(new Date())}.xlsx`, { cellDates: true }); toast(os.length + ' pedidos exportados');
};
const exportHist = async () => {
  const evs = histList(); if (!evs.length) { toast('No hay movimientos que exportar'); return }
  if (!await loadXLSX()) return;
  const om = new Map(S.orders.map(o => [o.id, o])), ids = [...new Set(evs.map(e => e.order_id))], os = ids.map(id => om.get(id)).filter(Boolean).sort((x, y) => x.id - y.id);
  const wb = XLSX.utils.book_new();
  xSheet(wb, evs.map(e => evRow(e, om.get(e.order_id))), 'Movimientos', true);
  xSheet(wb, os.map(orderRowX), 'Pedidos', false);
  xSheet(wb, itemRows(os), 'Artículos', false);
  const ml = os.flatMap(o => orderMails(o).map(m => ({ 'Nº pedido': 'LC-' + o.id, 'Fecha y hora': new Date(m.created_at), 'Destinatario': m.to_email, 'Asunto': m.subject, 'Estado': m.ok ? 'Enviado' : 'Error', 'Error': m.error || '' })));
  xSheet(wb, ml, 'Correos', true);
  const fl = [['Nº pedido o de envío', S.ho], ['Cliente', S.hc], ['Estado', STL[S.hs] || ''], ['Hecho por', ACT[S.ha] || ''], ['Desde', S.hd1], ['Hasta', S.hd2], ['Buscar', S.hq]].filter(x => x[1]);
  xSheet(wb, [{ 'Dato': 'Exportado', 'Valor': new Date().toLocaleString('es-ES') }, { 'Dato': 'Movimientos', 'Valor': evs.length }, { 'Dato': 'Pedidos distintos', 'Valor': os.length }, ...(fl.length ? fl.map(([k, v]) => ({ 'Dato': 'Filtro · ' + k, 'Valor': v })) : [{ 'Dato': 'Filtros', 'Valor': 'Ninguno (todo el historial)' }])], 'Filtros', false);
  XLSX.writeFile(wb, `historial-pedidos-${ymd(new Date())}.xlsx`, { cellDates: true }); toast(`${evs.length} movimientos de ${os.length} pedidos exportados`);
};
// Un solo movimiento / pedido, completo
const exportOne = async id => {
  const o = S.orders.find(x => x.id === id); if (!o) { toast('No se encuentra el pedido LC-' + id); return }
  if (!await loadXLSX()) return;
  const evs = S.events.filter(e => e.order_id === id).sort((x, y) => x.at < y.at ? -1 : x.at > y.at ? 1 : x.id - y.id), wb = XLSX.utils.book_new();
  xSheet(wb, Object.entries(orderRowX(o)).map(([k, v]) => ({ 'Campo': k, 'Valor': v })), 'Pedido', true);
  xSheet(wb, itemRows([o]), 'Artículos', false);
  xSheet(wb, evs.map(e => evRow(e, o)), 'Movimientos', true);
  xSheet(wb, orderMails(o).map(m => ({ 'Fecha y hora': new Date(m.created_at), 'Destinatario': m.to_email, 'Asunto': m.subject, 'Estado': m.ok ? 'Enviado' : 'Error', 'Error': m.error || '' })), 'Correos', true);
  XLSX.writeFile(wb, `pedido-LC-${id}-${ymd(new Date())}.xlsx`, { cellDates: true }); toast('Pedido LC-' + id + ' exportado');
};
const histDlg = id => {
  const o = S.orders.find(x => x.id === id); if (!o) { toast('No se encuentra el pedido LC-' + id); return }
  const evs = S.events.filter(e => e.order_id === id).sort((x, y) => x.at < y.at ? -1 : x.at > y.at ? 1 : x.id - y.id), x = odisc(o), mls = orderMails(o);
  const fd = v => v ? new Date(v).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const row = (k, v) => `<dt>${k}</dt><dd>${v || '—'}</dd>`;
  dlg(`<div class="hdlg"><div style="display:flex;justify-content:space-between;gap:10px;align-items:start"><div><h2>Historial del pedido LC-${o.id}</h2><div class="mini">Creado el ${fd(o.created_at)} · ${evs.length} movimiento${evs.length === 1 ? '' : 's'}</div></div>${stHTML(o)}</div>
  <div class="hdg">
   <section><h3>Cliente</h3><dl>${row('Nombre', esc(o.name))}${row('Tipo', buyerType(o))}${row('Registro', o.user_id ? 'Cliente registrado' : 'Invitado')}${row('Correo', esc(o.email))}${row('Teléfono', esc(o.phone))}${row('NIF', esc(o.nif))}${row('Razón social', esc(o.company))}</dl></section>
   <section><h3>Entrega</h3><dl>${row('Dirección', esc(o.address))}${row('Población', `${esc(o.cp)} ${esc(o.city)}`)}${row('Provincia', esc(o.province))}${row('Indicaciones', esc(o.notes))}</dl></section>
   <section><h3>Pago</h3><dl>${row('Forma de pago', esc(o.pay_method))}${row('Cobrado', o.paid_at ? fd(o.paid_at) : '<b style="color:var(--red)">Pendiente</b>')}${row('Referencia', esc(o.pay_ref))}${row('Precio web', eur(x.web))}${row('Descuento', x.d > 0 ? `${pctTxt(x.pct)} (−${eur(x.d)})` : 'Sin descuento')}${row('Subtotal', eur(x.fin))}${row('Envío', +o.ship_cost ? eur(o.ship_cost) : 'Gratis')}${row('Total', '<b>' + eur(o.total) + '</b>')}</dl></section>
   <section><h3>Transporte</h3><dl>${row('Transportista', esc(o.carrier))}${row('Nº de envío', o.tracking || o.tracking_url ? trkHTML(o) : '')}${row('Preparado', o.prepared_at && fd(o.prepared_at))}${row('Enviado', o.sent_at && fd(o.sent_at))}${row('Entrega prevista', dOn(o) && fd(dOn(o)))}${row('Entregado', o.delivered_at && fd(o.delivered_at))}${o.incident ? row('Incidencia', `<b style="color:var(--red)">${esc(o.incident)}</b>${o.incident_at ? ' · ' + fd(o.incident_at) : ''}`) : ''}${o.cancelled_at ? row('Cancelado', fd(o.cancelled_at)) : ''}</dl></section>
  </div>
  <h3>Artículos</h3><div class="scroll"><table class="odt"><thead><tr><th>Producto</th><th style="text-align:right">Uds.</th><th style="text-align:right">Precio web</th><th style="text-align:right">Dto.</th><th style="text-align:right">Precio final</th><th style="text-align:right">Importe</th></tr></thead><tbody>${items(o).map(i => { const l = lpr(i), u = +i.unit_price, p = l > 0 ? (l - u) / l * 100 : 0; return `<tr><td>${esc(i.name)}</td><td class="n">${i.qty}</td><td class="n">${eur(l)}</td><td class="n">${p > 0.05 ? pctTxt(p) : '—'}</td><td class="n">${eur(u)}</td><td class="n">${eur(u * i.qty)}</td></tr>` }).join('')}<tr class="odsum"><td colspan="5">Envío</td><td class="n">${+o.ship_cost ? eur(o.ship_cost) : 'Gratis'}</td></tr><tr><td colspan="5"><b>Total</b></td><td class="n"><b>${eur(o.total)}</b></td></tr></tbody></table></div>
  <h3>Movimientos</h3><div class="scroll"><table><thead><tr><th>Fecha y hora</th><th>Cambio</th><th>Detalle</th><th>Hecho por</th><th>Correo</th></tr></thead><tbody>${evs.map(e => `<tr><td class="mini" style="white-space:nowrap">${fd(e.at)}</td><td>${e.from_status ? `<span class="mini">${STL[e.from_status] || e.from_status} →</span><br>` : ''}${e.to_status ? `<span class="st s-${STC[e.to_status]}">${STL[e.to_status]}</span>` : ''}</td><td class="it">${esc(e.detail)}</td><td>${ACT[e.actor] || e.actor}<div class="mini">${esc(e.actor_name)}</div></td><td>${e.mailed ? '✉ Sí' : '<span class="mini">No</span>'}</td></tr>`).join('') || '<tr><td colspan="5">Sin movimientos registrados.</td></tr>'}</tbody></table></div>
  ${mls.length ? `<h3>Correos enviados sobre este pedido</h3><div class="scroll"><table><thead><tr><th>Fecha y hora</th><th>Destinatario</th><th>Asunto</th><th>Estado</th></tr></thead><tbody>${mls.map(m => `<tr><td class="mini" style="white-space:nowrap">${fd(m.created_at)}</td><td>${esc(m.to_email)}</td><td>${esc(m.subject)}</td><td>${m.ok ? 'Enviado' : `<b style="color:var(--red)">Error</b><div class="mini">${esc(m.error || '')}</div>`}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:end;margin-top:14px"><button class="btn red" data-hxone="${o.id}">Exportar a Excel</button><button class="btn ghost" data-hdord="${o.id}">Ver pedido</button><button class="btn ghost" data-dclose>Cerrar</button></div></div>`);
};

// ---------- pago ----------
async function startPay(orderId, guestToken) {
  const r = await fn('pay-start', { order_id: orderId, guest_token: guestToken || undefined });
  const f = document.createElement('form'); f.method = 'POST'; f.action = r.url;
  for (const [k, v] of Object.entries(r.fields)) { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; f.appendChild(i) }
  document.body.appendChild(f); f.submit();
}

// ---------- instalar la app ----------
let installEv = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e });
window.addEventListener('appinstalled', () => { installEv = null; toast('App instalada') });
const installHelp = pl => {
  const ios = pl ? pl === 'ios' : /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const and = pl ? pl === 'and' : /android/i.test(navigator.userAgent);
  dlg(`<h2>Instalar La Corraina${pl === 'ios' ? ' en iPhone o iPad' : pl === 'and' ? ' en Android' : pl === 'pc' ? ' en el ordenador' : ''}</h2>${ios ? '<ol><li>Abre esta página en <b>Safari</b>.</li><li>Pulsa el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba).</li><li>Elige <b>Añadir a pantalla de inicio</b> y confirma.</li></ol>' : and ? '<ol><li>Abre esta página en <b>Chrome</b>.</li><li>Pulsa el menú <b>⋮</b> arriba a la derecha.</li><li>Elige <b>Instalar aplicación</b> o <b>Añadir a pantalla de inicio</b>.</li></ol>' : '<ol><li>Abre esta página en <b>Chrome</b> o <b>Edge</b>.</li><li>Pulsa el icono de instalar que aparece a la derecha de la barra de direcciones, o el menú <b>⋮</b> › <b>Instalar La Corraina</b>.</li></ol>'}<p class="mini">Aparecerá el icono de La Corraina en tu móvil o en tu escritorio y se abrirá como una aplicación.</p><div style="display:flex;justify-content:end"><button class="btn" data-dclose>Entendido</button></div>`)
};

// ---------- eventos ----------
document.addEventListener('input', e => {
  if (D && e.target.dataset.dpu) { D.dist[e.target.dataset.dpu] = e.target.value; return }
  if (e.target.id === 'dpallv') return;
  if (e.target.dataset.lq || e.target.id === 'ladd') return;
  if (e.target.id === 'cps') { const q = e.target.value.trim().toLowerCase(); document.querySelectorAll('#cpl [data-pn]').forEach(l => l.hidden = !!q && !l.dataset.pn.includes(q)); return }
  if (D && e.target.dataset.pcat) { const c = +e.target.dataset.pcat; D.cat_ids = e.target.checked ? [...new Set([...D.cat_ids, c])] : D.cat_ids.filter(x => x !== c); D.category_id = D.cat_ids[0] || ''; refreshPF(); return }
  if (D && e.target.closest('#pf')) {
    const id = e.target.id, v = e.target.value;
    if (id === 'pn') D.name = v; else if (id === 'pw') D.description = v; else if (id === 'pi') D.info = v; else if (id === 'pa') D.visible = e.target.checked;
    else if (id === 'pof') { D.on_offer = e.target.checked; if (D.on_offer && !D.offer_pct) { D.offer_pct = 10; $('#ppct').value = '10'; $('#ppo').value = D.price ? fx(pvp(D)) : '' } }
    else if (id === 'pp') { D.price = num(v) || 0; if (D.on_offer) $('#ppo').value = D.price ? fx(pvp(D)) : '' }
    else if (id === 'ppct') { const x = num(v); D.offer_pct = x > 0 && x < 100 ? x : 0; $('#ppo').value = D.price && D.offer_pct ? fx(pvp(D)) : '' }
    else if (id === 'ppo') { const x = num(v); D.offer_pct = D.price && x > 0 && x < D.price ? r2((1 - x / D.price) * 100) : 0; $('#ppct').value = D.offer_pct ? fx(D.offer_pct).replace(',00', '') : '' }
    if (id !== 'pimg') refreshPF(); return;
  }
  const id = e.target.id; if (['q', 'oq', 'cq', 'aq', 'uq', 'ho', 'hc', 'hq', 'mq'].includes(id)) { S[id] = e.target.value; S.pg[S.view] = 0; const pos = e.target.selectionStart; render(); const q = $('#' + id); if (q) { q.focus(); q.setSelectionRange(pos, pos) } }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'pimg' && D) { const fs = [...t.files].filter(f => f.type.startsWith('image/')).slice(0, 6 - D.imgs.length); for (const f of fs) { try { const b = await shrink(f); D.imgs.push({ blob: b, url: URL.createObjectURL(b) }) } catch { toast('No se pudo leer ' + f.name) } } refreshPF(); return }
  if (t.id === 'cimg' && CD) { const f = t.files[0]; if (f) shrink(f).then(b => { CD.img = { blob: b, url: URL.createObjectURL(b) }; $('#cimgs').innerHTML = cimgHTML() }).catch(() => toast('No se pudo leer la imagen')); return }
  if (t.id === 'ladd' && D && t.value) { const id = +t.value, c = D.components.find(x => x.id === id); if (c) c.qty++; else D.components.push({ id, qty: 1 }); t.value = ''; refreshPF(); return }
  if (t.dataset.lq && D) { const c = D.components[+t.dataset.lq]; if (c) c.qty = Math.min(99, Math.max(1, parseInt(t.value) || 1)); refreshPF(); return }
  if (t.id === 'ur' && $('#udpw')) { $('#udpw').hidden = !(t.value === 'distribuidor' && $('#udpw').dataset.was !== 'distribuidor'); return }
  if (['zc', 'zn', 'zd1', 'zd2', 'zr'].includes(t.id)) { S[t.id] = t.value; S.pg.clientes = 0; render(); return }
  if (t.id === 'ffa') { $('#fbox').hidden = !t.checked; $('#fnif').required = t.checked; return }
  if (t.dataset.qi) { const p = prod(t.dataset.qi), left = 99; QTY[p.id] = Math.min(left, Math.max(1, parseInt(t.value) || 1)); document.querySelectorAll(`[data-qi="${p.id}"]`).forEach(i => i.value = QTY[p.id]); return }
  if (t.dataset.ci) { const p = prod(t.dataset.ci), v = Math.min(99, Math.max(0, parseInt(t.value) || 0)); if (v) S.cart[p.id] = v; else delete S.cart[p.id]; saveCart(); render(); return }
  if (t.dataset.sel) { const id = +t.dataset.sel; t.checked ? SEL.add(id) : SEL.delete(id); render() }
  else if ('selall' in t.dataset) { document.querySelectorAll('[data-sel]').forEach(c => { const id = +c.dataset.sel; t.checked ? SEL.add(id) : SEL.delete(id) }); render() }
  else if (t.id === 'oc') { S.oc = t.value; S.pg[S.view] = 0; render() }
  else if (t.id === 'og') { S.og = t.checked; render() }
  else if (['hs', 'ha', 'hd1', 'hd2', 'mf', 'md1', 'md2'].includes(t.id)) { S[t.id] = t.value; S.pg[S.view] = 0; render() }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rmi],[data-cvi]'); if (!b || !D) return; e.preventDefault(); e.stopPropagation();
  if (b.dataset.rmi) D.imgs.splice(+b.dataset.rmi, 1); else { const i = +b.dataset.cvi; D.imgs.unshift(D.imgs.splice(i, 1)[0]) } refreshPF();
}, true);
$('#dlg').addEventListener('close', () => { D = null; CD = null; $('#dlg').classList.remove('wide') });

const upd = async (table, id, patch, ok) => act(async () => { must(await sb.from(table).update(patch).eq('id', id)); }, ok);

document.addEventListener('click', async e => {
  const fc = e.target.closest('[data-ficha]'); if (fc && !e.target.closest('#dlg')) { const p = prod(fc.dataset.ficha); if (p) fichaDlg(p); return }
  const th = e.target.closest('[data-fimg]'); if (th) { const m = $('#fmain'); if (m) m.src = th.dataset.fimg; document.querySelectorAll('[data-fimg]').forEach(x => x.setAttribute('aria-pressed', x === th)); return }
  if (e.target.closest('[data-asclient]')) { S.asClient = !S.asClient; sessionStorage.setItem('lc-asc', S.asClient ? '1' : ''); S.view = NAV[role()][0][0]; history.replaceState(null, '', '#' + S.view); await loadAll(); render(); window.scrollTo(0, 0); return }
  if (e.target.closest('[data-home]')) { e.preventDefault(); S.cat = ''; S.q = ''; $('#added').classList.remove('on'); S.view = NAV[role()][0][0]; history.replaceState(null, '', '#' + S.view); window.scrollTo(0, 0); await reload(); toast('Inicio · datos actualizados'); return }
  const t = e.target.closest('button,[data-close]'); if (!t) return;
  const d = t.dataset;
  if ('logout' in d) { if (S.me) await sb.auth.signOut(); S.asClient = false; sessionStorage.removeItem('lc-asc'); S.me = null; S.guest = false; S.ltab = 'in'; S.orders = []; S.msgs = []; render(); return }
  if (d.ltab) { S.ltab = d.ltab; render(); return }
  if ('guest' in d) { S.guest = true; S.view = 'tienda'; await loadAll(); render(); return }
  if ('toreg' in d) { S.guest = false; S.ltab = 'reg'; render(); return }
  if (d.plat) { if (installEv && (d.plat === 'pc' ? !/android|iphone|ipad/i.test(navigator.userAgent) : d.plat === 'and' && /android/i.test(navigator.userAgent))) { installEv.prompt(); const rr = await installEv.userChoice; if (rr.outcome === 'accepted') installEv = null } else installHelp(d.plat); return }
  if ('install' in d) { if (installEv) { installEv.prompt(); const r = await installEv.userChoice; if (r.outcome === 'accepted') installEv = null } else installHelp(); return }
  if ('forgot' in d) {
    const em = $('#le').value.trim().toLowerCase(); if (!em) { $('#lerr').textContent = 'Escribe tu correo y vuelve a pulsar.'; $('#le').focus(); return }
    const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: APP_URL });
    if (error) { $('#lerr').textContent = tr(error); return }
    info('Revisa tu correo', `Si ${esc(em)} tiene cuenta, te hemos enviado un enlace para crear una contraseña nueva.`); return
  }
  if ('credits' in d) { dlg(`<h2>Créditos de las fotos</h2><p class="mini">Fotos provisionales de Wikimedia Commons, usadas según su licencia. No muestran productos de La Corraina.</p><div class="scroll" style="max-height:55vh;overflow:auto"><table><tbody>${CREDITS.map(c => `<tr><td class="mini">${esc(c[0])}</td><td class="mini">${esc(c[1])}</td><td class="mini">${esc(c[2])}</td></tr>`).join('')}</tbody></table></div><div style="display:flex;justify-content:end;margin-top:12px"><button class="btn" data-dclose>Cerrar</button></div>`); return }
  if ('dclose' in d) { $('#dlg').close(); return }
  if ('invite' in d) { inviteDlg(); return }
  if ('qrbig' in d) {
    dlg(`<div style="display:flex;justify-content:space-between;align-items:start;gap:10px"><h2>Comparte La Corraina</h2><button class="chip" data-dclose aria-label="Cerrar">✕</button></div><p class="mini" style="margin:0 0 12px">Escanea este código con la cámara del móvil para abrir La Corraina, o cópialo y compártelo.</p><div class="qrw big"><canvas id="bigqr" aria-label="Código QR de La Corraina"></canvas></div>${qrBtns('bigqr')}`);
    drawQR($('#bigqr'), APP_URL).catch(er => toast(er.message)); return
  }
  if (d.qrcopy) { qrCopy($('#' + d.qrcopy)); return }
  if (d.qrshare) { qrShare($('#' + d.qrshare)); return }
  if ('lnkcopy' in d) { try { await navigator.clipboard.writeText(APP_URL); toast('Enlace copiado') } catch { t.previousElementSibling.select() } return }
  if ('close' in d) { $('#drawer').classList.remove('open'); return }
  // admin
  if ('newu' in d) { userForm(null); return }
  if (d.edu) { userForm(S.users.find(x => x.id === d.edu)); return }
  if (d.uf) { S.uf = d.uf; S.pg.usuarios = 0; render(); return }
  if (d.mk) { threadDlg(d.mk); return }
  if (d.mt) { Object.assign(S, { mt: d.mt, mq: '', mf: '', md1: '', md2: '' }); S.pg.bandeja = 0; render(); return }
  if ('mclr' in d) { Object.assign(S, { mq: '', mf: '', md1: '', md2: '' }); S.pg.bandeja = 0; render(); return }
  if (d.repw) { t.disabled = true; await act(() => fn('admin-users', { action: 'reset', id: d.repw }), 'Correo de contraseña enviado'); t.disabled = false; return }
  if (d.ublk) { const u = S.users.find(x => x.id === d.ublk); if (await act(() => fn('admin-users', { action: 'block', id: u.id, blocked: !u.blocked }), `${u.name || u.email}: ${u.blocked ? 'desbloqueado' : 'bloqueado'}`)) { u.blocked = !u.blocked; render() } return }
  if (d.udel) { const u = S.users.find(x => x.id === d.udel); confirmDlg(`¿Eliminar a ${esc(u.name || u.email)}?`, `Se borrará su cuenta (${esc(u.email)}) y no podrá volver a entrar. Sus pedidos se conservan. Si solo quieres impedir el acceso, mejor bloquéalo.`, 'Eliminar usuario', `data-udelok="${u.id}"`); return }
  if (d.udelok) { $('#dlg').close(); if (await act(() => fn('admin-users', { action: 'delete', id: d.udelok }), 'Usuario eliminado')) { S.users = S.users.filter(x => x.id !== d.udelok); render() } return }
  if ('newc' in d) { catForm(null); return }
  if (d.edc) { catForm(S.cats.find(c => c.id == d.edc)); return }
  if (d.cmv) { const i = +d.cmv, j = i + +d.d; const a = S.cats[i], b2 = S.cats[j]; if (!a || !b2) return; S.cats.forEach((c, k) => c.position = k + 1); [a.position, b2.position] = [b2.position, a.position]; [S.cats[i], S.cats[j]] = [b2, a]; render(); await act(async () => { must(await sb.from('categories').update({ position: a.position }).eq('id', a.id)); must(await sb.from('categories').update({ position: b2.position }).eq('id', b2.id)); for (const c of S.cats) if (c !== a && c !== b2) await sb.from('categories').update({ position: c.position }).eq('id', c.id) }); return }
  if (d.cvis) { const c = S.cats.find(x => x.id == d.cvis); if (await upd('categories', c.id, { visible: !c.visible }, `${c.name} ${c.visible ? 'oculta' : 'visible'} en la tienda`)) { c.visible = !c.visible; render() } return }
  if (d.delc) { const c = S.cats.find(x => x.id == d.delc), solo = live().filter(p => inCat(p, c.id) && pcats(p).length === 1).length, n = live().filter(p => inCat(p, c.id)).length; if (solo) info(`No se puede eliminar «${esc(c.name)}»`, `${solo} artículo${solo > 1 ? 's' : ''} solo está${solo > 1 ? 'n' : ''} en esta categoría y se quedaría${solo > 1 ? 'n' : ''} sin ninguna. Añádelos a otra categoría (o elimínalos) en Artículos, o bien oculta la categoría.`); else confirmDlg(`¿Eliminar la categoría «${esc(c.name)}»?`, `Dejará de aparecer en la tienda.${n ? ` Sus ${n} artículo${n > 1 ? 's' : ''} siguen en sus otras categorías.` : ''}`, 'Eliminar', `data-delcok="${c.id}"`); return }
  if (d.delcok) { $('#dlg').close(); if (await act(async () => must(await sb.from('categories').delete().eq('id', d.delcok)), 'Categoría eliminada')) { S.cats = S.cats.filter(c => c.id != d.delcok); render() } return }
  if ('rmci' in d) { CD.img = null; $('#cimgs').innerHTML = cimgHTML(); return }
  if ('newp' in d) { prodForm(null); return }
  if ('newlot' in d) { prodForm(null, true); return }
  if ('dpall' in d && D) { const v = $('#dpallv').value.trim(); if (v === '') { $('#dpallv').focus(); return } document.querySelectorAll('[data-dpu]').forEach(i => { i.value = v; D.dist[i.dataset.dpu] = v }); return }
  if (d.zt !== undefined) { S.zt = d.zt; S.pg.clientes = 0; render(); return }
  if ('zclr' in d) { Object.assign(S, { zt: '', zc: '', zn: '', zd1: '', zd2: '', zr: '', cq: '' }); S.pg.clientes = 0; render(); return }
  if (d.lrm !== undefined && D) { D.components.splice(+d.lrm, 1); refreshPF(); return }
  if (d.lpr !== undefined && D) { const s = lotSum(D); if (s) { D.price = r2(s * (1 - +d.lpr / 100)); $('#pp').value = fx(D.price); if (D.on_offer) $('#ppo').value = fx(pvp(D)); refreshPF() } return }
  if ('ldesc' in d && D) { D.description = lotTxt(D); $('#pw').value = D.description; refreshPF(); return }
  if (d.edp) { prodForm(prod(d.edp)); return }
  if (d.vis) { const p = prod(d.vis); if (await upd('products', p.id, { visible: !p.visible }, `${p.name} ${p.visible ? 'oculto' : 'visible'} en la tienda`)) { p.visible = !p.visible; render() } return }
  if (d.delp) { const p = prod(d.delp); confirmDlg(`¿Eliminar «${esc(p.name)}»?`, 'Dejará de aparecer en la tienda y en este listado. Los pedidos que ya lo incluyen conservan su nombre y precio. Si solo quieres retirarlo un tiempo, usa «En tienda».', 'Eliminar', `data-delok="${p.id}"`); return }
  if (d.delok) { $('#dlg').close(); const p = prod(d.delok); if (await upd('products', p.id, { deleted: true, visible: false }, p.name + ' eliminado')) { p.deleted = true; p.visible = false; render() } return }
  if (d.ot) { S.ot = d.ot; S.pg.pedidos = 0; SEL.clear(); render(); return }
  if (d.oa) { actDlg(d.oa, [+d.oid]); return }
  if (d.oasel) { const ids = S.orders.filter(o => SEL.has(o.id) && FROM[d.oasel].includes(o.status)).map(o => o.id); if (ids.length) actDlg(d.oasel, ids); return }
  if (d.oedit) { editDlg(S.orders.find(x => x.id == d.oedit)); return }
  if (d.et) { S.et = d.et; S.pg.envios = 0; SEL.clear(); render(); return }
  if (d.hdord) { ordDlg(S.orders.find(x => x.id == d.hdord)); return }
  if (d.hist) { Object.assign(S, { ho: String(d.hist), hc: '', hq: '', hs: '', ha: '', hd1: '', hd2: '' }); S.pg.historial = 0; if ($('#dlg').open) $('#dlg').close(); go('historial'); return }
  if ('hclr' in d) { Object.assign(S, { ho: '', hc: '', hq: '', hs: '', ha: '', hd1: '', hd2: '' }); S.pg.historial = 0; render(); return }
  if ('hxls' in d) { exportHist(); return }
  if (d.hdet) { histDlg(+d.hdet); return }
  if (d.hxone) { exportOne(+d.hxone); return }
  if (d.pg) { S.pg[d.pg] = Math.max(0, +d.pgn); render(); const t0 = document.querySelector('#view .scroll, #view .list, #view .inbox'); if (t0) t0.scrollIntoView({ block: 'start' }); return }
  if ('selnone' in d) { SEL.clear(); render(); return }
  if ('xls' in d) { exportXls(); return }
  if (d.dy) { S.dy = +d.dy; S.dm = ''; render(); return }
  if (d.dm !== undefined) { S.dm = S.dm === d.dm ? '' : d.dm; render(); return }
  if (d.gs) { S.gs = d.gs; render(); return }
  if ('pstre' in d) { S.pst = null; render(); loadPst(); return }
  if ('pmreal' in d) { $('#dlg').close(); if (S.pst && !S.pst.error && !payReady(S.pst, 'real')) { toast('Falta la clave real (REDSYS_KEY) o el nº de comercio en Supabase'); return } if (await upd('settings', 1, { pay_mode: 'real' }, 'Modo real activado: los pagos se cobran')) { S.set.pay_mode = 'real'; render() } return }
  if (d.cpy) { try { await navigator.clipboard.writeText(d.cpy); toast('Copiado') } catch { toast('No se pudo copiar') } return }
  if (d.pyon && !S.pay0) S.pay0 = { card_on: !!S.set.card_on, bizum_on: !!S.set.bizum_on };
  if (d.pyon) { S.set[d.pyon] = !S.set[d.pyon]; render(); return }
  if (d.ord) { ordDlg(S.orders.find(x => x.id == d.ord)); return }
  // cliente
  if (d.pay) { t.disabled = true; const o = S.orders.find(x => x.id == d.pay); try { await startPay(o.id, o.guest_token) } catch (x) { t.disabled = false; info('No se pudo iniciar el pago', esc(tr(x))) } return }
  if (d.go === 'cesta') $('#added').classList.remove('on');
  if (d.go) { go(d.go); return }
  if (d.cat) { S.cat = d.cat; S.q = ''; go('tienda'); return }
  if (d.qd) { const p = prod(d.qd), left = 99; QTY[p.id] = Math.min(left, Math.max(1, qv(p.id) + +d.d)); document.querySelectorAll(`[data-qi="${p.id}"]`).forEach(i => i.value = QTY[p.id]); return }
  if (d.add) {
    const p = prod(d.add), i = (e.target.closest('.buy') || document).querySelector(`[data-qi="${p.id}"]`); if ($('#dlg').open && e.target.closest('#dlg')) $('#dlg').close(); const want = Math.max(1, parseInt(i && i.value) || qv(p.id)), left = 99 - (S.cart[p.id] || 0), n = Math.min(want, left); if (n <= 0) { toast('No quedan más unidades'); return }
    S.cart[p.id] = (S.cart[p.id] || 0) + n; QTY[p.id] = 1; saveCart(); render(); const a = $('#added'); $('#addedT').textContent = `${n} × ${p.name} añadido${n > 1 ? 's' : ''} a la cesta${n < want ? ' (no hay más stock)' : ''}.`; a.classList.add('on'); clearTimeout(a._t); a._t = setTimeout(() => a.classList.remove('on'), 7000); return
  }
  if ('shop' in d) { S.cat = ''; S.q = ''; $('#added').classList.remove('on'); go('tienda'); return }
  if (d.crm) { delete S.cart[d.crm]; saveCart(); render(); toast(prod(d.crm).name + ' quitado de la cesta'); return }
  if (t.id === 'cartTop') { go('cesta'); return }
  if (d.cq) { const p = prod(d.cq); S.cart[d.cq] = Math.min(99, Math.max(0, (S.cart[d.cq] || 0) + +d.d)); if (!S.cart[d.cq]) delete S.cart[d.cq]; saveCart(); render(); return }
});

const val = id => $(id) ? $(id).value.trim() : '';
const lock = (form, on) => form.querySelectorAll('button[type=submit],button:not([type])').forEach(b => b.disabled = on);
document.addEventListener('submit', async e => {
  const f = e.target, id = f.id; e.preventDefault();
  lock(f, true);
  try {
    if (id === 'fin') {
      const { data, error } = await sb.auth.signInWithPassword({ email: val('#le').toLowerCase(), password: $('#lp').value });
      if (error) { $('#lerr').textContent = tr(error); return }
      await afterAuth(data.user); return
    }
    if (id === 'fset') {
      const a = $('#np').value; if (a !== $('#np2').value) { $('#serr').textContent = 'Las contraseñas no coinciden.'; return }
      const { error } = await sb.auth.updateUser({ password: a }); if (error) { $('#serr').textContent = tr(error); return }
      // Contraseña creada: se cierra la sesión del enlace y se lleva al inicio de sesión con el correo ya puesto
      const { data } = await sb.auth.getUser(); const em = data && data.user ? data.user.email : '';
      await sb.auth.signOut(); S.setpw = false; S.me = null; S.guest = false; S.ltab = 'in'; S.orders = []; S.msgs = [];
      history.replaceState(null, '', location.pathname); render();
      setTimeout(() => { if ($('#le')) { $('#le').value = em; $('#lp').focus() } }, 50);
      info('Contraseña guardada', 'Tu cuenta ya está activa. Inicia sesión con tu correo y la contraseña que acabas de crear. También puedes descargar la app desde esta pantalla.'); return
    }
    if (id === 'freg') {
      const em = val('#re').toLowerCase();
      try { await fn('register', { email: em, name: val('#rn'), phone: val('#rt'), address: val('#ra'), cp: val('#rc'), city: val('#rp'), province: val('#rpr') }) } catch (x) { $('#rerr').textContent = tr(x); return }
      S.ltab = 'in'; render(); info('Revisa tu correo', `Te hemos enviado a <b>${esc(em)}</b> un enlace para crear tu contraseña. Ábrelo desde este dispositivo para entrar.`); return
    }
    if (id === 'fmsg' || id === 'fcon') {
      const body = id === 'fmsg' ? val('#mt') : val('#km');
      const name = S.me ? S.me.name : id === 'fcon' ? val('#kn') : (S.gmsg ? S.gmsg.name : val('#gn'));
      const email = S.me ? S.me.email : id === 'fcon' ? val('#ke').toLowerCase() : (S.gmsg ? S.gmsg.email : val('#ge').toLowerCase());
      const r = await fn('messages', { body, name, email, guest_token: S.gmsg && S.gmsg.email === email ? S.gmsg.tok : undefined });
      if (!S.me && r.guest_token) { S.gmsg = { name, email, tok: r.guest_token }; ls.set('lc-gmsg', S.gmsg) }
      f.reset(); await loadClient(); render(); toast('Mensaje enviado · tienes una copia en tu correo'); return
    }
    if (id === 'frep') { await fn('messages', { action: 'reply', thread: S.mk, body: val('#rt2') }); await reload(); threadDlg(S.mk); toast('Respuesta enviada al cliente por correo'); return }
    if (id === 'fact') {
      const k = f.dataset.a, ids = f.dataset.ids.split(',').map(Number), body = { action: k, ids, mail: $('#amail').checked };
      if ($('#acar')) body.carrier = $('#acar').value; if ($('#atrk')) body.tracking = val('#atrk'); if ($('#adate')) body.deliver_on = $('#adate').value; if ($('#atext')) body.text = val('#atext');
      const r = await fn('order-action', body); ids.forEach(i => SEL.delete(i)); $('#dlg').close(); await reload();
      toast(`${r.done} pedido${r.done === 1 ? '' : 's'}: ${OA[k].toLowerCase()}${body.mail ? ` · ${r.mailed} correo${r.mailed === 1 ? '' : 's'} enviado${r.mailed === 1 ? '' : 's'}` : ''}${r.skipped.length ? ` · ${r.skipped.length} sin cambiar por su estado` : ''}`); return
    }
    if (id === 'fedit') {
      const o = S.orders.find(x => x.id == f.dataset.id), fields = {}, dv = dOn(o) ? ymd(new Date(dOn(o))) : '';
      if ($('#est').value !== o.status) fields.status = $('#est').value;
      if ($('#ecar').value !== (o.carrier || '')) fields.carrier = $('#ecar').value;
      if (val('#etrk') !== (o.tracking_url || o.tracking || '')) { fields.tracking = val('#etrk'); fields.carrier = $('#ecar').value }
      if ($('#edate').value !== dv) fields.deliver_on = $('#edate').value;
      if (val('#einc') !== (o.incident || '')) fields.incident = val('#einc');
      if (val('#enot') !== (o.notes || '')) fields.notes = val('#enot');
      const note = val('#emsg'); if (!Object.keys(fields).length && !note) { $('#dlg').close(); toast('Sin cambios'); return }
      const r = await fn('order-action', { action: 'editar', id: o.id, fields, note, mail: $('#amail').checked });
      $('#dlg').close(); await reload(); toast(`LC-${o.id} actualizado${r.mailed ? ' · correo enviado al cliente' : ''}`); return
    }
    if (id === 'fpay') {
      const nc = num($('#shc').value), nf = num($('#shf').value);
      const pm = val('#pmode') === 'real' ? 'real' : 'pruebas', toReal = pm === 'real' && S.set.pay_mode !== 'real';
      const p0 = S.pay0 || S.set, turnsOn = (S.set.card_on && !p0.card_on) || (S.set.bizum_on && !p0.bizum_on) || (pm !== (S.set.pay_mode === 'real' ? 'real' : 'pruebas') && (S.set.card_on || S.set.bizum_on));
      if (turnsOn && S.pst && !S.pst.error && !payReady(S.pst, pm)) { toast('Faltan datos de Redsys para el modo ' + pm + ': guárdalos en Supabase antes de activar los pagos'); return }
      const patch = { pay_mode: toReal ? S.set.pay_mode : pm, card_on: !!S.set.card_on, bizum_on: !!S.set.bizum_on, card_text: val('#ctxt'), bizum_text: val('#btxt'), ship_cost: nc >= 0 ? r2(nc) : 0, ship_free: nf > 0 ? r2(nf) : 0, ship_zone: val('#shz') || 'península'};
      must(await sb.from('settings').update(patch).eq('id', 1)); Object.assign(S.set, patch); S.pay0 = null; render(); toast('Configuración guardada');
      if (toReal) confirmDlg('¿Pasar a modo real?', 'Desde ese momento los pagos con tarjeta y Bizum <b>se cobran de verdad</b> en la cuenta del comercio y la tienda deja de mostrar el aviso «Tienda en pruebas». Hazlo cuando el banco te haya dado la clave real y la hayas guardado en Supabase.', 'Pasar a modo real', 'data-pmreal');
      return
    }
    if (id === 'finv') {
      const em = val('#ive').toLowerCase(), nm = S.me ? (S.me.name || S.me.email) : val('#ivn');
      try { await fn('invite', { email: em, name: nm }); $('#dlg').close(); toast('Invitación enviada a ' + em); }
      catch (er) {
        if (/sin configurar|no se pudo enviar/i.test(er.message)) {
          const body = `Hola:\n\n${nm} te invita a conocer La Corraina, embutidos alleranos con la receta original de Ca’l Xabú.\n\nEntra aquí para registrarte, comprar o descargar la app:\n${APP_URL}\n`;
          location.href = 'mailto:' + encodeURIComponent(em) + '?subject=' + encodeURIComponent(nm + ' te invita a La Corraina') + '&body=' + encodeURIComponent(body);
          $('#iverr').textContent = 'Te hemos abierto tu programa de correo con la invitación lista para enviar.';
        } else $('#iverr').textContent = er.message;
      }
      return
    }
    if (id === 'fdat') {
      const ads = admList($('#adm').value), bad = ads.filter(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
      if (bad.length) { $('#aderr').textContent = 'Revisa ' + (bad.length > 1 ? 'estos correos' : 'este correo') + ': ' + bad.join(', '); $('#adm').focus(); return }
      $('#aderr').textContent = '';
      const patch = { admin_email: ads.join(', '), contact: { tel: val('#ktel'), mail: val('#kmail'), wa: val('#kwa'), dir: val('#kdir'), hor: val('#khor'), web: val('#kweb'), intro: val('#kintro'), ...Object.fromEntries(SOC.map(([k]) => [k, val('#k' + k)])) } };
      must(await sb.from('settings').update(patch).eq('id', 1)); Object.assign(S.set, patch); render(); toast('Datos de contacto guardados'); return
    }
    if (id === 'fnu') {
      const uid = f.dataset.id, data = { name: val('#un'), email: val('#ue').toLowerCase(), phone: val('#ut'), address: val('#ua'), cp: val('#uc'), city: val('#up'), province: val('#upr') };
      if (!$('#ur').disabled) data.role = $('#ur').value;
      const needDp = !$('#udpw').hidden, dp = num($('#udp').value);
      if (needDp && !(dp >= 0 && dp < 100)) { $('#uerr').textContent = 'Indica el descuento del distribuidor (de 0 a 99 %).'; $('#udp').focus(); return }
      let newId = uid;
      try {
        if (uid) { const u = S.users.find(x => x.id === uid); if (data.email === u.email) delete data.email; await fn('admin-users', { action: 'update', id: uid, ...data }) }
        else newId = (await fn('admin-users', { action: 'invite', ...data })).id;
        if (needDp && newId && live().length) must(await sb.from('product_dist').upsert(live().map(p => ({ product_id: p.id, user_id: newId, pct: r2(dp) }))));
      } catch (x) { $('#uerr').textContent = tr(x); return }
      $('#dlg').close(); S.users = await fn('admin-users', { action: 'list' }); S.pd = must(await sb.from('product_dist').select('*')); render();
      toast(uid ? 'Datos guardados' : `Usuario creado · correo enviado a ${data.email}`); return
    }
    if (id === 'fcat') {
      const cid = f.dataset.id, n = val('#cn');
      if (S.cats.some(c => c.name.toLowerCase() === n.toLowerCase() && c.id != cid)) { $('#cerr').textContent = 'Ya existe una categoría con ese nombre.'; return }
      let url = CD.img ? CD.img.url : ''; if (CD.img && CD.img.blob) url = await upload(CD.img.blob, 'categorias');
      const data = { name: n, description: val('#cd'), image_url: url, visible: $('#ca').checked };
      let id2 = cid ? +cid : null;
      if (cid) must(await sb.from('categories').update(data).eq('id', cid));
      else id2 = must(await sb.from('categories').insert({ ...data, position: S.cats.length + 1 }).select('id').single()).id;
      let ch = 0;
      for (const ck of f.querySelectorAll('[data-cprod]')) {
        const p = prod(ck.dataset.cprod), has = inCat(p, id2); if (ck.checked === has) continue;
        const ids = ck.checked ? [...pcats(p), id2] : pcats(p).filter(x => x !== id2);
        must(await sb.from('products').update({ cat_ids: ids, category_id: ids[0] || null }).eq('id', p.id)); ch++;
      }
      $('#dlg').close(); await reload(); toast((cid ? 'Categoría guardada' : 'Categoría creada') + (ch ? ` · ${ch} artículo${ch > 1 ? 's' : ''} actualizado${ch > 1 ? 's' : ''}` : '')); return
    }
    if (id === 'pf') {
      const err = $('#perr');
      if (!D.name.trim() || !D.cat_ids.length) { err.textContent = 'Escribe el nombre y marca al menos una categoría.'; return }
      for (const u of dists()) { const v = num(D.dist[u.id]); if (String(D.dist[u.id] ?? '').trim() === '' || !(v >= 0 && v < 100)) { err.textContent = `Indica el descuento de ${u.name || u.email} (de 0 a 99 %; pon 0 si no tiene).`; const i = document.querySelector(`[data-dpu="${u.id}"]`); if (i) i.focus(); return } }
      if (D.lot && D.components.reduce((s, c) => s + c.qty, 0) < 2) { err.textContent = 'Un lote necesita al menos dos unidades: añade artículos o sube las cantidades.'; return }
      if (D.price < 0 || (D.on_offer && !(D.price > 0))) { err.textContent = D.on_offer ? 'Para ponerlo en oferta indica antes su precio.' : 'El precio no puede ser negativo.'; $('#pp').focus(); return }
      if (D.on_offer && !(D.offer_pct > 0)) { err.textContent = 'Indica el porcentaje o el PVP de la oferta, o desmarca «En oferta».'; $('#ppct').focus(); return }
      err.textContent = D.imgs.some(x => x.blob) ? 'Subiendo imágenes…' : '';
      const images = []; for (const x of D.imgs) images.push(x.blob ? await upload(x.blob, 'articulos') : x.url);
      const data = { name: D.name.trim(), category_id: D.cat_ids[0], cat_ids: D.cat_ids, description: D.description.trim(), info: (D.info || '').trim(), price: D.price > 0 ? r2(D.price) : null, on_offer: D.on_offer, offer_pct: D.on_offer ? D.offer_pct : 0, visible: D.visible, images, components: D.lot ? D.components : [] };
      const pid = f.dataset.id;
      let sid = pid; if (pid) must(await sb.from('products').update(data).eq('id', pid)); else sid = must(await sb.from('products').insert(data).select('id').single()).id;
      if (dists().length) must(await sb.from('product_dist').upsert(dists().map(u => ({ product_id: +sid, user_id: u.id, pct: r2(num(D.dist[u.id])) }))));
      $('#dlg').close(); await reload(); toast(D.lot ? (pid ? 'Lote actualizado' : 'Lote creado') : (pid ? 'Artículo actualizado' : 'Artículo creado')); return
    }
    if (id === 'chk') {
      const its = Object.entries(S.cart).filter(([, q]) => q > 0).map(([pid, qty]) => ({ id: +pid, qty })); if (!its.length) return;
      const fa = $('#ffa').checked;
      const o = { name: val('#fn'), email: val('#fm').toLowerCase(), phone: val('#ft'), address: val('#fa'), cp: val('#fc'), city: val('#fp'), province: val('#fpr'), notes: val('#fno'), nif: fa ? val('#fnif') : '', company: fa ? val('#frs') : '', pay_method: (document.querySelector('[name=pm]:checked') || {}).value };
      const acc = $('#facc') && $('#facc').checked;
      $('#paybtn').textContent = 'Preparando el pago seguro…';
      const { data: r, error } = await sb.rpc('place_order', { o, items: its });
      if (error) { await reload(); info('No se pudo hacer el pedido', esc(tr(error)) + '. Revisa la cesta e inténtalo de nuevo.'); return }
      if (r.guest_token) { S.gtok = [...new Set([...S.gtok, r.guest_token])]; ls.set('lc-gtok', S.gtok) }
      if (acc) { try { await fn('register', { email: o.email, name: o.name, phone: o.phone, address: o.address, cp: o.cp, city: o.city, province: o.province }) } catch { } }
      ls.set('lc-last', { id: r.id, tok: r.guest_token });
      try { await startPay(r.id, r.guest_token) }
      catch (x) { await reload(); go('mis'); info('Pedido guardado, falta el pago', `Tu pedido LC-${r.id} está guardado pero no se pudo abrir el pago: ${esc(tr(x))}. Puedes pagarlo desde Mis pedidos.`) }
      return
    }
  } catch (x) { toast(tr(x)) }
  finally { if (document.body.contains(f)) lock(f, false) }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#drawer').classList.remove('open') });
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (V[h] && h !== S.view && (S.me || S.guest)) { S.view = h; render() } });

// ---------- arranque ----------
async function afterAuth(user) {
  const p = await loadProfile(user);
  if (p === 'blocked') { S.me = null; S.ltab = 'in'; render(); $('#lerr') && ($('#lerr').textContent = 'Esta cuenta está bloqueada. Contacta con La Corraina.'); return }
  if (!p) { await sb.auth.signOut(); S.me = null; render(); return }
  S.me = p; S.guest = false;
  if (!S.view || !NAV[role()].some(n => n[0] === S.view)) S.view = NAV[role()][0][0];
  await loadAll(); render();
}

document.body.classList.add('out');
$('#login').innerHTML = '<div class="lg"><svg class="stamp" viewBox="0 0 300 240" role="img" aria-label="La Corraina"><use href="#logo"/></svg><p style="text-align:center" class="mini">Cargando…</p></div>';
const { data: { session } } = await sb.auth.getSession();
if (location.hash.includes('access_token') || linkErr) history.replaceState(null, '', location.pathname + location.search);
const h0 = location.hash.slice(1); if (V[h0]) S.view = h0;
if (session) {
  if (linkType === 'invite' || linkType === 'recovery') { S.setpw = true; S.me = await loadProfile(session.user); if (S.me === 'blocked') { S.me = null; S.setpw = false } render() }
  else await afterAuth(session.user);
} else render();
sb.auth.onAuthStateChange((ev, ses) => { if (ev === 'PASSWORD_RECOVERY') { S.setpw = true; render() } if (ev === 'SIGNED_OUT') { S.me = null; if (!S.guest) render() } });

// Vuelta de la pasarela de pago
const pago = Q0.get('pago'), pid = Q0.get('pedido');
if (pago) {
  history.replaceState(null, '', location.pathname + '#mis');
  const last = ls.get('lc-last', null);
  if (!S.me && last && last.tok) { S.gtok = [...new Set([...S.gtok, last.tok])]; ls.set('lc-gtok', S.gtok) }
  if (!S.me) { S.guest = true; }
  S.view = 'mis';
  if (pago === 'ok') {
    S.cart = {}; saveCart();
    await loadAll(); render();
    info('¡Gracias por tu compra!', `Hemos recibido el pago del pedido LC-${esc(pid)}. Te llegará un correo de confirmación y otro cuando salga hacia tu casa.`);
    setTimeout(async () => { await loadAll(); render() }, 4000);
  } else {
    await loadAll(); render();
    info('Pago no completado', `El banco no ha confirmado el pago del pedido LC-${esc(pid)} y no se te ha cobrado nada. Tu cesta sigue intacta: puedes pagarlo desde Mis pedidos o volver a intentarlo.`);
  }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
