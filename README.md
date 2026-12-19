# 어르신 지원금 쉽게 찾기

큰 글씨·쉬운 말·음성 읽기로 질문 4개에 답하면, 신청해 볼 수 있는 지원금과 신청처·전화·준비물을 알려 주는 한국어 전용 정적 PWA입니다.

- 라이브: https://jjoljjol.github.io/senior-benefit-finder/
- 브랜드: AIorSI
- 언어: 한국어
- 처리 방식: 서버 없음, 정적 GitHub Pages, 모든 계산은 브라우저 안에서만 처리
- 데이터 기준일: 2026-12-19

## 기능

| 기능 | 내용 |
|---|---|
| 질문 4개 | ① 태어난 해(만 나이 자동 계산, 1990년대생 포함) ② 시·도 → 시·군·구 ③ 수급·기초연금(단일 선택) ④ 함께 사는 사람·집 종류 |
| 지원금 매칭 | 공식 출처를 확인한 지원금 25건(전국 20건, 지자체 5건)을 나이·지역·수급·가구·주거 조건으로 골라 줌 |
| 65세 미만 안내 | 만 65세 미만이면 “어르신 지원금 대상이 아닐 수 있어요”와 함께 지금 나이에 해당될 수 있는 다른 제도를 보여 줌 |
| 결과 카드 | 쉬운 말 이름, 가장 큰 글씨의 지원 내용, 대상 조건, 전화 버튼(`tel:`), 준비물·신청 방법·신청 기간·주의·공식 출처(펼쳐 보기), 확인일 |
| ‘잘 모르겠어요’ | 수급 여부를 모르면 소득 조건이 있는 제도도 함께 보여 주고 ‘확인 필요’로 표시 |
| 지금 할 수 있는 일 | 전화 상담(129·1566-0313·1355·1577-1000), 준비물 챙기기, 주민센터 방문 3단계 |
| 자녀 공유 | ‘카톡 요약 복사’, `navigator.share`(지원 기기), 공유 링크 복사(수급 여부 `i=` 미포함), 공유 링크로 확인 필요 결과 열기 |
| 접근성 | 글자 크기 3단계(보통 20px·크게 23px·아주 크게 26px), 고대비, 터치 영역 56px 이상, TTS 읽기/멈춤(`speechSynthesis`, ko-KR) |
| 저장 | 글자 크기 설정과 마지막 답만 `localStorage`에 저장. 자동 복원하지 않고 ‘지난 답 불러오기’·‘저장된 답 지우기’ 버튼 제공. 가입·로그인 없음 |
| PWA | `manifest.webmanifest`, 서비스 워커 오프라인 캐시 |
| 광고 자리 | 숨김 광고 자리 2개만 유지. AdSense 메타·스크립트 없음 |

## 데이터

지원금은 `data/` 아래 JSON 4개에 나누어 담았고, 앱이 시작할 때 모두 불러와 합칩니다.

- `data/benefits-1.json` — 기초연금, 노인일자리, 장기요양, 틀니, 임플란트, 무릎인공관절, 개안수술
- `data/benefits-2.json` — 에너지바우처, 에너지효율개선, 노인맞춤돌봄, 응급안전안심, 치매검진, 건강보험료 경감, 기초생활보장
- `data/benefits-3.json` — 긴급복지, 재난적의료비, 교통비 감면, 문화활동, 폐렴구균, 인플루엔자
- `data/benefits-local.json` — 안산시 장수수당, 수원시 효도수당, 서초구 어르신 대중교통비, 영등포구 장수축하금, 장수군 효도수당
- `data/regions.json` — 행정안전부 주민등록 인구통계 기준 시·도 16개, 시·군·구 230개(2026년 전남광주통합특별시, 인천 제물포구·영종구·서해구·검단구 반영)

각 항목은 `id, name, category, summary, conditionText, content{amountText, detail}, howToApply, applyTo, phone, documents[], period, notes, sourceLabel, sourceUrl, checkedAt, targets{minAge, income, households, housing, region}` 형식을 갖습니다. 공식 출처(`sourceUrl`)와 확인일(`checkedAt`)이 없으면 검증 스크립트가 실패합니다.

```bash
node scripts/validate-data.js   # 데이터 검증 (출처·확인일·스키마·지역 코드)
```

## 실행

빌드가 없습니다. 정적 서버로 엽니다.

```bash
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080/ 열기
```

## 테스트

```bash
node --test
```

- `finder-core.test.js` — 만 나이, 답 검증, 지역 코드, 공유 URL 왕복, 카톡 요약·TTS 문구
- `finder-match.test.js` — 65세 미만, 60~64세, 비수급·‘모르겠어요’, 수급 유형, 지역·가구·주거 필터
- `data.test.js` — 데이터 25건·필수 항목 존재, 출처/확인일 누락 시 실패, 지역 코드 검증
- `app-core.test.js` — 브랜드·타이틀·standalone

CI(`.github/workflows/test.yml`)는 데이터 검증과 `node --test`, `gitleaks`를 실행합니다.

## 파일 구조

```
index.html            질문 마법사·결과·FAQ·출처 안내
styles.css            큰 글씨·고대비·큰 터치 스타일
finder-core.js        DOM 없는 순수 로직(만 나이·기간 판정·매칭·요약·공유 URL)
app-core.js           브랜드·타이틀 유틸
app.js                화면 조작(TTS, 글자 크기, 결과 카드, 공유)
app-render.js         결과 카드·결과 목록 렌더링
app-share.js          클립보드 복사·네이티브 공유
scripts/validate-data.js  데이터 검증 스크립트
data/*.json           지원금·지역 데이터
sw.js, manifest.webmanifest  PWA·오프라인 캐시
privacy.html, terms.html     개인정보처리방침·이용약관
```

## 범위와 한계

- 자격을 최종 판정하지 않습니다. 결과는 “신청해 볼 수 있는” 지원금 안내이며, 최종 자격·금액은 주민센터·기관에서 확인해야 합니다.
- 개인정보를 입력받거나 전송하지 않고, 로그인·신청 대행 기능이 없습니다.
- 지자체 사업은 5곳(안산시·수원시·서초구·영등포구·장수군)만 담았습니다. 전 지자체 사업을 망라하지 않습니다.
- 지원금별 SEO 상세 페이지(`/benefit/<id>.html`)는 이번 MVP 범위에서 만들지 않았습니다.
- TTS는 기기·브라우저의 음성 합성 기능을 사용하며, 지원하지 않는 브라우저에서는 버튼을 숨깁니다.

## 개인정보 · 약관

- 개인정보처리방침: [privacy.html](./privacy.html)
- 이용약관: [terms.html](./terms.html)

## 라이선스

MIT · [LICENSE](./LICENSE)
