# 인디 사운드 클럽 (Indie Sound Club)

3D 인디 라이브 클럽 메타버스. 캐릭터로 클럽에 입장해 신청곡을 올리고, 추천을 받고, 채팅하고, 바에서 한잔할 수 있어요.
신청곡의 아티스트에 맞춰 무대 위 밴드(보컬·기타·베이스·드럼) 캐릭터가 바뀝니다.

## 실행

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ 에 정적 파일 생성
```

## 두 가지 모드

| 모드 | 조건 | 설명 |
| --- | --- | --- |
| 데모 모드 | `firebase-applet-config.json` 의 `apiKey` 가 비어 있음 (기본값) | Firebase 없이 동작. Claude 미리보기 안에서는 공유 DB + 실시간 접속자 기능으로 링크를 연 사람들이 같은 클럽에 들어오고, 로컬에서는 같은 브라우저의 탭끼리 동기화돼요. 기본 관객이나 미리 넣은 곡은 없어요. |
| 실서비스 모드 | `firebase-applet-config.json` 에 실제 Firebase 웹 앱 설정을 넣음 | 닉네임 입력 + Firebase **익명 로그인**(Authentication에서 Anonymous 사용 설정 필요) + Firestore 실시간 동기화. |

환경 변수로 강제할 수도 있어요: `VITE_FIREBASE_MODE=mock npm run dev` / `VITE_FIREBASE_MODE=real npm run build`.

### 실서비스 모드 준비
1. Firebase 콘솔에서 웹 앱을 만들고 설정값을 `firebase-applet-config.json` 에 붙여 넣기 (`firestoreDatabaseId` 는 기본 DB면 `(default)`).
2. Authentication → 익명(Anonymous) 로그인 사용 설정.
3. Firestore 보안 규칙 배포. 앱은 `rooms/{roomId}`, `rooms/{roomId}/avatars/{uid}`, `rooms/{roomId}/queue/{trackId}`, `rooms/{roomId}/messages/{msgId}` 를 사용하고, 필드 검증은 `src/types/metaverse.ts` 의 `SCHEMA_LIMITS` 와 맞춰져 있어요. (원본 `firebase-blueprint.json` / `firestore.rules` 를 그대로 쓰면 됩니다.)
4. (선택) `/api/analyze-band` 서버 엔드포인트: `{ artist, title, thumbnailUrl }` 를 받아 `{ foundImageUrl, activeCount, members[4] }` 를 돌려주면 그 결과로 밴드 캐릭터를 만들어요. 없으면 아티스트 이름 기반 대체 분석기(`src/utils/bandHeuristic.ts`)를 씁니다.

## 조작
- W A S D / 방향키: 이동·회전, Q E: 옆걸음
- 바닥 클릭: 그 위치로 걸어가기 / 바 카운터 클릭: 바로 가서 한잔
- 드래그: 둘러보기, 휠: 줌, V: 1인칭·3인칭, H: 하단 컨트롤 숨기기

## 음악 재생
- YouTube 영상 링크(`youtu.be/…`, `watch?v=…`)는 화면에 보이지 않는 클럽 스피커로 소리만 재생되고, 곡이 끝나면 다음 곡으로 넘어가요.
- Spotify·SoundCloud 는 작은 임베드 플레이어, 멜론은 원곡 링크로 안내해요. 멜론 곡은 같은 곡 유튜브 링크를 함께 넣으면 스피커로 재생돼요.

## 파일 구성 (업로드 원본 + 새로 만든 파일)
- 원본: `src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/firebase.ts`, `src/types/metaverse.ts`, `src/utils/musicPlatforms.ts`
  - `musicPlatforms.ts` 만 살짝 수정: 분석 서버가 없을 때 기본 밴드 대신 아티스트 기반 밴드를 쓰도록.
- 새로 만듦:
  - `src/components/ClubScene.tsx` + `scene/` (공연장, 밴드, 관객 캐릭터, 전광판) — react-three-fiber
  - `src/components/SongRequestDrawer.tsx`, `ChatDrawer.tsx`, `CharacterModal.tsx`, `MusicPlayerEmbed.tsx`, `ErrorBoundary.tsx`
  - `src/mock/` 데모 모드용 Firebase 대체 모듈 + 시드 데이터
  - `src/utils/bandHeuristic.ts`, 설정 파일들

## 2차 변경
- 로그인 없이 닉네임으로 입장, 접속자 수 표시
- 한 곡당 30초 재생 후 다음 곡 (신청 시 '하이라이트 시작' 1:20 처럼 지정 가능), '지금 재생' / 일시정지 / 스킵 버튼 제거
- 짠하기(옆 사람 2.8m 이내), 박수, 1인칭 '리듬' 시 화면 위아래 흔들림
- '앉기' 누르면 가까운 빈 의자로 걸어가 앉기, 의자 클릭으로도 앉기
- 말풍선 6초
- 선착순 방(바 라운지·딥 인디)은 내 노래 홍보 무대: 홍보 한마디가 전광판에 표시, 1인당 대기곡 1개
- 블록 캐릭터 + 밝은 공연장 스타일


## 4차 변경 (동시 접속 · 에어팟 · TOP 리스트)

- GitHub Pages 처럼 서버가 없는 곳에서도 같은 링크로 들어온 사람들이 한 클럽에 보여요.
  계정이 필요 없는 공개 실시간 서버(MQTT, broker.emqx.io → 안 되면 broker.hivemq.com)를 써요.
  공개 서버라서 중요한 정보는 올리지 마세요. 주소 뒤에 `?solo` 를 붙이면 혼자 모드로 들어가요.
- 캐릭터를 둥근 스타일로 바꾸고, 클럽에 벽돌 벽·포스터·네온·화분·스피커·미러볼·러그·굿즈 테이블을 놓았어요.
- 앉기·박수·짠을 빼고 리듬 / 에어팟 끼기 / 에어팟 나눠끼기 를 넣었어요.
  - 에어팟 끼기: 클럽 스피커 대신 나만 들어요. TOP 리스트에서 고르거나 유튜브 링크를 붙여넣어요.
  - 에어팟 나눠끼기: 가까이 있는 사람에게 한쪽을 건네면, 상대가 수락했을 때 같은 곡을 같은 지점부터 같이 들어요.
    받은 사람은 그 곡을 TOP 리스트에 추천할 수 있어요.
- 입장하면 TOP 리스트가 떠요. 지금까지 올라온 곡 전부가 추천 많은 순으로 정렬되고,
  클럽 스피커는 이 순위대로 30초씩 틀어요. "지금 있는 사람들 곡" 으로 걸러 볼 수도 있어요.
