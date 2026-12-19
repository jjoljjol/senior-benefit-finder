import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  REFERENCE_YEAR,
  INCOME_OPTIONS,
  HOUSEHOLD_OPTIONS,
  HOUSING_OPTIONS,
  getReferenceYear,
  getReferenceDate,
  getBirthYearRange,
  parseBirthYear,
  parseBirthMonth,
  calculateAge,
  normalizeAnswers,
  normalizeIncomeStatuses,
  optionLabel,
  listProvinces,
  listDistricts,
  isValidRegion,
  formatRegionLabel,
  evaluatePeriod,
  telHref,
  matchBenefits,
  buildShareQuery,
  buildShareUrl,
  parseShareQuery,
  buildResultHeadline,
  buildFamilySummary,
  buildResultSpeech,
  buildQuestionSpeech,
  QUESTION_SPEECH,
} from './finder-core.js';
import { loadBenefits, loadRegions } from './scripts/validate-data.js';

const benefits = loadBenefits();
const regions = loadRegions();
const REF = '2026-12-19';

function answers(overrides = {}) {
  return {
    birthYear: 1948,
    birthMonth: 1,
    province: '서울특별시',
    district: '종로구',
    incomeStatuses: ['basic'],
    household: 'alone',
    housing: 'own',
    ...overrides,
  };
}

test('parseBirthYear accepts valid years and uses the current year dynamically', () => {
  assert.equal(parseBirthYear('1990', new Date(2026, 11, 19)), 1990);
  assert.equal(parseBirthYear(1961), 1961);
  assert.equal(parseBirthYear('', new Date(2026, 11, 19)), null);
  assert.equal(parseBirthYear('abc'), null);
  assert.equal(parseBirthYear('1948.5'), null);
  assert.equal(parseBirthYear(1899), null);
  assert.equal(parseBirthYear(2026, new Date(2026, 11, 19)), 2026);
  assert.equal(parseBirthYear(2027, new Date(2026, 11, 19)), null);
  assert.equal(parseBirthYear(2027, new Date(2027, 0, 1)), 2027);
  assert.equal(parseBirthYear(REFERENCE_YEAR + 1), null);
});

test('reference year/date and birth-year UI range follow today dynamically', () => {
  assert.equal(getReferenceYear('2026-12-31'), 2026);
  assert.equal(getReferenceYear('2027-01-01'), 2027);
  assert.equal(getReferenceDate('2027-01-01'), '2027-01-01');
  assert.deepEqual(getBirthYearRange('2027-05-05'), { min: 1917, max: 2027 });
  assert.deepEqual(getBirthYearRange('2026-12-19'), { min: 1916, max: 2026 });
});

test('calculateAge is conservative without birth month and exact with birth month', () => {
  // 출생 월을 모르면 현재연도 - 출생연도 - 1 (보수적)
  assert.equal(calculateAge(1961, { referenceDate: REF }), 64);
  assert.equal(calculateAge(1948, { referenceDate: REF }), 77);
  assert.equal(calculateAge(1990, { referenceDate: REF }), 35);
  assert.throws(() => calculateAge('abc'), RangeError);

  // 생일(출생 월) 전/후
  assert.equal(calculateAge(1961, { referenceDate: '2026-06-15', birthMonth: 7 }), 64, '생일 전');
  assert.equal(calculateAge(1961, { referenceDate: '2026-07-15', birthMonth: 7 }), 65, '생일 달');
  assert.equal(calculateAge(1961, { referenceDate: '2026-08-15', birthMonth: 7 }), 65, '생일 후');
  assert.equal(calculateAge(1961, { referenceDate: '2026-12-19', birthMonth: 1 }), 65);
  assert.throws(() => calculateAge(1961, { referenceDate: REF, birthMonth: 13 }), RangeError);

  // 연도 경계
  assert.equal(calculateAge(1961, { referenceDate: '2026-12-31', birthMonth: 1 }), 65);
  assert.equal(calculateAge(1961, { referenceDate: '2027-01-01', birthMonth: 1 }), 66);
  assert.equal(calculateAge(1961, { referenceDate: '2026-12-31' }), 64);
  assert.equal(calculateAge(1961, { referenceDate: '2027-01-01' }), 65);
});

test('parseBirthMonth accepts 1-12 or empty and rejects invalid', () => {
  assert.equal(parseBirthMonth(''), null);
  assert.equal(parseBirthMonth('3'), 3);
  assert.equal(parseBirthMonth(12), 12);
  assert.equal(parseBirthMonth('13'), null);
  assert.equal(parseBirthMonth('abc'), null);
});

test('normalizeAnswers supports multiple income statuses and exclusive rules', () => {
  const normalized = normalizeAnswers(answers({ province: ' 서울특별시 ', birthYear: '1948', birthMonth: '5', incomeStatuses: ['nearPoor', 'pension'] }), { referenceDate: REF });
  assert.equal(normalized.birthYear, 1948);
  assert.equal(normalized.birthMonth, 5);
  assert.equal(normalized.province, '서울특별시');
  assert.deepEqual(normalized.incomeStatuses, ['nearPoor', 'pension']);
  assert.throws(() => normalizeAnswers(answers({ incomeStatuses: ['rich'] })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ incomeStatuses: [] })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ incomeStatuses: ['unknown', 'basic'] })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ incomeStatuses: ['none', 'basic'] })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ birthMonth: 13 })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ household: 'friend' })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ housing: 'boat' })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ district: '' })), RangeError);
  assert.deepEqual(normalizeAnswers(answers({ incomeStatuses: ['unknown'] })).incomeStatuses, ['unknown']);
  // 예전 단일 문자열 답도 배열로 정규화한다.
  assert.deepEqual(normalizeIncomeStatuses('unknown'), ['unknown']);
});

test('option labels exist for every value', () => {
  assert.equal(optionLabel(INCOME_OPTIONS, 'unknown'), '잘 모르겠어요');
  assert.equal(optionLabel(HOUSEHOLD_OPTIONS, 'alone'), '혼자 살아요');
  assert.equal(optionLabel(HOUSING_OPTIONS, 'rent'), '전세·월세');
  assert.equal(optionLabel(INCOME_OPTIONS, 'nope'), '');
});

test('region helpers use regions.json and include 2026 districts', () => {
  assert.equal(listProvinces(regions).length, 16);
  assert.ok(listProvinces(regions).includes('전남광주통합특별시'));
  assert.ok(listDistricts(regions, '인천광역시').includes('제물포구'));
  assert.ok(listDistricts(regions, '인천광역시').includes('영종구'));
  assert.ok(listDistricts(regions, '인천광역시').includes('검단구'));
  assert.ok(listDistricts(regions, '경기도').includes('안산시'));
  assert.ok(isValidRegion(regions, '서울특별시', '서초구'));
  assert.equal(isValidRegion(regions, '서울특별시', '안산시'), false);
  assert.equal(isValidRegion(regions, '없는시', '없는구'), false);
  assert.deepEqual(listDistricts(regions, '없는시'), []);
  assert.equal(formatRegionLabel('서울특별시', '종로구'), '서울특별시 종로구');
  assert.equal(formatRegionLabel('세종특별자치시', '세종특별자치시'), '세종특별자치시');
});

test('telHref keeps only digits', () => {
  assert.equal(telHref('1566-0313'), 'tel:15660313');
  assert.equal(telHref('129'), 'tel:129');
  assert.equal(telHref('070-7542-3714'), 'tel:07075423714');
  assert.equal(telHref(''), '');
});

test('share query drops income status (i=) and round-trips non-sensitive values', () => {
  const original = answers({ province: '전북특별자치도', district: '장수군', birthYear: 1934, birthMonth: 7, incomeStatuses: ['basic', 'pension'], household: 'other', housing: 'rent' });
  const query = buildShareQuery(original, { referenceDate: REF });
  assert.match(query, /^\?y=1934&m=7&p=/);
  assert.equal(query.includes('i='), false, '수급 정보는 공유 URL에 넣지 않는다');
  assert.equal(query.includes('basic'), false);
  assert.equal(query.includes('pension'), false);

  const parsed = parseShareQuery(query, regions, { referenceDate: REF });
  assert.equal(parsed.birthYear, 1934);
  assert.equal(parsed.birthMonth, 7);
  assert.equal(parsed.province, '전북특별자치도');
  assert.equal(parsed.district, '장수군');
  assert.equal(parsed.household, 'other');
  assert.equal(parsed.housing, 'rent');
  assert.deepEqual(parsed.incomeStatuses, ['unknown'], '공유 링크는 수급 여부를 모름으로 연다');

  const url = buildShareUrl(original, undefined, { referenceDate: REF });
  assert.ok(url.startsWith('https://jjoljjol.github.io/senior-benefit-finder/?y=1934&m=7&p='));
  assert.equal(parseShareQuery(url, regions, { referenceDate: REF }).district, '장수군');

  // 생년월을 모르면 m을 넣지 않는다.
  const noMonth = buildShareQuery(answers({ birthYear: 1948, birthMonth: null }), { referenceDate: REF });
  assert.equal(noMonth.includes('&m='), false);

  // 예전 링크에 남은 i= 값도 읽지 않는다.
  const legacy = parseShareQuery('?y=1948&p=%EC%84%9C%EC%9A%B8%ED%8A%B9%EB%B3%84%EC%8B%9C&d=%EC%A2%85%EB%A1%9C%EA%B5%AC&i=basic&l=alone&h=own', regions, { referenceDate: REF });
  assert.deepEqual(legacy.incomeStatuses, ['unknown']);

  assert.equal(parseShareQuery(''), null);
  assert.equal(parseShareQuery('?y=abc'), null);
  assert.equal(parseShareQuery(query.replace('m=7', 'm=13')), null);
  assert.equal(parseShareQuery(query.replace('p=%EC%A0%84%EB%B6%81%ED%8A%B9%EB%B3%84%EC%9E%90%EC%B9%98%EB%8F%84', 'p=%EC%97%86%EB%8A%94%EC%8B%9C'), regions, { referenceDate: REF }), null);
  assert.equal(parseShareQuery('?y=1948&p=%EC%84%9C%EC%9A%B8%ED%8A%B9%EB%B3%84%EC%8B%9C&d=%EC%95%88%EC%82%B0%EC%8B%9C&l=alone&h=own', regions, { referenceDate: REF }), null);
});

test('evaluatePeriod parses dates, flags expiring within 30 days, excludes expired and keeps raw on parse failure', () => {
  const expiring = evaluatePeriod('2026. 6. 15. ~ 2026. 12. 31.', REF);
  assert.equal(expiring.status, 'expiring');
  assert.equal(expiring.daysLeft, 12);
  assert.equal(expiring.startDate, '2026-06-15');
  assert.equal(expiring.endDate, '2026-12-31');

  const expired = evaluatePeriod('2026. 6. 15. ~ 2026. 12. 31.', '2027-01-01');
  assert.equal(expired.status, 'expired');

  const active = evaluatePeriod('2026년 10월 ~ 2027년 4월 30일 (연령별 시작일 다름)', REF);
  assert.equal(active.status, 'active');
  assert.equal(active.endDate, '2027-04-30');

  const unparseable = '2026. 3. 3. ~ 예산 소진 시 (냉방은 3. 27. 마감)';
  const unknown = evaluatePeriod(unparseable, REF);
  assert.equal(unknown.status, 'unknown');
  assert.equal(unknown.raw, unparseable);
  assert.equal(unknown.endDate, null);

  const always = evaluatePeriod('상시 신청', REF);
  assert.equal(always.status, 'unknown');
});

test('headline and summary use "확인해 볼 수 있는 제도" wording and flags', () => {
  const result = matchBenefits(answers({ province: '서울특별시', district: '서초구', incomeStatuses: ['none'] }), benefits, { referenceDate: REF });
  const summary = buildFamilySummary(result);
  assert.match(summary, /^\[어르신 지원금 쉽게 찾기\]/);
  assert.match(summary, /서울특별시 서초구 어르신\(만 78세\)께서 확인해 볼 수 있는 제도 \d+건이에요/);
  assert.equal(summary.includes('받아 보실 수 있는 지원금'), false);
  assert.match(summary, /기초연금 — 월 최대 34만 9,700원 \(신청 가능 여부 확인 필요\)/);
  assert.equal(result.matches.some((m) => m.program.id === 'basic-livelihood'), true);
  assert.equal(summary.includes('i='), false);
  assert.match(summary, /자세히 보기: https:\/\/jjoljjol\.github\.io\/senior-benefit-finder\/\?y=1948/);
  assert.match(summary, /최종 자격은 주민센터·기관에서 확인해 주세요/);
  assert.match(summary, new RegExp(`기준일 ${REF}`));
  assert.ok(summary.length < 1400, '카톡에 붙여 넣기 좋은 길이');
  assert.equal(summary.includes('i='), false);

  const headline = buildResultHeadline(result);
  assert.match(headline, /확인해 볼 수 있는 제도 \d+건이에요/);
  const basicResult = matchBenefits(answers({ incomeStatuses: ['basic'] }), benefits, { referenceDate: REF });
  assert.match(buildResultHeadline(basicResult), /이미 받고 계신 제도 1건 포함/);
});

test('summary and speech notice under-65 users and expiring period', () => {
  const result = matchBenefits(answers({ birthYear: 1990, birthMonth: 1, incomeStatuses: ['unknown'] }), benefits, { referenceDate: REF });
  assert.equal(result.underSenior, true);
  assert.equal(result.age, 36);
  const summary = buildFamilySummary(result);
  assert.match(summary, /만 65세 미만/);
  assert.match(summary, /어르신 지원금 대상이 아닐 수 있어요/);
  assert.match(summary, /확인이 필요한 제도/);
  assert.match(buildResultHeadline(result), /만 36세가 지금 나이에 확인해 볼 수 있는 제도/);
  const speech = buildResultSpeech(result);
  assert.match(speech, /만 36세/);
  assert.match(speech, /만 65세 미만/);
  assert.match(speech, /어르신 지원금 대상이 아닐 수 있어요/);
  assert.match(speech, /화면에서 확인/);

  const senior = matchBenefits(answers({ incomeStatuses: ['basic'] }), benefits, { referenceDate: REF });
  assert.match(buildFamilySummary(senior), /신청 기간이 곧 끝나는 제도가 있어요/);
  assert.match(buildResultSpeech(senior), /신청 기간 임박/);
});

test('question speech exists for all four questions and mentions multiple choice', () => {
  assert.equal(QUESTION_SPEECH.length, 4);
  for (let i = 0; i < 4; i += 1) {
    assert.match(buildQuestionSpeech(i), new RegExp(`^질문 ${i + 1}\\.`));
  }
  assert.match(buildQuestionSpeech(2), /모두 골라/);
  assert.equal(buildQuestionSpeech(9), '');
});

test('UI/static safeguards: detail render, AdSense removal, saved-answer buttons, SW network-first', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const privacy = readFileSync(new URL('./privacy.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const render = readFileSync(new URL('./app-render.js', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');

  // 질문 3 복수 선택(checkbox)
  for (const value of ['basic', 'nearPoor', 'pension', 'none', 'unknown']) {
    assert.ok(html.includes(`<input type="checkbox" name="income" value="${value}">`), value);
  }
  assert.equal(html.includes('type="radio" name="income"'), false);
  assert.ok(html.includes('해당되는 것을 모두 골라 주세요'));
  assert.ok(app.includes("input[name=\"income\"]:checked"));
  assert.ok(app.includes("input.value === 'unknown'"));

  // 생년월 입력·동적 연도 범위
  assert.ok(html.includes('id="birth-month"'));
  assert.ok(html.includes('태어난 달을 모르겠어요'));
  assert.ok(app.includes('getBirthYearRange()'));
  assert.equal(app.includes('UI_BIRTH_YEAR_MAX'), false);
  assert.equal(app.includes('2026년 기준'), false);

  // content.detail 렌더링 (textContent)
  assert.ok(render.includes('program.content.detail'));
  assert.ok(render.includes("el('p', 'card-detail', program.content.detail)"));
  assert.ok(render.includes('textContent'));
  assert.ok(render.includes('신청 기간 임박'));
  assert.ok(render.includes('tag-expiring'));
  assert.ok(render.includes('이미 받고 계신 제도'));
  assert.ok(render.includes('group-heading'));

  // AdSense 제거, 숨김 광고 자리 유지
  assert.equal(html.includes('google-adsense-account'), false);
  assert.equal(html.includes('adsbygoogle'), false);
  assert.equal(html.includes('pagead2.googlesyndication.com'), false);
  assert.ok(html.includes('class="ad-slot" hidden'));
  assert.ok(privacy.includes('어떤 광고·제3자 스크립트도 불러오지 않습니다'));
  assert.equal(privacy.includes('Google AdSense를 사용할 수 있습니다'), false);

  // 공유 안내·수급 여부 미포함
  assert.ok(html.includes('수급 여부는 담기지 않아요'));
  assert.ok(privacy.includes('수급 여부(기초생활수급·차상위·기초연금 수급 등)는 공유 링크에 담기지 않으며'));

  // 자동 복원 제거 + 명시적 버튼
  assert.equal(app.includes('fromQuery || restored'), false);
  assert.equal(app.includes('const initial = fromQuery'), false);
  assert.ok(app.includes('parseShareQuery(window.location.search, state.regions)'));
  assert.ok(html.includes('id="load-saved"'));
  assert.ok(html.includes('id="clear-saved"'));
  assert.ok(app.includes('loadSavedAnswers'));
  assert.ok(app.includes('clearSavedAnswers'));
  assert.ok(app.includes('지난 답은 자동으로 불러오지 않아요'));

  // SW network-first + 캐시 범프
  assert.ok(sw.includes("aiorsi-v0.2.3"));
  assert.equal(sw.includes('aiorsi-v0.2.2'), false);
  assert.equal(sw.includes('aiorsi-v0.2.1'), false);
  assert.ok(sw.includes('network-first'));
  assert.ok(sw.includes("cache: 'no-cache'"));
  assert.ok(sw.includes('await cache.match(req)'));
  assert.equal(sw.includes('caches.match(req).then'), false);
});

test('all 25 benefits have detail text and period-sensitive data flags', () => {
  assert.equal(benefits.length, 25);
  for (const benefit of benefits) {
    assert.ok(typeof benefit.content.detail === 'string' && benefit.content.detail.length > 10, benefit.id);
  }
  const basicLivelihood = benefits.find((b) => b.id === 'basic-livelihood');
  assert.deepEqual(basicLivelihood.targets.incomeCheckFor, ['nearPoor', 'pension', 'none', 'unknown']);
  assert.equal(basicLivelihood.targets.receivingStatus, 'basic');
  assert.ok(basicLivelihood.content.detail.includes('주거급여'));
  const basicPension = benefits.find((b) => b.id === 'basic-pension');
  assert.deepEqual(basicPension.targets.incomeCheckFor, ['none', 'unknown']);
  assert.equal(basicPension.targets.receivingStatus, 'pension');
});
