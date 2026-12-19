import test from 'node:test';
import assert from 'node:assert/strict';
import { matchBenefit, matchBenefits } from './finder-core.js';
import { loadBenefits } from './scripts/validate-data.js';

const benefits = loadBenefits();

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

function ids(result) {
  return result.matches.map((m) => m.program.id);
}

function entry(result, id) {
  return result.matches.find((m) => m.program.id === id);
}

test('65+ basic livelihood senior in Seoul gets nationwide benefits and no local ones', () => {
  const result = matchBenefits(answers({ birthYear: 1948 }), benefits);
  const matched = ids(result);
  assert.equal(result.age, 78);
  assert.equal(result.underSenior, false);
  assert.equal(result.incomeUnknown, false);
  assert.equal(result.regionLabel, '서울특별시 종로구');
  for (const id of ['basic-pension', 'senior-jobs', 'ltc-insurance', 'denture-support', 'implant-support', 'energy-voucher', 'energy-efficiency', 'custom-care', 'emergency-safety', 'senior-transport', 'senior-culture', 'dementia-screening', 'basic-livelihood', 'emergency-welfare', 'catastrophic-medical', 'pneumococcal-vaccine', 'flu-vaccine', 'knee-surgery', 'eye-surgery', 'health-insurance-discount']) {
    assert.ok(matched.includes(id), `${id} should match`);
  }
  for (const id of ['ansan-longevity', 'suwon-filial', 'seocho-senior-transport', 'yeongdeungpo-longevity', 'jangsu-filial']) {
    assert.ok(!matched.includes(id), `${id} should not match in Jongno`);
  }
  assert.ok(result.matches.every((m) => m.needsCheck === false));
});

test('under 65 gets underSenior notice and only age-appropriate programs', () => {
  const result = matchBenefits(answers({ birthYear: 1976, incomeStatus: 'basic' }), benefits);
  const matched = ids(result);
  assert.equal(result.age, 50);
  assert.equal(result.underSenior, true);
  assert.ok(matched.includes('basic-livelihood'));
  assert.ok(matched.includes('emergency-welfare'));
  assert.ok(matched.includes('catastrophic-medical'));
  assert.ok(matched.includes('energy-efficiency'));
  for (const id of ['basic-pension', 'senior-jobs', 'ltc-insurance', 'denture-support', 'senior-transport', 'senior-culture', 'pneumococcal-vaccine', 'flu-vaccine', 'emergency-safety']) {
    assert.ok(!matched.includes(id), `${id} needs 65+`);
  }
  assert.ok(!matched.includes('dementia-screening'));
  assert.ok(!matched.includes('eye-surgery'));
  assert.ok(!matched.includes('knee-surgery'));
  assert.match(result.regionLabel, /서울특별시 종로구/);
});

test('60-64 age gets 60+ programs but not 65+ programs', () => {
  const result = matchBenefits(answers({ birthYear: 1964, incomeStatus: 'basic' }), benefits);
  const matched = ids(result);
  assert.equal(result.age, 62);
  assert.equal(result.underSenior, true);
  assert.ok(matched.includes('dementia-screening'));
  assert.ok(matched.includes('eye-surgery'));
  assert.ok(matched.includes('knee-surgery'));
  assert.ok(matched.includes('basic-livelihood'));
  assert.ok(!matched.includes('basic-pension'));
  assert.ok(!matched.includes('energy-voucher'));
});

test('non-recipient ("아무것도 받지 않아요") excludes low-income-only programs', () => {
  const result = matchBenefits(answers({ incomeStatus: 'none' }), benefits);
  const matched = ids(result);
  for (const id of ['energy-voucher', 'energy-efficiency', 'basic-livelihood', 'custom-care', 'knee-surgery', 'ansan-longevity']) {
    assert.ok(!matched.includes(id), `${id} requires basic/nearPoor/pension`);
  }
  for (const id of ['basic-pension', 'ltc-insurance', 'denture-support', 'implant-support', 'senior-transport', 'senior-culture', 'pneumococcal-vaccine', 'flu-vaccine', 'emergency-welfare', 'catastrophic-medical', 'health-insurance-discount', 'emergency-safety', 'dementia-screening']) {
    assert.ok(matched.includes(id), `${id} should match without receipt status`);
  }
});

test('nearPoor and pension statuses use their own income rules', () => {
  const nearPoor = ids(matchBenefits(answers({ incomeStatus: 'nearPoor' }), benefits));
  assert.ok(nearPoor.includes('energy-efficiency'));
  assert.ok(nearPoor.includes('knee-surgery'));
  assert.ok(nearPoor.includes('custom-care'));
  assert.ok(!nearPoor.includes('basic-livelihood'));

  const pension = ids(matchBenefits(answers({ incomeStatus: 'pension' }), benefits));
  assert.ok(pension.includes('custom-care'));
  assert.ok(!pension.includes('basic-livelihood'));
  assert.ok(!pension.includes('energy-voucher'));
});

test('"잘 모르겠어요" keeps income-conditional programs and marks them 확인 필요', () => {
  const unknown = matchBenefits(answers({ incomeStatus: 'unknown' }), benefits);
  const basic = matchBenefits(answers({ incomeStatus: 'basic' }), benefits);
  const none = matchBenefits(answers({ incomeStatus: 'none' }), benefits);
  assert.equal(unknown.incomeUnknown, true);
  assert.ok(unknown.matches.length > none.matches.length);

  const voucher = entry(unknown, 'energy-voucher');
  assert.ok(voucher, 'income-conditional program is shown');
  assert.equal(voucher.needsCheck, true);
  assert.equal(entry(unknown, 'basic-pension').needsCheck, false);
  assert.equal(entry(basic, 'energy-voucher').needsCheck, false);
  assert.ok(ids(unknown).includes('basic-livelihood'));
});

test('pension recipient is excluded from 안산시 장수수당, others in 안산 see it', () => {
  const ansan = { province: '경기도', district: '안산시' };
  const none = ids(matchBenefits(answers({ ...ansan, birthYear: 1940, incomeStatus: 'none' }), benefits));
  assert.ok(none.includes('ansan-longevity'));
  const pension = ids(matchBenefits(answers({ ...ansan, birthYear: 1940, incomeStatus: 'pension' }), benefits));
  assert.ok(!pension.includes('ansan-longevity'));
  const young = ids(matchBenefits(answers({ ...ansan, birthYear: 1948, incomeStatus: 'none' }), benefits));
  assert.ok(!young.includes('ansan-longevity'), '장수수당은 만 85세 이상');
});

test('local filters match only the selected city/district', () => {
  const seocho = ids(matchBenefits(answers({ province: '서울특별시', district: '서초구', incomeStatus: 'none' }), benefits));
  assert.ok(seocho.includes('seocho-senior-transport'));
  assert.ok(!seocho.includes('yeongdeungpo-longevity'));
  assert.ok(!seocho.includes('ansan-longevity'));

  const yeongdeungpo = ids(matchBenefits(answers({ province: '서울특별시', district: '영등포구', birthYear: 1928, incomeStatus: 'none' }), benefits));
  assert.ok(yeongdeungpo.includes('yeongdeungpo-longevity'));
  assert.ok(!yeongdeungpo.includes('seocho-senior-transport'));

  const jangsu = ids(matchBenefits(answers({ province: '전북특별자치도', district: '장수군', birthYear: 1934, incomeStatus: 'none', household: 'family' }), benefits));
  assert.ok(jangsu.includes('jangsu-filial'));

  const suwon = ids(matchBenefits(answers({ province: '경기도', district: '수원시', birthYear: 1942, incomeStatus: 'none', household: 'family' }), benefits));
  assert.ok(suwon.includes('suwon-filial'));
});

test('household condition filters care and filial programs', () => {
  const family = ids(matchBenefits(answers({ household: 'family', incomeStatus: 'basic' }), benefits));
  assert.ok(!family.includes('custom-care'));
  assert.ok(!family.includes('emergency-safety'), '응급안전안심은 혼자·2인·조손 가구 대상');
  assert.ok(!family.includes('suwon-filial'), 'not in Suwon');

  const aloneInSuwon = ids(matchBenefits(answers({ province: '경기도', district: '수원시', birthYear: 1942, incomeStatus: 'none', household: 'alone' }), benefits));
  assert.ok(!aloneInSuwon.includes('suwon-filial'));

  const couple = ids(matchBenefits(answers({ household: 'couple', incomeStatus: 'basic' }), benefits));
  assert.ok(!couple.includes('custom-care'));
  assert.ok(couple.includes('emergency-safety'));
});

test('housing condition is evaluated for programs that restrict it', () => {
  const program = {
    id: 'housing-only',
    targets: {
      minAge: 65,
      income: ['any'],
      households: ['any'],
      housing: ['own'],
      region: { scope: 'nationwide' },
    },
  };
  assert.equal(matchBenefit(program, answers({ housing: 'own' })).matched, true);
  assert.equal(matchBenefit(program, answers({ housing: 'rent' })).matched, false);
});
