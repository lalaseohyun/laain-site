/* 방명록 픽셀 캐릭터 6명 (직접 그린 그림). 글에는 번호(0~5)만 저장되니 순서는 바꾸지 마세요.
   글자 하나가 점 하나: H 머리 · S 얼굴 · K 눈 · C 볼 · M 입 · T 윗옷 · P 바지 · A 모자/소품 · B 띠 · . 빈칸
   검은 테두리는 자동으로 둘러집니다 */
const FACE = [
  '..HHSSSSSSSSHH..',
  '..HSSKSSSSKSSH..',
  '..SSSKSSSSKSSS..',
  '..SCCSSSSSSCCS..',
  '...SSSSMMSSSS...'
];
const BODY = [
  '....SSSSSSSS....',
  '....TTTTTTTT....',
  '...TTTTTTTTTT...',
  '...STTTTTTTTS...',
  '....PPPPPPPP....',
  '....PPP..PPP....'
];
const SKIN = { S: '#FFE0C2', K: '#3A3A38', C: '#FFB3A0', M: '#C4583F' };
const make = (name, top, face, body, colors) => ({ name, rows: [...top, ...face, ...body], colors: { ...SKIN, ...colors } });

export const MINIS = [
  make('짧은 머리', [
    '................',
    '......HH.HH.....',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    '..HHHHSHHSHHHH..'
  ], FACE, BODY, { H: '#5B4636', T: '#FDCE0F', P: '#4F6D8F' }),
  make('단발머리', [
    '................',
    '................',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    '.HHHHHHHHHHHHHH.'
  ], [
    '.HHHSSSSSSSSHHH.',
    '.HHSSKSSSSKSSHH.',
    '.HHSSKSSSSKSSHH.',
    '.HHCCSSSSSSCCHH.',
    '.HHHSSSMMSSSHHH.'
  ], BODY, { H: '#2F2B2A', T: '#E9806E', P: '#6B6B66' }),
  make('밀짚모자', [
    '................',
    '.....AAAAAA.....',
    '....AAAAAAAA....',
    '....BBBBBBBB....',
    'AAAAAAAAAAAAAAAA',
    '.AAAAAAAAAAAAAA.'
  ], FACE, BODY, { H: '#6E5138', A: '#F0C865', B: '#C4583F', T: '#7FA86B', P: '#5B4636' }),
  make('양갈래', [
    '................',
    '................',
    '....HHHHHHHH....',
    '...HHHHHHHHHH...',
    '..HHHHHHHHHHHH..',
    'BBHHHHHSSHHHHHBB'
  ], [
    'HHHSSSSSSSSSSHHH',
    'HHSSSKSSSSKSSSHH',
    'HHSSSKSSSSKSSSHH',
    'HHSCCSSSSSSCCSHH',
    '.H.SSSSMMSSSS.H.'
  ], BODY, { H: '#8A5A3C', B: '#FDCE0F', T: '#8FB8D9', P: '#E9806E' }),
  make('뽀글머리', [
    '....HH.HH.HH....',
    '...HHHHHHHHHH...',
    '.HHHHHHHHHHHHHH.',
    '.HHHHHHHHHHHHHH.',
    'HHHHHHHHHHHHHHHH',
    '.HHHHHHHHHHHHHH.'
  ], [
    'HHHHSSSSSSSSHHHH',
    '.HHSSKSSSSKSSHH.',
    'HHSSSKSSSSKSSSHH',
    '..SCCSSSSSSCCS..',
    '...SSSSMMSSSS...'
  ], BODY, { H: '#B9B4AB', T: '#B58BC2', P: '#7A5C86' }),
  make('털모자', [
    '......AAAA......',
    '......AAAA......',
    '....BBBBBBBB....',
    '...BBBBBBBBBB...',
    '..BBBBBBBBBBBB..',
    '..AAAAAAAAAAAA..'
  ], FACE, BODY, { H: '#3F3530', A: '#F4F3EE', B: '#4E8C86', T: '#F0A04B', P: '#3F4A5A' })
];

const NS = 'http://www.w3.org/2000/svg';
/* 픽셀 하트: # 테두리 · x 속 (색은 community.css 의 .gb-heart) */
const HEART = ['.##...##.', '#xx#.#xx#', '#xxx#xxx#', '#xxxxxxx#', '.#xxxxx#.', '..#xxx#..', '...#x#...', '....#....'];
export function heartSvg() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 9 8');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  for (const c of 'x#') {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('class', c === 'x' ? 'in' : 'line');
    p.setAttribute('d', HEART.flatMap((r, y) => [...r].map((v, x) => v === c ? `M${x} ${y}h1v1h-1z` : '')).join(''));
    svg.append(p);
  }
  return svg;
}
export function miniSvg(i) {
  const m = MINIS[i] || MINIS[0], paths = {};
  const at = (x, y) => { const c = (m.rows[y] || '')[x]; return c && c !== '.' ? c : ''; };
  for (let y = -1; y <= m.rows.length; y++) for (let x = -1; x <= 16; x++) {
    const c = m.colors[at(x, y)] || ((at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) && '#3A3A38');
    if (c) paths[c] = (paths[c] || '') + `M${x + 1} ${y + 1}h1v1h-1z`;
  }
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 18 ${m.rows.length + 2}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', m.name + ' 캐릭터');
  for (const c in paths) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('fill', c); p.setAttribute('d', paths[c]);
    svg.append(p);
  }
  return svg;
}
