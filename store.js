/*! Zaplout © 2026 truffyx (Jakub Hloušek). Všechna práva vyhrazena. Viz LICENSE. */
// Datová vrstva: Firebase (ostrý provoz) nebo localStorage (ukázka).
// Obě varianty mají stejné rozhraní, takže zbytek aplikace je neřeší.
import { firebaseConfig } from './firebase-config.js?v=5';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const isDemo = !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('VLOZ')
  || new URLSearchParams(location.search).has('demo');

export function createStore() {
  return isDemo ? createDemoStore() : createFirebaseStore();
}

async function createFirebaseStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'),
    import(SDK + 'firebase-auth.js'),
    import(SDK + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  // Data se ukládají i v telefonu: mapa naběhne hned a funguje i bez signálu.
  let db;
  try {
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch {
    db = F.getFirestore(app);
  }
  const list = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
  // Zápisy se okamžitě projeví v aplikaci (i bez signálu) a na server se odešlou na pozadí.
  // Nečekáme na odpověď serveru, jinak by tlačítka bez signálu „visela“. Chyby hlásíme zpětně.
  const bg = promise => {
    promise.catch(err => dispatchEvent(new CustomEvent('store-error', { detail: err })));
    return Promise.resolve();
  };
  const logErr = err => console.warn('Odběr dat:', err?.code || err);

  return {
    onUser: cb => A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '', guest: u.isAnonymous } : null)),
    async signIn() {
      const provider = new A.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await A.signInWithPopup(auth, provider);
      } catch (e) {
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
          await A.signInWithRedirect(auth, provider);
        } else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
          throw e;
        }
      }
    },
    // Host: anonymní účet, jen ke čtení (hlídají pravidla databáze).
    signInGuest: () => A.signInAnonymously(auth),
    signOut: () => A.signOut(auth),

    async getProfile(uid) {
      const s = await F.getDoc(F.doc(db, 'profiles', uid));
      return s.exists() ? s.data() : null;
    },
    saveProfile: (uid, data) => bg(F.setDoc(F.doc(db, 'profiles', uid), data, { merge: true })),
    deleteProfile: uid => bg(F.deleteDoc(F.doc(db, 'profiles', uid))),
    onProfiles: (cb, onErr) => F.onSnapshot(F.collection(db, 'profiles'), s => {
      const map = {};
      s.forEach(d => { map[d.id] = d.data(); });
      cb(map);
    }, onErr),

    onPubs: (cb, onErr) => F.onSnapshot(F.collection(db, 'pubs'), s => cb(list(s)), onErr),
    async addPub(data) {
      const ref = F.doc(F.collection(db, 'pubs'));
      await bg(F.setDoc(ref, data));
      return ref.id;
    },
    updatePub: (id, data) => bg(F.updateDoc(F.doc(db, 'pubs', id), data)),
    deletePub: id => bg(F.deleteDoc(F.doc(db, 'pubs', id))),

    onFood: (pubId, cb) => F.onSnapshot(F.collection(db, 'pubs', pubId, 'food'),
      s => cb(list(s).sort((a, b) => b.createdAt - a.createdAt)), logErr),
    addFood: (pubId, data) => bg(F.setDoc(F.doc(F.collection(db, 'pubs', pubId, 'food')), data)),
    deleteFood: (pubId, id) => bg(F.deleteDoc(F.doc(db, 'pubs', pubId, 'food', id))),

    // Hodnocení party: jeden dokument na člověka (id = uid), dá se kdykoli změnit i zrušit.
    onRatings: (pubId, cb) => F.onSnapshot(F.collection(db, 'pubs', pubId, 'ratings'), s => cb(list(s)), logErr),
    setRating: (pubId, uid, data) => bg(F.setDoc(F.doc(db, 'pubs', pubId, 'ratings', uid), data, { merge: true })),
    clearRating: (pubId, uid, key) => bg(F.setDoc(F.doc(db, 'pubs', pubId, 'ratings', uid), { [key]: F.deleteField(), at: Date.now() }, { merge: true })),

    // Fotky hospod od party (zmenšené, uložené přímo v databázi).
    // Náhledy jsou lehké (seznam), plné rozlišení se stáhne až při zvětšení.
    onPhotos: (pubId, cb) => F.onSnapshot(F.collection(db, 'pubs', pubId, 'photos'),
      s => cb(list(s).sort((a, b) => a.at - b.at)), logErr),
    async addPhoto(pubId, { thumb, full, by, at, kind }) {
      const ref = F.doc(F.collection(db, 'pubs', pubId, 'photos'));
      await bg(F.setDoc(F.doc(db, 'pubs', pubId, 'photosFull', ref.id), { data: full, by, at }));
      await bg(F.setDoc(ref, kind ? { thumb, by, at, kind } : { thumb, by, at }));
      return ref.id;
    },
    async getPhotoFull(pubId, id) {
      const s = await F.getDoc(F.doc(db, 'pubs', pubId, 'photosFull', id));
      return s.exists() ? s.data().data : null;
    },
    deletePhoto: (pubId, id) => Promise.all([
      bg(F.deleteDoc(F.doc(db, 'pubs', pubId, 'photos', id))),
      bg(F.deleteDoc(F.doc(db, 'pubs', pubId, 'photosFull', id))),
    ]),

    // Akce („svolej partu“): viditelné celé partě, nebo jen vybraným (audience).
    onEvents(uid, cb) {
      let a = [], b = [];
      const emit = () => { const m = new Map([...a, ...b].map(e => [e.id, e])); cb([...m.values()]); };
      const u1 = F.onSnapshot(F.query(F.collection(db, 'events'), F.where('vis', '==', 'party')), s => { a = list(s); emit(); }, logErr);
      const u2 = F.onSnapshot(F.query(F.collection(db, 'events'), F.where('audience', 'array-contains', uid)), s => { b = list(s); emit(); }, logErr);
      return () => { u1(); u2(); };
    },
    async addEvent(data) {
      const ref = F.doc(F.collection(db, 'events'));
      await bg(F.setDoc(ref, data));
      return ref.id;
    },
    updateEvent: (id, data) => bg(F.updateDoc(F.doc(db, 'events', id), data)),
    joinEvent: (id, uid, join) => bg(F.updateDoc(F.doc(db, 'events', id), { going: join ? F.arrayUnion(uid) : F.arrayRemove(uid) })),
    deleteEvent: id => bg(F.deleteDoc(F.doc(db, 'events', id))),

    // Komentáře u akcí („jdu, letsgo“, „dorazím později“).
    onComments: (eventId, cb) => F.onSnapshot(
      F.query(F.collection(db, 'events', eventId, 'comments'), F.orderBy('at', 'asc'), F.limit(100)),
      s => cb(list(s)), logErr),
    addComment: (eventId, data) => bg(F.addDoc(F.collection(db, 'events', eventId, 'comments'), data)),
    deleteComment: (eventId, id) => bg(F.deleteDoc(F.doc(db, 'events', eventId, 'comments', id))),
    // Moderace: seznam zakázaných výrazů spravuje admin (vynucují ho i pravidla databáze).
    onModeration: cb => F.onSnapshot(F.doc(db, 'config', 'moderation'), s => cb(s.exists() ? s.data() : null), logErr),
    saveModeration: data => bg(F.setDoc(F.doc(db, 'config', 'moderation'), data)),
    // Hlášení chyb pro správce (jen text chyby, verze a typ prohlížeče – žádná poloha ani obsah).
    logError: data => F.addDoc(F.collection(db, 'errors'), data).catch(() => {}),
    async getErrors() {
      const s = await F.getDocs(F.query(F.collection(db, 'errors'), F.orderBy('at', 'desc'), F.limit(40)));
      return list(s);
    },
    deleteError: id => bg(F.deleteDoc(F.doc(db, 'errors', id))),

    // „Jsem tady“: dobrovolný check-in v hospodě. Vidí ho jen přátelé (audience), sám vyprší.
    // Nikdy se neukládá poloha – jen která hospoda a kdy.
    onCheckins(uid, cb) {
      let a = [], mine = null;
      const emit = () => cb([...a.filter(x => x.id !== uid), ...(mine ? [mine] : [])]);
      const u1 = F.onSnapshot(F.query(F.collection(db, 'checkins'), F.where('audience', 'array-contains', uid)), s => { a = list(s); emit(); }, logErr);
      const u2 = F.onSnapshot(F.doc(db, 'checkins', uid), s => { mine = s.exists() ? { id: s.id, ...s.data() } : null; emit(); }, logErr);
      return () => { u1(); u2(); };
    },
    setCheckin: (uid, data) => bg(F.setDoc(F.doc(db, 'checkins', uid), data)),
    clearCheckin: uid => bg(F.deleteDoc(F.doc(db, 'checkins', uid))),

    // Přátelé: jeden dokument na dvojici (id = seřazená uid spojená „_“), žádost → přijetí.
    onFriends: (uid, cb) => F.onSnapshot(
      F.query(F.collection(db, 'friends'), F.where('users', 'array-contains', uid)),
      s => cb(list(s)), logErr),
    requestFriend: (from, to) => {
      const users = [from, to].sort();
      return bg(F.setDoc(F.doc(db, 'friends', users.join('_')), { users, from, to, status: 'pending', at: Date.now() }));
    },
    acceptFriend: id => bg(F.updateDoc(F.doc(db, 'friends', id), { status: 'accepted', at: Date.now() })),
    removeFriend: id => bg(F.deleteDoc(F.doc(db, 'friends', id))),

    // Chat mezi přáteli: chats/{dvojice} = souhrn (poslední zpráva, kdo co viděl), zprávy v podkolekci.
    onChats: (uid, cb) => F.onSnapshot(
      F.query(F.collection(db, 'chats'), F.where('users', 'array-contains', uid)),
      s => cb(list(s)), logErr),
    // includeMetadataChanges: appka pozná, kdy zpráva odešla z telefonu na server (Odesílám… → Doručeno).
    onMessages: (pairId, cb) => F.onSnapshot(
      F.query(F.collection(db, 'chats', pairId, 'messages'), F.orderBy('at', 'desc'), F.limit(150)),
      { includeMetadataChanges: true },
      s => cb(s.docs.map(d => ({ id: d.id, ...d.data(), pending: d.metadata.hasPendingWrites })).reverse()), logErr),
    async sendMessage(pairId, users, msg) {
      const at = Date.now();
      await bg(F.setDoc(F.doc(F.collection(db, 'chats', pairId, 'messages')), { ...msg, at }));
      const lastText = msg.pubId ? '📍 Poslal(a) hospodu' : msg.text.slice(0, 120);
      await bg(F.setDoc(F.doc(db, 'chats', pairId), { users, lastText, lastBy: msg.by, lastAt: at, seen: { [msg.by]: at } }, { merge: true }));
    },
    markSeen: (pairId, users, uid) =>
      bg(F.setDoc(F.doc(db, 'chats', pairId), { users, seen: { [uid]: Date.now() } }, { merge: true })),
    deleteMessage: (pairId, id) => bg(F.deleteDoc(F.doc(db, 'chats', pairId, 'messages', id))),

    // Kdo je online: každý přihlášený člen jednou za minutu zapíše čas (jen když má appku otevřenou).
    heartbeat: uid => bg(F.setDoc(F.doc(db, 'presence', uid), { at: Date.now() })),
    onPresence: cb => F.onSnapshot(F.collection(db, 'presence'), s => cb(list(s)), logErr),

    // Vyhození z party: bans/{uid}. Vyhozený smí už jen číst (jako host) – hlídají pravidla.
    onBans: cb => F.onSnapshot(F.collection(db, 'bans'), s => cb(list(s)), logErr),
    async isBanned(uid) {
      try { return (await F.getDoc(F.doc(db, 'bans', uid))).exists(); } catch { return false; }
    },
    ban: (uid, data) => bg(F.setDoc(F.doc(db, 'bans', uid), data)),
    unban: uid => bg(F.deleteDoc(F.doc(db, 'bans', uid))),

    // Statistiky přes všechny hospody (pro profily a správu webu).
    async getAllRatings() {
      const s = await F.getDocs(F.collectionGroup(db, 'ratings'));
      return s.docs.map(d => ({ uid: d.id, pubId: d.ref.parent.parent.id, ...d.data() }));
    },
    async getAllFood() {
      const s = await F.getDocs(F.collectionGroup(db, 'food'));
      return s.docs.map(d => ({ id: d.id, pubId: d.ref.parent.parent.id, ...d.data() }));
    },
  };
}

function createDemoStore() {
  const KEY = 'pivni-mapa-demo-v8';
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)); } catch { state = null; }
  if (!state) state = seed();

  const subs = new Set();
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* bez úložiště jen v paměti */ }
    subs.forEach(fn => fn());
  };
  const watch = fn => { subs.add(fn); fn(); return () => subs.delete(fn); };
  const newId = () => Math.random().toString(36).slice(2, 10);
  let user = null;
  let userCb = () => {};
  const setUser = u => { user = u; try { u ? sessionStorage.setItem('pm-demo-user', JSON.stringify(u)) : sessionStorage.removeItem('pm-demo-user'); } catch { /* nic */ } userCb(u); };

  return {
    // Ukázka si pamatuje přihlášení v rámci karty (jako skutečné přihlášení přežije obnovení stránky).
    onUser: cb => { userCb = cb; try { user = JSON.parse(sessionStorage.getItem('pm-demo-user')); } catch { user = null; } cb(user); },
    async signIn() { setUser({ uid: 'ja', name: '', email: '' }); },
    async signInGuest() { setUser({ uid: 'host', name: '', email: '', guest: true }); },
    async signOut() { setUser(null); },

    async getProfile(uid) { return state.profiles[uid] || null; },
    async saveProfile(uid, data) { state.profiles[uid] = { ...state.profiles[uid], ...data }; save(); },
    async deleteProfile(uid) { delete state.profiles[uid]; save(); },
    onProfiles: cb => watch(() => cb({ ...state.profiles })),

    onPubs: cb => watch(() => cb(state.pubs.map(p => ({ ...p })))),
    async addPub(data) { const p = { id: newId(), ...data }; state.pubs.push(p); save(); return p.id; },
    async updatePub(id, data) { Object.assign(state.pubs.find(p => p.id === id), data); save(); },
    async deletePub(id) { state.pubs = state.pubs.filter(p => p.id !== id); delete state.food[id]; save(); },

    onFood: (pubId, cb) => watch(() => cb([...(state.food[pubId] || [])].sort((a, b) => b.createdAt - a.createdAt))),
    async addFood(pubId, data) { (state.food[pubId] ||= []).push({ id: newId(), ...data }); save(); },
    async deleteFood(pubId, id) { state.food[pubId] = (state.food[pubId] || []).filter(f => f.id !== id); save(); },

    onRatings: (pubId, cb) => watch(() => cb(Object.entries((state.ratings ||= {})[pubId] || {}).map(([id, r]) => ({ id, ...r })))),
    async setRating(pubId, uid, data) { ((state.ratings ||= {})[pubId] ||= {})[uid] = { ...(state.ratings[pubId][uid] || {}), ...data }; save(); },
    onEvents: (uid, cb) => watch(() => cb((state.events ||= []).filter(e => e.vis === 'party' || e.audience?.includes(uid)).map(e => ({ ...e, going: [...e.going] })))),
    async addEvent(data) { const id = newId(); (state.events ||= []).push({ id, ...data }); save(); return id; },
    async updateEvent(id, data) { const e = state.events?.find(x => x.id === id); if (e) { Object.assign(e, data); save(); } },
    async joinEvent(id, uid, join) {
      const e = state.events?.find(x => x.id === id);
      if (!e) return;
      e.going = join ? [...new Set([...e.going, uid])] : e.going.filter(u => u !== uid);
      save();
    },
    async deleteEvent(id) { state.events = (state.events || []).filter(x => x.id !== id); save(); },
    onComments: (eventId, cb) => watch(() => cb([...((state.comments ||= {})[eventId] || [])].sort((a, b) => a.at - b.at))),
    async addComment(eventId, data) { ((state.comments ||= {})[eventId] ||= []).push({ id: newId(), ...data }); save(); },
    async deleteComment(eventId, id) { state.comments[eventId] = (state.comments[eventId] || []).filter(c => c.id !== id); save(); },
    onModeration: cb => watch(() => cb(state.moderation || null)),
    async saveModeration(data) { state.moderation = data; save(); },
    async logError(data) { (state.errors ||= []).unshift({ id: newId(), ...data }); state.errors.length = Math.min(state.errors.length, 40); save(); },
    async getErrors() { return [...(state.errors || [])]; },
    async deleteError(id) { state.errors = (state.errors || []).filter(x => x.id !== id); save(); },
    onCheckins: (uid, cb) => watch(() => cb(Object.entries(state.checkins ||= {}).map(([id, c]) => ({ id, ...c })).filter(c => c.id === uid || c.audience?.includes(uid)))),
    async setCheckin(uid, data) { (state.checkins ||= {})[uid] = data; save(); },
    async clearCheckin(uid) { delete (state.checkins ||= {})[uid]; save(); },
    onFriends: (uid, cb) => watch(() => cb((state.friends ||= []).filter(f => f.users.includes(uid)).map(f => ({ ...f })))),
    async requestFriend(from, to) {
      const users = [from, to].sort();
      (state.friends ||= []).push({ id: users.join('_'), users, from, to, status: 'pending', at: Date.now() });
      save();
      // Ukázka: kamarádi žádost po chvíli sami přijmou.
      setTimeout(() => { const f = state.friends.find(x => x.id === users.join('_')); if (f && to !== 'ja') { f.status = 'accepted'; f.at = Date.now(); save(); } }, 1500);
    },
    async acceptFriend(id) { const f = state.friends?.find(x => x.id === id); if (f) { f.status = 'accepted'; f.at = Date.now(); save(); } },
    async removeFriend(id) { state.friends = (state.friends || []).filter(x => x.id !== id); save(); },
    async heartbeat(uid) { (state.presence ||= {})[uid] = { at: Date.now() }; save(); },
    onPresence: cb => watch(() => {
      const now = Date.now();
      const fake = { pepa: { at: now - 30000 }, franta: { at: now - 50000 }, honza: { at: now - 3600000 } };
      cb(Object.entries({ ...fake, ...(state.presence || {}) }).map(([id, x]) => ({ id, ...x })));
    }),
    onBans: cb => watch(() => cb(Object.entries(state.bans ||= {}).map(([id, b]) => ({ id, ...b })))),
    async isBanned(uid) { return !!state.bans?.[uid]; },
    async ban(uid, data) { (state.bans ||= {})[uid] = data; save(); },
    async unban(uid) { delete state.bans?.[uid]; save(); },
    onChats: (uid, cb) => watch(() => cb(Object.entries(state.chats ||= {}).filter(([, c]) => c.users.includes(uid)).map(([id, c]) => ({ id, ...c, messages: undefined })))),
    onMessages: (pairId, cb) => watch(() => cb([...(state.chats?.[pairId]?.messages || [])])),
    async sendMessage(pairId, users, msg) {
      const c = ((state.chats ||= {})[pairId] ||= { users, messages: [], seen: {} });
      const at = Date.now();
      c.messages.push({ id: newId(), ...msg, at });
      Object.assign(c, { lastText: msg.pubId ? '📍 Poslal(a) hospodu' : msg.text.slice(0, 120), lastBy: msg.by, lastAt: at });
      c.seen[msg.by] = at;
      save();
      // Ukázka: kamarád odpoví.
      const other = users.find(u => u !== msg.by);
      const replies = ['Jdu! Za 20 minut tam?', 'Dneska ne, zítra určitě 🍺', 'Tam točej dobrou dvanáctku.', 'Beru, kdo platí první rundu?', '😂 jasně'];
      setTimeout(() => {
        const t = Date.now();
        c.messages.push({ id: newId(), by: other, text: replies[Math.floor(Math.random() * replies.length)], at: t });
        Object.assign(c, { lastText: c.messages.at(-1).text, lastBy: other, lastAt: t });
        save();
      }, 1400);
    },
    async markSeen(pairId, users, uid) { const c = state.chats?.[pairId]; if (c) { c.seen[uid] = Date.now(); save(); } },
    async deleteMessage(pairId, id) { const c = state.chats?.[pairId]; if (c) { c.messages = c.messages.filter(m => m.id !== id); save(); } },
    onPhotos: (pubId, cb) => watch(() => cb(((state.photos ||= {})[pubId] || []).map(({ full, ...x }) => x))),
    async addPhoto(pubId, data) { const id = newId(); ((state.photos ||= {})[pubId] ||= []).push({ id, ...data }); save(); return id; },
    async getPhotoFull(pubId, id) { return state.photos?.[pubId]?.find(x => x.id === id)?.full || null; },
    async deletePhoto(pubId, id) { state.photos[pubId] = (state.photos?.[pubId] || []).filter(x => x.id !== id); save(); },
    async getAllRatings() {
      return Object.entries(state.ratings || {}).flatMap(([pubId, m]) => Object.entries(m).map(([uid, r]) => ({ uid, pubId, ...r })));
    },
    async getAllFood() {
      return Object.entries(state.food || {}).flatMap(([pubId, arr]) => arr.map(f => ({ pubId, ...f })));
    },
    async clearRating(pubId, uid, key) { const r = state.ratings?.[pubId]?.[uid]; if (r) { delete r[key]; r.at = Date.now(); save(); } },
  };
}

// Ukázková data (jen pro ?demo): smyšlené hospody v Ústí.
function seed() {
  const day = 86400000, now = Date.now();
  const tap = (beer, size, price, by, d) => ({ beer, size, price, by, at: now - d * day });
  return {
    profiles: {
      simon: { name: 'Šimon', color: '#A0522D', founder: true, bio: 'Položil základy téhle mapy. Ví, kde točí nejlíp.' },
      pepa: { name: 'Pepa', color: '#C8423B', role: 'chabr', bio: 'Hokej, utopenci a dvanáctka.', lastSeen: now - 3 * 3600000 },
      mara: { name: 'Mára', color: '#2F6DB5', lastSeen: now - 26 * 3600000 },
      honza: { name: 'Honza', color: '#3C8A55', lastSeen: now - 9 * day, role: 'chabr' },
      franta: { name: 'Franta Nový', color: '#7B4FB0', createdAt: now - 3 * 3600000, lastSeen: now - 3 * 3600000, bio: 'Ahoj, kámoš mi poslal odkaz' },
    },
    friends: [
      { id: 'ja_mara', users: ['ja', 'mara'], from: 'mara', to: 'ja', status: 'pending', at: now - 2 * 3600000 },
      { id: 'ja_pepa', users: ['ja', 'pepa'], from: 'pepa', to: 'ja', status: 'accepted', at: now - 5 * day },
    ],
    events: [
      { id: 'e1', by: 'pepa', type: 'quiz', title: 'Kvíz – hledáme 2 do týmu', pubId: 'p1', at: (() => { const d = new Date(); d.setHours(19, 0, 0, 0); return d.getTime() < now ? d.getTime() + day : d.getTime(); })(), spots: 5, going: ['pepa', 'franta', 'honza'], invited: [], audience: [], vis: 'party', note: 'Rezervace na Pepu, tým „Pivní hrdinové“.', createdAt: now - 3 * 3600000 },
      { id: 'e2', by: 'mara', type: 'beer', title: 'Jdeme na jedno', pubId: 'p3', at: (() => { const d = new Date(); d.setHours(20, 30, 0, 0); return d.getTime() < now ? d.getTime() + day : d.getTime(); })(), spots: 0, going: ['mara'], invited: ['ja'], audience: ['mara', 'ja', 'pepa'], vis: 'friends', note: '', createdAt: now - 3600000 },
    ],
    comments: {
      e1: [
        { id: 'c1', by: 'franta', text: 'Jdu, letsgo 🍻', at: now - 2 * 3600000 },
        { id: 'c2', by: 'honza', text: 'Dorazím o půl hodiny později, držte mi místo vole', at: now - 3600000 },
      ],
    },
    checkins: {
      pepa: { pubId: 'p1', at: now - 25 * 60000, audience: ['ja', 'franta', 'mara'] },
    },
    chats: {
      ja_pepa: {
        users: ['ja', 'pepa'], seen: { ja: now - day, pepa: now - 40 * 60000 },
        lastText: 'Dneska Kohoutek? Mají novou kvasnicovou 🍺', lastBy: 'pepa', lastAt: now - 40 * 60000,
        messages: [
          { id: 'm1', by: 'ja', text: 'Byl jsi už v Kraft & Klid?', at: now - day - 3600000 },
          { id: 'm2', by: 'pepa', text: 'Jo, drahý ale IPA stojí za to.', at: now - day - 3000000 },
          { id: 'm3', by: 'pepa', pubId: 'p1', text: '', at: now - 41 * 60000 },
          { id: 'm4', by: 'pepa', text: 'Dneska Kohoutek? Mají novou kvasnicovou 🍺', at: now - 40 * 60000 },
        ],
      },
    },
    pubs: [
      { id: 'p1', name: 'U Zlatého kohoutku', quiz: { days: [1], time: '19:00' }, lat: 50.6611926, lng: 14.0335246, type: 'Hospoda', tags: ['Zahrádka', 'Jídlo'],
        taps: [tap('Pilsner Urquell 12°', 0.5, 59, 'pepa', 9), tap('Kozel 11°', 0.5, 49, 'pepa', 9)],
        note: 'Nejlepší utopenci na Starým Městě.', addedBy: 'simon', createdAt: now - 120 * day, verifiedAt: now - 9 * day, verifiedBy: 'mara' },
      { id: 'p2', name: 'Pivnice Na Rožku', lat: 50.6669444, lng: 14.0147223, type: 'Pivnice', tags: ['Kuřácká', 'Šipky'],
        taps: [tap('Bernard 11°', 0.5, 52, 'mara', 3), tap('Bernard 12° kvasnicový', 0.5, 58, 'mara', 3)],
        note: '', addedBy: 'mara', createdAt: now - 60 * day, verifiedAt: now - 3 * day, verifiedBy: 'mara' },
      { id: 'p3', name: 'Kraft & Klid', lat: 50.6596817, lng: 14.0418925, type: 'Craft bar', tags: ['Nekuřácká', 'Dlouho otevřeno'],
        taps: [tap('Matuška Raptor IPA', 0.4, 89, 'honza', 20), tap('Zichovec APA', 0.4, 85, 'honza', 20), tap('Clock Pšeničné', 0.3, 65, 'honza', 20)],
        note: 'Dražší, ale každý týden něco nového.', addedBy: 'honza', createdAt: now - 30 * day, verifiedAt: now - 20 * day, verifiedBy: 'honza' },
      { id: 'p4', name: 'Hostinec Pod Mostem', lat: 50.6437236, lng: 14.0496497, type: 'Hospoda', tags: ['Kuřácká', 'Sport v TV'],
        taps: [tap('Gambrinus 10°', 0.5, 42, 'pepa', 40), tap('Pilsner Urquell 12°', 0.5, 55, 'pepa', 40)],
        note: 'Na hokej.', addedBy: 'pepa', createdAt: now - 200 * day, verifiedAt: now - 40 * day, verifiedBy: 'pepa' },
      { id: 'p5', name: 'Restaurace Lípa', lat: 50.6576249, lng: 14.0470974, type: 'Restaurace', tags: ['Jídlo', 'Zahrádka', 'Nekuřácká'],
        taps: [tap('Pilsner Urquell 12°', 0.5, 68, 'mara', 14), tap('Birell', 0.5, 49, 'mara', 14)],
        note: '', addedBy: 'mara', createdAt: now - 90 * day, verifiedAt: now - 14 * day, verifiedBy: 'honza' },
    ],
    ratings: {
      p1: {
        pepa: { pipe: 5, service: 4, foam: 4, vibe: 5, wc: 2, at: now - 9 * day },
        mara: { pipe: 4, service: 5, foam: 5, vibe: 4, wc: 3, at: now - 20 * day },
      },
      p3: { honza: { pipe: 5, service: 3, foam: 4, vibe: 3, wc: 5, at: now - 20 * day } },
      p4: { pepa: { pipe: 2, service: 2, foam: 3, vibe: 5, wc: 1, at: now - 40 * day } },
    },
    food: {
      p1: [
        { id: 'f1', dish: 'Utopenec', price: 65, note: 'Pořádně kyselý, jak má být.', verdict: 'up', by: 'pepa', createdAt: now - 9 * day },
        { id: 'f2', dish: 'Tlačenka', price: 79, note: '', verdict: 'down', by: 'mara', createdAt: now - 30 * day },
      ],
      p5: [{ id: 'f3', dish: 'Svíčková', price: 245, note: 'Velká porce.', verdict: 'up', by: 'honza', createdAt: now - 14 * day }],
    },
  };
}
