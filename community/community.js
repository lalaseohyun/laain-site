/* 메인 페이지: 라인 시시콜콜(읽기) + 라인에게 한 마디(쓰기·읽기) */
import { el, button, pager, postCard, clamp, guestCard, tidy, blocked, BLOCKED_MSG, hiddenCheck } from './ui.js';
import { MINIS, miniSvg } from './mini.js';

const feed = document.getElementById('feed');
const wall = document.getElementById('noteWall');
const form = document.getElementById('noteForm');
const status = document.getElementById('noteStatus');
let backend;
const api = () => backend = backend || import('./backend.js');

/* 화면 가까이 왔을 때만 불러와서 첫 화면 속도에 영향이 없게 함 */
function near(target, run) {
  const io = new IntersectionObserver(es => {
    if (es.some(e => e.isIntersecting)) { io.disconnect(); run(); }
  }, { rootMargin: '500px' });
  io.observe(target);
}
async function start(box, fn) {
  try {
    const b = await api();
    if (!b.ready) { box.querySelector('.list-msg').textContent = '곧 문을 엽니다.'; return; }
    fn(b);
  } catch (e) {
    console.error(e);
    box.querySelector('.list-msg').textContent = '지금은 불러올 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
}

near(feed, () => start(feed, b => pager({
  box: feed, load: b.listPosts, size: 5, empty: '아직 올라온 이야기가 없어요.',
  render: (p, list) => { const c = postCard(p); list.append(c); clamp(c); }
})));
near(form, () => {
  for (const id of ['guestbook', 'visits']) document.getElementById(id).classList.add('pixel');   /* 픽셀 글꼴은 이때 내려받음 */
  start(wall, b => pager({
    box: wall, load: b.listNotes, size: 10, empty: '첫 번째 한 마디를 남겨주세요.',
    render: (n, list) => list.append(guest(n, b))
  }));
});

/* 방명록 캐릭터 고르기: 처음엔 아무나, 화살표로 바꿈 */
let mini = Math.floor(Math.random() * MINIS.length);
function pick(step) {
  mini = (mini + step + MINIS.length) % MINIS.length;
  document.getElementById('myMini').replaceChildren(miniSvg(mini));
}
document.getElementById('miniPrev').addEventListener('click', () => pick(-1));
document.getElementById('miniNext').addEventListener('click', () => pick(1));
pick(0);

const say = (t, ok) => { status.textContent = t; status.classList.toggle('ok', !!ok); };

/* 방명록 글 + 쓴 사람이 비밀번호로 수정·삭제 */
function guest(n, b) {
  const card = guestCard(n, button('수정', 'text-btn', () => open(true)), button('삭제', 'text-btn', () => open(false)));
  function open(edit) {
    const old = card.querySelector('.gb-own');
    if (old) old.remove();
    const f = el('form', 'gb-own'), row = el('div', 'gb-own-row'), pw = el('input'), msg = el('p', 'c-status');
    const go = el('button', 'c-btn small', edit ? '고치기' : '삭제하기');
    const text = el('textarea'), hide = hiddenCheck(n.hidden);
    if (n.hidden) text.placeholder = '비공개 글은 이곳에 다시 보여드리지 않아요. 내용을 새로 적어주세요.';
    text.maxLength = 100; text.value = n.text; text.setAttribute('aria-label', '고칠 내용');
    pw.type = 'password'; pw.maxLength = 30; pw.placeholder = '비밀번호'; pw.autocomplete = 'off';
    pw.setAttribute('aria-label', '비밀번호');
    msg.setAttribute('role', 'status');
    row.append(pw, go, button('취소', 'c-btn line small', () => f.remove()));
    if (edit) f.append(text, hide.label);
    f.append(row, msg);
    card.append(f);
    (edit ? text : pw).focus();
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const t = tidy(text.value);
      if (edit && !t) { msg.textContent = '내용을 적어주세요.'; return; }
      if (edit && blocked(t)) { msg.textContent = BLOCKED_MSG; return; }
      if (!pw.value) { msg.textContent = '글을 남길 때 정한 비밀번호를 적어주세요.'; pw.focus(); return; }
      go.disabled = true; msg.textContent = '';
      try {
        if (edit) {
          await b.editMine(n, t, hide.on, pw.value);
          card.replaceWith(guest({ ...n, text: hide.on ? '' : t, hidden: hide.on }, b));
          say('고쳤어요.', true);
        } else {
          await b.deleteMine(n, pw.value);
          card.remove();
          say('삭제했어요.', true);
        }
      } catch (err) {
        console.error(err);
        go.disabled = false;
        msg.textContent = err.code === 'permission-denied' ? '비밀번호가 맞지 않아요.' : '처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
      }
    });
  }
  return card;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const f = form.elements, btn = form.querySelector('[type=submit]');
  const name = f.nick.value.trim(), text = tidy(f.note.value), pw = f.pass.value, hidden = f.hidden.checked;
  if (!name || !text) { say('닉네임과 하고 싶은 말을 모두 적어주세요.'); (name ? f.note : f.nick).focus(); return; }
  if (blocked(name + ' ' + text)) { say(BLOCKED_MSG); return; }
  if (pw.length < 4) { say('비밀번호를 4자 이상 적어주세요. 나중에 수정하거나 삭제할 때 필요해요.'); f.pass.focus(); return; }
  const thanks = () => { form.reset(); say(hidden ? '고맙습니다! 비공개로 남겼어요. 내용은 라인 멤버만 볼 수 있어요.' : '고맙습니다! 방명록에 올라갔어요.', true); };
  if (f.website.value) { thanks(); return; }          /* 자동 광고 프로그램이 채우는 숨은 칸 */
  btn.disabled = true; say('남기는 중…');
  try {
    const b = await api();
    if (!b.ready) throw new Error('not configured');
    const { id, no } = await b.sendNote(name, text, mini, hidden, pw);
    thanks();
    const list = wall.querySelector('.list');
    if (list) {
      list.prepend(guest({ id, no, name, text: hidden ? '' : text, mini, hidden, createdAt: new Date() }, b));
      wall.querySelector('.list-msg').textContent = '';
      wall.scrollTop = 0;
    }
    notify(b);
  } catch (err) {
    console.error(err);
    say('남기지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  btn.disabled = false;
});

/* 라인에 '새 글' 메일. 협업 문의와 같은 메일함을 쓰고, 글 내용은 보내지 않음 */
async function notify(b) {
  const key = document.querySelector('#inquiryForm [name=access_key]');
  if (!key || !(await b.claimNotify())) return;
  fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({
      access_key: key.value,
      subject: '[라인 홈페이지] 방명록에 새 글이 올라왔어요',
      from_name: '라인교육연구소 홈페이지',
      message: '확인하고 관리하기: https://laain.kr/member.html\n(이 알림은 12시간에 한 번만 보냅니다)'
    })
  }).catch(() => {});
}

/* 방문객 수: 한 기기에서 하루 한 번만 셈. 실제 주소(laain.kr)에서만 올라감 */
async function showVisits() {
  try {
    const b = await api(), day = String(b.koreaDay());
    let seen = '';
    try { seen = localStorage.getItem('laain-visit'); } catch (e) { /* 저장을 막아둔 기기 */ }
    const add = /(^|\.)laain\.kr$/.test(location.hostname) && !navigator.webdriver && seen !== day;
    const v = await b.visits(add);
    if (add) try { localStorage.setItem('laain-visit', day); } catch (e) { /* 위와 같음 */ }
    const n = x => x.toLocaleString('ko-KR');
    document.getElementById('visits').replaceChildren('오늘 ', el('b', '', n(v.today)), ' | 누적 ', el('b', '', n(v.total)));
  } catch (e) { console.error(e); }      /* 실패하면 숫자만 안 보임 */
}
const later = window.requestIdleCallback || (f => setTimeout(f, 1500));
if (document.readyState === 'complete') later(showVisits);
else addEventListener('load', () => later(showVisits));

/* laain.kr/#hello (QR) 처럼 바로 찾아온 경우: 다 뜬 뒤에 그 자리로 한 번 더 맞춤 */
function landOnHash() {
  const t = /^#[\w-]+$/.test(location.hash) && document.querySelector(location.hash);
  if (t) t.scrollIntoView({ behavior: 'instant' });
}
if (document.readyState === 'complete') landOnHash();
else addEventListener('load', landOnHash);
