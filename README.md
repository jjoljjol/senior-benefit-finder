# 어르신 지원금 쉽게 찾기

큰 글씨·쉬운 말·음성 읽기로 3~4개 질문에 답하면 받아 볼 수 있는 지원금과 신청 방법을 알려 주는 정적 PWA입니다.

- 라이브: https://jjoljjol.github.io/senior-benefit-finder/
- 브랜드: AIorSI
- 언어: 한국어
- 처리 방식: 서버 없음, 정적 GitHub Pages, 데이터는 브라우저 안에서만 처리

## 기능 (설계 기준)

| 기능 | 내용 |
|---|---|
| 쉬운 질문 | 나이·지역·수급·생활 모습 4문항 |
| 지원금 안내 | 공식 출처가 확인된 지원금 카드 |
| 접근성 | 글자 크기 3단계, 고대비, 큰 터치, TTS |
| 가족 공유 | 카톡용 요약 복사와 공유 URL |

> 이 저장소는 Phase 0 공통 스캐폴딩 상태입니다. 앱 기능은 Phase 1에서 구현합니다.

## 실행

빌드가 필요 없습니다. 정적 서버로 엽니다.

```bash
python3 -m http.server 8080
# 브라우저에서 http://localhost:8080/ 열기
```

## 테스트

```bash
node --test
```

## 개인정보 · 약관

- 개인정보처리방침: [privacy.html](./privacy.html)
- 이용약관: [terms.html](./terms.html)

모든 처리는 브라우저 안에서 이루어지며 파일·위치·입력값을 서버로 보내지 않습니다.

## 라이선스

MIT · [LICENSE](./LICENSE)
