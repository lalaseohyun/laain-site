/* 멤버 페이지: 로그인 · 시시콜콜 쓰기 · 방명록 보기(수정·삭제는 라라만) */
import { MEMBERS } from './config.js';
import { el, button, pager, postCard, clamp, guestCard, tidy, blocked, BLOCKED_MSG, hiddenCheck } from './ui.js';

const $ = id => document.getElementById(id);
const say = (id, t, ok) => { $(id).textContent = t; $(id).classList.toggle('ok', !!ok); };
let b, me = null, photo = '';

MEMBERS.forEach(m => {
  const l = el('label'), r = el('input'), av = el('img', 'avatar');
  r.type = 'radio'; r.name = 'who'; r.value = m.name;
  av.src = m.photo; av.alt = '';
  l.append(r, av, m.name);
  $('who').append(l);
});

try {
  b = await import('./backend.js');
  if (!b.ready) throw new Error('community/config.js 에 Firebase 설정이 비어 있습니다');
  await b.onMember(m => {
    me = m;
    $('loading').hidden = true;
    $('loginView').hidden = !!m;
    $('memberView').hidden = !m;
    if (m) { $('helloName').textContent = m.name + '님, 반가워요'; showPosts(); showNotes();
      $('noteTip').textContent = '비공개 글도 여기에서는 내용이 보입니다. ' + (m.admin ? '수정과 삭제는 바로 홈페이지에 반영돼요.' : '수정과 삭제는 라라만 할 수 있어요.'); }
  });
} catch (e) {
  console.error(e);
  $('loading').textContent = '지금은 열 수 없어요. 잠시 후 다시 시도해 주세요.';
}

/* ----- 로그인 ----- */
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const picked = document.querySelector('[name=who]:checked');
  if (!picked) { say('loginStatus', '닉네임을 골라주세요.'); return; }
  const pw = $('pw').value.replace(/[\s-]/g, '');      /* 010-1234-5678 처럼 써도 되게 */
  if (!pw) { say('loginStatus', '휴대폰번호를 입력해 주세요.'); $('pw').focus(); return; }
  const btn = e.target.querySelector('[type=submit]');
  btn.disabled = true; say('loginStatus', '');
  try {
    await b.login(MEMBERS.find(m => m.name === picked.value), pw);
    $('pw').value = '';
  } catch (err) {
    say('loginStatus',
      err.code === 'auth/too-many-requests' ? '여러 번 틀려서 잠시 막혔어요. 몇 분 뒤에 다시 해주세요.'
      : err.code === 'auth/network-request-failed' ? '인터넷 연결을 확인해 주세요.'
      : '닉네임과 휴대폰번호가 맞지 않아요.');
  }
  btn.disabled = false;
});
$('showPw').addEventListener('change', e => { $('pw').type = e.target.checked ? 'text' : 'password'; });
$('logout').addEventListener('click', () => b.logout());

/* ----- 시시콜콜 쓰기 ----- */
function setPhoto(data) {
  photo = data;
  $('preview').hidden = !data;
  $('preview').querySelector('img').src = data || 'data:,';
  $('photoLabel').textContent = data ? '사진 바꾸기' : '사진 넣기';
}
$('dropPhoto').addEventListener('click', () => setPhoto(''));
$('photo').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  say('postStatus', '');
  try { setPhoto(await shrink(file)); }
  catch (err) { console.error(err); say('postStatus', '이 사진은 열 수 없어요. JPG나 PNG 사진으로 해주세요.'); }
});
/* 저장 한도에 맞게 줄임. 다시 그리면서 촬영 위치 같은 숨은 정보도 사라짐 */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [max, q] of [[1200, .82], [1080, .72], [900, .65], [720, .55]]) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q);
      if (data.length < 450000) return data;
    }
    throw new Error('too large');
  } finally { URL.revokeObjectURL(url); }
}
$('postForm').addEventListener('submit', async e => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) { say('postStatus', '내용을 적어주세요.'); $('text').focus(); return; }
  const btn = e.target.querySelector('[type=submit]');
  btn.disabled = true; say('postStatus', '올리는 중…', true);
  try {
    await b.addPost(me.name, text, photo);
    $('text').value = ''; setPhoto('');
    say('postStatus', '올렸어요. 홈페이지에서 바로 보입니다.', true);
    showPosts();
  } catch (err) { console.error(err); say('postStatus', '올리지 못했어요. 쓴 글은 그대로 있으니 다시 눌러주세요.'); }
  btn.disabled = false;
});

/* ----- 목록 ----- */
async function act(btn, run, after) {
  btn.disabled = true;
  try { await run(); after(); }
  catch (e) { console.error(e); btn.disabled = false; alert('처리하지 못했어요. 잠시 후 다시 시도해 주세요.'); }
}
const remove = (cls, ask, run, after) => button('삭제', cls, btn => { if (confirm(ask)) act(btn, run, after); });

/* 내 글 고치기 (내용만. 사진을 바꾸려면 지우고 다시 올림) */
function editPost(card, p) {
  if (card.querySelector('.post-edit')) return;
  const box = el('div', 'post-edit'), t = el('textarea', 'c-input'), row = el('div', 'gb-actions');
  t.maxLength = 2000; t.value = p.text; t.setAttribute('aria-label', '고칠 내용');
  row.append(
    button('저장', 'c-btn small', btn => {
      const text = t.value.trim();
      if (text) act(btn, () => b.editPost(p.id, text), showPosts); else t.focus();
    }),
    button('취소', 'c-btn line small', () => box.remove()));
  box.append(t, row);
  card.querySelector('.post-head').after(box);
  t.focus();
}
function showPosts() {
  return pager({
    box: $('posts'), load: b.listPosts, size: 5, empty: '아직 올라온 이야기가 없어요.',
    render: (p, list) => {
      const c = postCard(p, ...(p.author === me.name ? [
        button('수정', 'text-btn', () => editPost(c, p)),
        remove('text-btn', '이 글을 삭제할까요? 되돌릴 수 없어요.', () => b.deletePost(p.id), showPosts)] : []));
      list.append(c); clamp(c);
    }
  });
}
/* 방명록: 비공개 글은 내용을 따로 읽어와서 보여줌 */
function showNotes() {
  return pager({
    box: $('notes'), size: 10, empty: '아직 남겨진 글이 없어요.',
    load: async (size, next) => {
      const r = await b.listNotes(size, next);
      await Promise.all(r.items.map(async n => { if (n.hidden) n.text = await b.readSecret(n.id); }));
      return r;
    },
    render: (n, list) => {
      const c = guestCard(n, ...(me.admin ? [
        button('수정', 'c-btn line small', () => editNote(c, n)),
        remove('c-btn line small', n.name + '님의 글을 삭제할까요? 되돌릴 수 없어요.', () => b.deleteNote(n), showNotes)] : []));
      list.append(c);
    }
  });
}
function editNote(card, n) {
  if (card.querySelector('.note-edit')) return;
  const box = el('div', 'note-edit'), t = el('textarea', 'c-input'), hide = hiddenCheck(n.hidden), row = el('div', 'gb-actions');
  t.maxLength = 100; t.value = n.text; t.setAttribute('aria-label', '고칠 내용');
  row.append(
    button('저장', 'c-btn small', btn => {
      const text = tidy(t.value);
      if (!text) { t.focus(); return; }
      if (blocked(text)) { alert(BLOCKED_MSG); return; }
      act(btn, () => b.editNote(n, text, hide.on), showNotes);
    }),
    button('취소', 'c-btn line small', () => box.remove()));
  box.append(t, hide.label, row);
  card.append(box);
  t.focus();
}
