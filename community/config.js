/* =============================================================
   라인 시시콜콜 · 라인에게 한 마디 설정
   -------------------------------------------------------------
   ▶ firebaseConfig : Firebase 콘솔 > 프로젝트 설정 > 내 앱 에 나오는 값
     (공개되어도 되는 값입니다. 권한은 firestore.rules 가 지킵니다)
   ▶ 비밀번호는 여기에 절대 적지 않습니다. Firebase 콘솔에만 있습니다.
   ▶ admin: true 인 사람만 방명록 글을 수정·삭제합니다 (비공개 글 보기는 멤버 모두)
   ▶ 멤버나 관리자를 바꾸면 firestore.rules 의 명단도 똑같이 바꿔야 합니다.
   ============================================================= */
export const firebaseConfig = {
  apiKey: 'AIzaSyAfxQBfM25Lyr3AshtsuGqqFm4795qaIFg',
  authDomain: 'laain-home.firebaseapp.com',
  projectId: 'laain-home',
  appId: '1:138791166846:web:e1eb5c6aceb06204b9492f'
};

export const MEMBERS = [
  { name: '라라', email: 'ceo@laain.kr', photo: 'assets/avatar-ra.jpg', admin: true },
  { name: '애니', email: 'mic@laain.kr', photo: 'assets/avatar-kim.jpg' },
  { name: '으나', email: 'art@laain.kr', photo: 'assets/avatar-park.jpg' },
  { name: '쩌닝', email: 'jin@laain.kr', photo: 'assets/avatar-lee.jpg' }
];
