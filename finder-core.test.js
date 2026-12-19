import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REFERENCE_YEAR,
  INCOME_OPTIONS,
  HOUSEHOLD_OPTIONS,
  HOUSING_OPTIONS,
  parseBirthYear,
  calculateAge,
  normalizeAnswers,
  optionLabel,
  listProvinces,
  listDistricts,
  isValidRegion,
  formatRegionLabel,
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

function answers(overrides = {}) {
  return {
    birthYear: 1948,
    province: '서울특별시',
    district: '종로구',
    incomeStatus: 'basic',
    household: 'alone',
    housing: 'own',
    ...overrides,
  };
}

test('parseBirthYear accepts 1990s and rejects invalid input', () => {
  assert.equal(parseBirthYear('1990'), 1990);
  assert.equal(parseBirthYear(1961), 1961);
  assert.equal(parseBirthYear(''), null);
  assert.equal(parseBirthYear('abc'), null);
  assert.equal(parseBirthYear('1948.5'), null);
  assert.equal(parseBirthYear(1899), null);
  assert.equal(parseBirthYear(REFERENCE_YEAR + 1), null);
});

test('calculateAge uses the reference year (1961 -> 65, 1948 -> 78, 1990 -> 36)', () => {
  assert.equal(calculateAge(1961), 65);
  assert.equal(calculateAge(1948), 78);
  assert.equal(calculateAge(1990), 36);
  assert.throws(() => calculateAge('abc'), RangeError);
});

test('normalizeAnswers validates every answer and trims region', () => {
  const normalized = normalizeAnswers(answers({ province: ' 서울특별시 ', birthYear: '1948' }));
  assert.equal(normalized.birthYear, 1948);
  assert.equal(normalized.province, '서울특별시');
  assert.throws(() => normalizeAnswers(answers({ incomeStatus: 'rich' })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ household: 'friend' })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ housing: 'boat' })), RangeError);
  assert.throws(() => normalizeAnswers(answers({ district: '' })), RangeError);
  assert.equal(normalizeAnswers(answers({ incomeStatus: 'unknown' })).incomeStatus, 'unknown');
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

test('share query round-trips Korean region values and rejects bad values', () => {
  const original = answers({ province: '전북특별자치도', district: '장수군', birthYear: 1934, incomeStatus: 'unknown', household: 'other', housing: 'rent' });
  const query = buildShareQuery(original);
  assert.match(query, /^\?y=1934&p=/);
  assert.deepEqual(parseShareQuery(query), original);
  assert.deepEqual(parseShareQuery(query, regions), original);

  const url = buildShareUrl(original);
  assert.ok(url.startsWith('https://jjoljjol.github.io/senior-benefit-finder/?y=1934'));
  assert.deepEqual(parseShareQuery(url, regions), original);

  assert.equal(parseShareQuery(''), null);
  assert.equal(parseShareQuery('?y=abc'), null);
  assert.equal(parseShareQuery(query.replace('i=unknown', 'i=rich')), null);
  assert.equal(parseShareQuery(query.replace('p=%EC%A0%84%EB%B6%81%ED%8A%B9%EB%B3%84%EC%9E%90%EC%B9%98%EB%8F%84', 'p=%EC%97%86%EB%8A%94%EC%8B%9C'), regions), null);
  assert.equal(parseShareQuery('?y=1948&p=%EC%84%9C%EC%9A%B8%ED%8A%B9%EB%B3%84%EC%8B%9C&d=%EC%95%88%EC%82%B0%EC%8B%9C&i=none&l=alone&h=own', regions), null);
});

test('summary text has names, amounts, share URL and disclaimer', () => {
  const result = matchBenefits(answers({ province: '서울특별시', district: '서초구', incomeStatus: 'none' }), benefits);
  const summary = buildFamilySummary(result);
  assert.match(summary, /^\[어르신 지원금 쉽게 찾기\]/);
  assert.match(summary, /서울특별시 서초구 어르신\(만 78세\)/);
  assert.match(summary, /기초연금 — 월 최대 34만 9,700원/);
  assert.match(summary, /자세히 보기: https:\/\/jjoljjol\.github\.io\/senior-benefit-finder\/\?y=1948/);
  assert.match(summary, /최종 자격은 주민센터·기관에서 확인해 주세요/);
  assert.match(summary, new RegExp(`기준일 \\d{4}-\\d{2}-\\d{2}`));
  assert.ok(summary.length < 1200, '카톡에 붙여 넣기 좋은 길이');
});

test('summary and speech notice under-65 users', () => {
  const result = matchBenefits(answers({ birthYear: 1990, incomeStatus: 'unknown' }), benefits);
  assert.equal(result.underSenior, true);
  const summary = buildFamilySummary(result);
  assert.match(summary, /만 65세 미만/);
  assert.match(summary, /어르신 지원금 대상이 아닐 수 있어요/);
  assert.match(summary, /확인이 필요한 제도/);
  assert.match(buildResultHeadline(result), /만 36세가 지금 나이에 해당될 수 있는 제도/);
  const speech = buildResultSpeech(result);
  assert.match(speech, /만 36세/);
  assert.match(speech, /만 65세 미만/);
  assert.match(speech, /어르신 지원금 대상이 아닐 수 있어요/);
  assert.match(speech, /화면에서 확인/);
});

test('question speech exists for all four questions', () => {
  assert.equal(QUESTION_SPEECH.length, 4);
  for (let i = 0; i < 4; i += 1) {
    assert.match(buildQuestionSpeech(i), new RegExp(`^질문 ${i + 1}\\.`));
  }
  assert.equal(buildQuestionSpeech(9), '');
});

test('headline states region, age and count', () => {
  const result = matchBenefits(answers(), benefits);
  assert.equal(buildResultHeadline(result), `서울특별시 종로구 · 만 78세 어르신이 신청해 볼 수 있는 지원금 ${result.matches.length}건이에요`);
});
