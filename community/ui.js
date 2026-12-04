/* 글 카드 모양 (메인 페이지와 멤버 페이지가 함께 씀). 내용은 항상 글자로만 넣습니다 */
import { MEMBERS } from './config.js';
import { miniSvg } from './mini.js';

export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
export function timeAgo(d) {
  const s = (Date.now() - d) / 1000;
  if (s < 60) return '방금 전';
  if (s < 3600) return Math.floor(s / 60) + '분 전';
  if (s < 86400) return Math.floor(s / 3600) + '시간 전';
  if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전';
  return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.';
}
export function button(text, cls, onClick) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', () => onClick(b));
  return b;
}
/* 시시콜콜 글 하나: 프로필 사진 · 닉네임 · 시간 / 내용 / 큰 사진 */
export function postCard(p, ...actions) {
  const card = el('article', 'post');
  const head = el('div', 'post-head');
  const m = MEMBERS.find(x => x.name === p.author);
  if (m) {
    const av = el('img', 'avatar');
    av.src = m.photo; av.alt = '';
    head.append(av);
  }
  const who = el('div', 'post-who');
  who.append(el('b', '', p.author), el('time', '', timeAgo(p.createdAt)));
  head.append(who);
  head.append(...actions);
  const text = el('p', 'post-text', p.text);
  card.append(head, text);
  if (p.photo && p.photo.startsWith('data:image/')) {
    const img = el('img', 'post-photo');
    img.src = p.photo; img.alt = p.author + '님이 올린 사진';
    card.append(img);
  }
  return card;
}
/* 글이 길면 몇 줄만 보이고 '더 보기': 시시콜콜 5줄, 방명록 4줄 (화면에 붙인 뒤에 불러야 함).
   방명록은 딱 한 줄만 넘칠 때는 접지 않음 */
export function clamp(card) {
  const t = card.querySelector('.post-text,.gb-text'), spare = t.matches('.gb-text') ? parseFloat(getComputedStyle(t).lineHeight) : 0;
  t.classList.add('clamp');
  if (t.scrollHeight <= t.clientHeight + spare + 2) { t.classList.remove('clamp'); return; }
  t.after(button('더 보기', 'text-btn', b => { t.classList.remove('clamp'); b.remove(); }));
}
export const tidy = t => t.trim().replace(/\s*\n\s*/g, '\n');
/* 광고 글 막기: 인터넷 주소나 휴대폰번호가 있으면 안 받음 (firestore.rules 의 clean 과 같은 기준) */
export const blocked = t => /https?:|www[.]|[.](com|net|org|kr|io|me|gg|ly|xyz|top|shop|site|info|biz|co|cc|tv|vip|link|click|app|store|online|club)([^a-z]|$)|01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}/.test(t.toLowerCase());
export const BLOCKED_MSG = '광고 글을 막기 위해 인터넷 주소와 전화번호는 남길 수 없어요.';
export function hiddenCheck(on) {
  const l = el('label', 'gb-hide'), c = el('input');
  c.type = 'checkbox'; c.checked = !!on;
  l.append(c, ' 비공개');
  return { label: l, get on() { return c.checked; } };
}
/* 방명록 글 하나: 번호 · 닉네임 · 날짜 띠 / 캐릭터 + 내용 */
export function guestCard(n, ...actions) {
  const p = x => String(x).padStart(2, '0'), d = n.createdAt;
  const c = el('article', 'gb-entry'), bar = el('div', 'gb-bar'), body = el('div', 'gb-body'), pic = el('div', 'gb-pic');
  bar.append(
    el('span', 'gb-no', 'No.' + n.no), el('b', '', n.name),
    el('time', '', `(${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())})`));
  pic.append(miniSvg(n.mini));
  const locked = n.hidden && !n.text;
  if (n.hidden) bar.append(el('span', 'gb-lock', '비공개'));
  const say = el('div', 'gb-say');
  say.append(el('p', locked ? 'gb-text locked' : 'gb-text', locked ? '비공개 글입니다.' : n.text));
  body.append(pic, say);
  c.append(bar, body);
  if (actions.length) {
    const row = el('div', 'gb-actions');
    row.append(...actions);
    c.append(row);
  }
  return c;
}
/* 목록 + '더 보기' 버튼 공통 처리 */
export function pager({ box, load, size, render, empty }) {
  let next = null, busy = false;
  const list = el('div', 'list'), more = button('더 보기', 'more-btn', () => go()), msg = el('p', 'list-msg');
  more.hidden = true;
  box.replaceChildren(list, msg, more);
  async function go() {
    if (busy) return;
    busy = true; more.disabled = true; msg.textContent = list.children.length ? '' : '불러오는 중…';
    try {
      const r = await load(size, next);
      next = r.next;
      r.items.forEach(x => render(x, list));
      msg.textContent = list.children.length ? '' : empty;
      more.hidden = !next;
    } catch (e) {
      console.error(e);
      msg.textContent = '지금은 불러올 수 없어요. 잠시 후 다시 시도해 주세요.';
      more.hidden = false;
    }
    busy = false; more.disabled = false;
  }
  return go();
}
