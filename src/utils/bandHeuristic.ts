// /api/analyze-band 서버가 없을 때 쓰는 대체 분석기.
// 아티스트 이름으로 결정적인(항상 같은) 무대 캐릭터 조합을 만들어 곡마다 다른 밴드가 서도록 합니다.
import {
  BandGender,
  BandHairStyle,
  BandHatType,
  BandMemberVisual,
  DEFAULT_BAND_MEMBERS,
} from '../types/metaverse';

const HAIR = ['#18181b', '#292524', '#3f2a1d', '#5b3a29', '#a16207', '#d6d3d1', '#7c2d12', '#1e3a8a'];
const SHIRTS = ['#374151', '#93a8dc', '#786c2b', '#1f2937', '#9f1239', '#f1f5f9', '#0f766e', '#c2410c', '#6d28d9', '#d9c7a1'];
const PANTS = ['#1e293b', '#111827', '#475569', '#c0848a', '#3f3f46', '#57534e', '#1e3a8a'];
const SKINS = ['#f4cbb2', '#e5b899', '#c9936e'];
const STYLES: BandHairStyle[] = ['short', 'medium', 'long', 'bob', 'curly'];
const HATS: BandHatType[] = ['none', 'none', 'none', 'beanie', 'cap', 'bucket'];
const GENDERS: BandGender[] = ['male', 'female', 'neutral'];

// 잘 알려진 아티스트의 무대 인원 (1 = 솔로). 이름은 공백 없이 소문자로 비교해요.
const KNOWN_LINEUPS: Record<string, number> = {
  // 솔로
  데이먼스이어: 1, damonsyear: 1, 이진아: 1, 한로로: 1, 백예린: 1, 카더가든: 1, 김사월: 1, 이고도: 1, 우효: 1,
  선우정아: 1, 적재: 1, 볼빨간사춘기: 1, '10cm': 1, 십센치: 1, 프롬: 1, 스텔라장: 1, 최유리: 1, 권진아: 1,
  짙은: 1, 신지훈: 1, 김뜻돌: 1, 이영훈: 1, 정승환: 1, 아이유: 1, iu: 1, 정밀아: 1, 이랑: 1,
  죠지: 1, george: 1, 주예인: 1, 윤마치: 1, dean: 1, 크러쉬: 1, 장범준: 1, 정준일: 1, 이적: 1,
  // 듀오
  가을방학: 2, 옥상달빛: 2, 랄라스윗: 2, 멜로망스: 2, 어쿠스틱콜라보: 2, 스웨덴세탁소: 2, 바닐라어쿠스틱: 2,
  // 트리오
  윤석철트리오: 3, 새소년: 3, wavetoearth: 3, 웨이브투어스: 3, 쏜애플: 3, 혁오: 4,
  // 밴드
  빈스프라우트: 4, 검정치마: 4, 브로콜리너마저: 4, 잔나비: 4, 실리카겔: 4, 터치드: 4, 데이식스: 4, day6: 4, 너드커넥션: 4,
  소란: 4, 국카스텐: 4, 장기하와얼굴들: 4, 몽니: 4, 루시: 4, 오월오일: 4, 유다빈밴드: 4, 리도어: 4,
  더발룬티어스: 4, 아도이: 4, adoy: 4, 설: 4, 술탄오브더디스코: 4, 노브레인: 4,
  크라잉넛: 4, '9와숫자들': 4, 언니네이발관: 4, 몽키즈: 4, 페퍼톤스: 2, 넬: 4, nell: 4, 체리필터: 4,
};

function normName(name: string) {
  return name.toLowerCase().replace(/[\s'’.\-_]/g, '');
}

/** 이름으로 무대 인원을 추측. 모르면 솔로(1)로 보여요. 신청할 때 직접 바꿀 수 있어요. */
export function guessLineup(artist: string): number {
  const name = artist.trim();
  if (!name) return 1;
  const key = normName(name);
  const known = KNOWN_LINEUPS[key] ?? Object.entries(KNOWN_LINEUPS).find(([k]) => normName(k) === key)?.[1];
  if (known) return known;
  if (/트리오|trio/i.test(name)) return 3;
  if (/듀오|duo/i.test(name)) return 2;
  if (/밴드|band|밴|크루|^the\s|\s(and|&)\s|와\s?[가-힣]+들$|\b(boys|girls|brothers|sisters)\b/i.test(name)) return 4;
  return 1;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function guessBandFromArtist(artist: string): {
  activeCount: number;
  members: BandMemberVisual[];
} {
  const name = artist.trim();
  if (!name) return { activeCount: 4, members: DEFAULT_BAND_MEMBERS };
  const rand = rng(hashString(name));
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];

  const activeCount = guessLineup(name);

  const members = DEFAULT_BAND_MEMBERS.map((def) => {
    const gender = pick(GENDERS);
    const hairStyle =
      gender === 'female' ? pick(['long', 'bob', 'medium', 'curly'] as BandHairStyle[]) : pick(STYLES);
    return {
      role: def.role,
      gender,
      hairColor: pick(HAIR),
      hairStyle,
      hasGlasses: rand() < 0.3,
      shirtColor: pick(SHIRTS),
      pantsColor: pick(PANTS),
      hatType: pick(HATS),
      skinColor: pick(SKINS),
    } satisfies BandMemberVisual;
  });

  return { activeCount, members };
}
