/* Firebase 저장소와 주고받는 부분만 모아둔 파일 (화면은 community.js / member.js) */
import { firebaseConfig, MEMBERS } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getFirestore, collection, doc, query, orderBy, limit, startAfter,
  getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction, serverTimestamp, increment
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
/* 글을 남기면 바로 공개. 번호(No.)는 meta/count 로 하나씩 올림.
   비공개 글의 내용은 notes 가 아니라 멤버만 읽는 secrets 에 따로 둠 */
export async function sendNote(name, text, mini, hidden, pw) {
  const ref = doc(collection(db, 'notes')), count = doc(db, 'meta', 'count');
  const hash = hex(await crypto.subtle.digest('SHA-256', bytes(await secret(ref.id, pw))));
  const no = await together(async t => {
    const c = await t.get(count), n = (c.exists() ? c.data().no : 0) + 1;
    t.set(count, { no: n, last: ref.id });
    t.set(doc(db, 'keys', ref.id), { hash });
    t.set(ref, { name, text: hidden ? '' : text, mini, no: n, hidden, createdAt: serverTimestamp() });
    if (hidden) t.set(doc(db, 'secrets', ref.id), { text });
    return n;
  });
  return { id: ref.id, no };
}
/* 여러 명이 동시에 숫자를 올리다 겹치면 잠깐 뒤 다시 */
async function together(run) {
  for (let left = 6; ; left--) {
    try { return await runTransaction(db, run); }
    catch (e) {
      if (!left) throw e;
      await new Promise(r => setTimeout(r, 150 + Math.random() * 600));
    }
  }
}

/* 방문객 수: 오늘(한국 시간)과 누적. add 가 참이면 1을 더함 */
const visitDoc = () => doc(db, 'meta', 'visits');
function koreaDay() {
  const d = new Date(Date.now() + 9 * 3600e3);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}
export async function visits(add) {
  const day = koreaDay();
  const now = s => {
    const v = s.exists() ? s.data() : { day, today: 0, total: 0 };
    return { day, today: v.day === day ? v.today : 0, total: v.total };
  };
  if (!add) return now(await getDoc(visitDoc()));
  return together(async t => {
    const v = now(await t.get(visitDoc()));
    v.today++; v.total++;
    t.set(visitDoc(), v);
    return v;
  });
}
/* 하트: 더하거나(on) 되돌리기 */
export const heart = (id, on) => updateDoc(doc(db, 'notes', id), { hearts: increment(on ? 1 : -1) });

function change(b, n, text, hidden) {
  b.update(doc(db, 'notes', n.id), { text: hidden ? '' : text, hidden });
  if (hidden) b.set(doc(db, 'secrets', n.id), { text });
  else if (n.hidden) b.delete(doc(db, 'secrets', n.id));
}
function drop(b, n) {
  b.delete(doc(db, 'notes', n.id));
  if (n.hidden) b.delete(doc(db, 'secrets', n.id));
}
/* 쓴 사람: 비밀번호를 맞혀야 수정·삭제 */
async function proven(n, pw, run) {
  const pass = doc(db, 'proofs', n.id), b = writeBatch(db);
  b.set(pass, { proof: await secret(n.id, pw) });
  run(b);
  await deleteDoc(pass);            /* 지난번에 못 지운 것이 있으면 치우고 */
  await b.commit();
  await deleteDoc(pass).catch(() => {});   /* 쓴 것은 바로 지움 */
}
export const editMine = (n, text, hidden, pw) => proven(n, pw, b => change(b, n, text, hidden));
export async function deleteMine(n, pw) {
  await proven(n, pw, b => drop(b, n));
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

/* 비공개 글 내용: 멤버 모두 */
export const readSecret = async id => (await getDoc(doc(db, 'secrets', id))).data().text;

/* ----- 방명록 관리자(라라)만 ----- */
export function editNote(n, text, hidden) {
  const b = writeBatch(db);
  change(b, n, text, hidden);
  return b.commit();
}
export function deleteNote(n) {
  const b = writeBatch(db);
  drop(b, n);
  b.delete(doc(db, 'keys', n.id));
  return b.commit();
}
