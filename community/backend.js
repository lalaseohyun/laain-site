/* Firebase 저장소와 주고받는 부분만 모아둔 파일 (화면은 community.js / member.js) */
import { firebaseConfig, MEMBERS } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getFirestore, collection, doc, query, orderBy, limit, startAfter,
  getDocs, addDoc, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore-lite.js';

export const ready = !!firebaseConfig.projectId;
const app = ready ? initializeApp(firebaseConfig) : null;
const db = ready ? getFirestore(app) : null;

/* 최신순으로 size개. next 를 다시 넘기면 이어서 가져옴 (없으면 끝) */
async function page(name, size, after, by = 'createdAt') {
  const parts = [orderBy(by, 'desc')];
  if (after) parts.push(startAfter(after));
  const snap = await getDocs(query(collection(db, name), ...parts, limit(size)));
  return {
    items: snap.docs.map(d => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt.toDate() })),
    next: snap.docs.length === size ? snap.docs[size - 1] : null
  };
}

/* ----- 누구나 ----- */
export const listPosts = (size, after) => page('posts', size, after);
export const listNotes = (size, after) => page('notes', size, after, 'no');

/* 방명록 비밀번호: 원래 글자는 어디에도 보내거나 저장하지 않음.
   비밀번호를 풀 수 없게 바꾼 값(secret)을 만들고, 저장소에는 그 값을 한 번 더 바꾼 hash 만 둠.
   수정·삭제할 때 secret 을 내면 firestore.rules 가 hash 와 맞는지 확인함 */
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const bytes = s => new TextEncoder().encode(s);
async function secret(id, pw) {
  const key = await crypto.subtle.importKey('raw', bytes(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(id), iterations: 200000 }, key, 256));
}
export async function sendNote(name, text, mini, pw) {
  const ref = doc(collection(db, 'pending')), b = writeBatch(db);
  b.set(doc(db, 'keys', ref.id), { hash: hex(await crypto.subtle.digest('SHA-256', bytes(await secret(ref.id, pw)))) });
  b.set(ref, { name, text, mini, createdAt: serverTimestamp() });
  await b.commit();
  return ref.id;
}
/* waiting: 아직 확인 중인 글. 고친 글은 다시 확인 대기함으로 감 (번호는 그대로) */
async function proven(n, pw, change) {
  const pass = doc(db, 'proofs', n.id), b = writeBatch(db);
  b.set(pass, { proof: await secret(n.id, pw) });
  change(b);
  await deleteDoc(pass);            /* 지난번에 못 지운 것이 있으면 치우고 */
  await b.commit();
  await deleteDoc(pass).catch(() => {});   /* 쓴 것은 바로 지움 */
}
export async function editMine(n, text, pw) {
  const data = { name: n.name, text, mini: n.mini, createdAt: serverTimestamp() };
  if (n.no) data.no = n.no;
  await proven(n, pw, b => {
    b.set(doc(db, 'pending', n.id), data);
    if (!n.waiting) b.delete(doc(db, 'notes', n.id));
  });
}
export async function deleteMine(n, pw) {
  await proven(n, pw, b => b.delete(doc(db, n.waiting ? 'pending' : 'notes', n.id)));
  deleteDoc(doc(db, 'keys', n.id)).catch(() => {});
}

/* 새 글 알림 메일은 12시간에 한 번만: 규칙이 허락한 사람만 true */
export async function claimNotify() {
  try { await setDoc(doc(db, 'meta', 'notify'), { at: serverTimestamp() }); return true; }
  catch (e) { return false; }
}

/* ----- 멤버만 (규칙에서 한 번 더 확인) ----- */
let authReady;
function auth() {
  authReady = authReady || import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js')
    .then(m => ({ m, a: m.getAuth(app) }));
  return authReady;
}
export async function onMember(cb) {
  const { m, a } = await auth();
  m.onAuthStateChanged(a, u => cb(u ? MEMBERS.find(x => x.email === u.email) || null : null));
}
export async function login(member, password) {
  const { m, a } = await auth();
  await m.signInWithEmailAndPassword(a, member.email, password);
}
export async function logout() {
  const { m, a } = await auth();
  await m.signOut(a);
}
export const addPost = (author, text, photo) =>
  addDoc(collection(db, 'posts'), { author, text, photo, createdAt: serverTimestamp() });
export const editPost = (id, text) => updateDoc(doc(db, 'posts', id), { text });
export const deletePost = id => deleteDoc(doc(db, 'posts', id));
export const listPending = (size, after) => page('pending', size, after);
function removeNote(from, id) {
  const b = writeBatch(db);
  b.delete(doc(db, from, id));
  b.delete(doc(db, 'keys', id));
  return b.commit();
}
export const deletePending = id => removeNote('pending', id);
export const deleteNote = id => removeNote('notes', id);
/* 공개: 다음 번호(No.)를 붙여 대기함에서 공개함으로 옮김 (둘 다 되거나 둘 다 안 되거나) */
export async function approve(note) {
  const top = async name => ((await page(name, 1, null, 'no')).items[0] || { no: 0 }).no;
  const no = note.no || Math.max(await top('notes'), await top('pending')) + 1;
  const b = writeBatch(db);
  b.set(doc(db, 'notes', note.id), {
    name: note.name, text: note.text, mini: note.mini || 0,
    no, createdAt: note.createdAt
  });
  b.delete(doc(db, 'pending', note.id));
  return b.commit();
}
