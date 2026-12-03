/* Firebase 저장소와 주고받는 부분만 모아둔 파일 (화면은 community.js / member.js) */
import { firebaseConfig, MEMBERS } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getFirestore, collection, doc, query, orderBy, limit, startAfter,
  getDocs, addDoc, setDoc, deleteDoc, writeBatch, serverTimestamp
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
export const sendNote = (name, text, mini) =>
  addDoc(collection(db, 'pending'), { name, text, mini, createdAt: serverTimestamp() });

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
export const deletePost = id => deleteDoc(doc(db, 'posts', id));
export const listPending = (size, after) => page('pending', size, after);
export const deletePending = id => deleteDoc(doc(db, 'pending', id));
export const deleteNote = id => deleteDoc(doc(db, 'notes', id));
/* 공개: 다음 번호(No.)를 붙여 대기함에서 공개함으로 옮김 (둘 다 되거나 둘 다 안 되거나) */
export async function approve(note) {
  const last = (await listNotes(1)).items[0];
  const b = writeBatch(db);
  b.set(doc(db, 'notes', note.id), {
    name: note.name, text: note.text, mini: note.mini || 0,
    no: last ? last.no + 1 : 1, createdAt: note.createdAt
  });
  b.delete(doc(db, 'pending', note.id));
  return b.commit();
}
