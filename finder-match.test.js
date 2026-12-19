import test from 'node:test';
import assert from 'node:assert/strict';
import { matchBenefit, matchBenefits, evaluatePeriod, buildResultHeadline } from './finder-core.js';
import { loadBenefits } from './scripts/validate-data.js';

const benefits = loadBenefits();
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

function run(overrides = {}, options = { referenceDate: REF }) {
  return matchBenefits(answers(overrides), benefits, options);
}

function ids(result) {
  return result.matches.map((m) => m.program.id);
}

function entry(result, id) {
  return result.matches.find((m) => m.program.id === id);
}

test('65+ basic livelihood senior in Seoul gets nationwide benefits and no local ones', () => {
  const result = run({ birthYear: 1948 });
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
  // 기초생활수급자는 기초생활보장 카드가 '이미 받고 계신 제도'로 표시된다.
  assert.equal(entry(result, 'basic-livelihood').alreadyReceiving, true);
  assert.equal(entry(result, 'basic-pension').alreadyReceiving, false);
});

test('under 65 gets underSenior notice and only age-appropriate programs', () => {
  const result = run({ birthYear: 1976, incomeStatuses: ['basic'] });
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
  const result = run({ birthYear: 1964, incomeStatuses: ['basic'] });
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

test('conservative age when birth month is unknown: 1961-born is 64, not 65', () => {
  const noMonth = run({ birthYear: 1961, birthMonth: null, incomeStatuses: ['none'] });
  assert.equal(noMonth.age, 64);
  assert.ok(!ids(noMonth).includes('basic-pension'), '만 64세는 기초연금 대상 아님');
  const exact = run({ birthYear: 1961, birthMonth: 1, incomeStatuses: ['none'] });
  assert.equal(exact.age, 65);
  assert.ok(ids(exact).includes('basic-pension'));
});

test('non-recipient ("아무것도 받지 않아요") still sees basic livelihood as needs-check', () => {
  const result = run({ incomeStatuses: ['none'] });
  const matched = ids(result);
  assert.ok(matched.includes('basic-livelihood'), '기초생활보장 거짓음성 해소');
  const livelihood = entry(result, 'basic-livelihood');
  assert.equal(livelihood.needsCheck, true);
  assert.equal(livelihood.checkLabel, '신청 가능 여부 확인 필요');
  assert.ok(livelihood.program.content.detail.includes('주거급여'));
  for (const id of ['energy-voucher', 'energy-efficiency', 'custom-care', 'knee-surgery', 'ansan-longevity']) {
    assert.ok(!matched.includes(id), `${id} requires basic/nearPoor/pension`);
  }
  for (const id of ['basic-pension', 'ltc-insurance', 'denture-support', 'implant-support', 'senior-transport', 'senior-culture', 'pneumococcal-vaccine', 'flu-vaccine', 'emergency-welfare', 'catastrophic-medical', 'health-insurance-discount', 'emergency-safety', 'dementia-screening']) {
    assert.ok(matched.includes(id), `${id} should match without receipt status`);
  }
  // income:any + 소득 조건이 있는 기초연금도 확정처럼 보이지 않게 확인 필요
  assert.equal(entry(result, 'basic-pension').needsCheck, true);
  assert.equal(entry(result, 'basic-pension').checkLabel, '신청 가능 여부 확인 필요');
  assert.equal(entry(result, 'senior-transport').needsCheck, false);
});

test('nearPoor and pension statuses use their own income rules and still show basic livelihood as needs-check', () => {
  const nearPoorResult = run({ incomeStatuses: ['nearPoor'] });
  const nearPoor = ids(nearPoorResult);
  assert.ok(nearPoor.includes('energy-efficiency'));
  assert.ok(nearPoor.includes('knee-surgery'));
  assert.ok(nearPoor.includes('custom-care'));
  const nearPoorLivelihood = entry(nearPoorResult, 'basic-livelihood');
  assert.ok(nearPoorLivelihood, '차상위도 기초생활보장 수급 대상이 될 수 있으므로 확인 필요로 포함');
  assert.equal(nearPoorLivelihood.needsCheck, true);
  assert.equal(nearPoorLivelihood.checkLabel, '신청 가능 여부 확인 필요');

  const pensionResult = run({ incomeStatuses: ['pension'] });
  const pension = ids(pensionResult);
  assert.ok(pension.includes('custom-care'));
  const pensionLivelihood = entry(pensionResult, 'basic-livelihood');
  assert.ok(pensionLivelihood, '기초연금 수급자도 기초생활보장 확인 필요로 포함');
  assert.equal(pensionLivelihood.needsCheck, true);
  assert.equal(pensionLivelihood.checkLabel, '신청 가능 여부 확인 필요');
  assert.ok(!pension.includes('energy-voucher'));
  assert.equal(entry(pensionResult, 'basic-pension').alreadyReceiving, true);
});

test('multiple selections: nearPoor + pension combines both rules', () => {
  const result = run({ incomeStatuses: ['nearPoor', 'pension'] });
  const matched = ids(result);
  assert.equal(result.incomeUnknown, false);
  assert.ok(matched.includes('energy-efficiency'), '차상위 규칙');
  assert.ok(matched.includes('knee-surgery'), '차상위 규칙');
  assert.ok(matched.includes('custom-care'), '기초연금 수급 규칙');
  assert.ok(matched.includes('basic-pension'));
  assert.equal(entry(result, 'basic-pension').alreadyReceiving, true);
  const livelihood = entry(result, 'basic-livelihood');
  assert.ok(livelihood, '차상위+기초연금 조합에서도 기초생활보장 확인 필요로 포함');
  assert.equal(livelihood.needsCheck, true);
  assert.equal(livelihood.checkLabel, '신청 가능 여부 확인 필요');

  // 안산 장수수당은 기초연금 수급자를 제외하므로, 차상위를 함께 골라도 제외된다.
  const ansan = run({ province: '경기도', district: '안산시', birthYear: 1940, birthMonth: 1, incomeStatuses: ['nearPoor', 'pension'] });
  assert.ok(!ids(ansan).includes('ansan-longevity'));
  const ansanNearPoor = run({ province: '경기도', district: '안산시', birthYear: 1940, birthMonth: 1, incomeStatuses: ['nearPoor'] });
  assert.ok(ids(ansanNearPoor).includes('ansan-longevity'));
});

test('multiple selections: basic + pension marks both receiving programs', () => {
  const result = run({ incomeStatuses: ['basic', 'pension'] });
  assert.equal(entry(result, 'basic-livelihood').alreadyReceiving, true);
  assert.equal(entry(result, 'basic-pension').alreadyReceiving, true);
  const headline = buildResultHeadline(result);
  assert.match(headline, /이미 받고 계신 제도 2건 포함/);
});

test('"잘 모르겠어요" keeps income-conditional programs and marks them 확인 필요', () => {
  const unknown = run({ incomeStatuses: ['unknown'] });
  const basic = run({ incomeStatuses: ['basic'] });
  const none = run({ incomeStatuses: ['none'] });
  assert.equal(unknown.incomeUnknown, true);
  assert.ok(unknown.matches.length > none.matches.length);

  const voucher = entry(unknown, 'energy-voucher');
  assert.ok(voucher, 'income-conditional program is shown');
  assert.equal(voucher.needsCheck, true);
  assert.equal(voucher.checkLabel, '소득·수급 조건 확인 필요');
  assert.equal(entry(unknown, 'basic-pension').needsCheck, true);
  assert.equal(entry(unknown, 'basic-pension').checkLabel, '신청 가능 여부 확인 필요');
  assert.equal(entry(basic, 'energy-voucher').needsCheck, false);
  assert.ok(ids(unknown).includes('basic-livelihood'));
  const livelihood = entry(unknown, 'basic-livelihood');
  assert.equal(livelihood.needsCheck, true);
  assert.equal(livelihood.checkLabel, '신청 가능 여부 확인 필요');
});

test('expiring period gets a flag and expired programs are excluded from results', () => {
  const before = run({ incomeStatuses: ['basic'] }, { referenceDate: REF });
  const voucher = entry(before, 'energy-voucher');
  assert.ok(voucher);
  assert.equal(voucher.period.status, 'expiring');
  assert.equal(voucher.period.daysLeft, 12);
  assert.equal(before.expired.length, 0);

  const after = run({ incomeStatuses: ['basic'] }, { referenceDate: '2027-01-01' });
  assert.ok(!ids(after).includes('energy-voucher'), '종료일이 지나면 결과에서 제외');
  assert.ok(after.expired.some((item) => item.program.id === 'energy-voucher'));
  assert.equal(after.expired.find((item) => item.program.id === 'energy-voucher').period.status, 'expired');

  const unparseable = evaluatePeriod('예산 소진 시까지', REF);
  assert.equal(unparseable.status, 'unknown');
});

test('pension recipient is excluded from 안산시 장수수당, others in 안산 see it', () => {
  const ansan = { province: '경기도', district: '안산시' };
  const none = ids(run({ ...ansan, birthYear: 1940, birthMonth: 1, incomeStatuses: ['none'] }));
  assert.ok(none.includes('ansan-longevity'));
  const pension = ids(run({ ...ansan, birthYear: 1940, birthMonth: 1, incomeStatuses: ['pension'] }));
  assert.ok(!pension.includes('ansan-longevity'));
  const young = ids(run({ ...ansan, birthYear: 1948, birthMonth: 1, incomeStatuses: ['none'] }));
  assert.ok(!young.includes('ansan-longevity'), '장수수당은 만 85세 이상');
});

test('local filters match only the selected city/district', () => {
  const seocho = ids(run({ province: '서울특별시', district: '서초구', incomeStatuses: ['none'] }));
  assert.ok(seocho.includes('seocho-senior-transport'));
  assert.ok(!seocho.includes('yeongdeungpo-longevity'));
  assert.ok(!seocho.includes('ansan-longevity'));

  const yeongdeungpo = ids(run({ province: '서울특별시', district: '영등포구', birthYear: 1928, birthMonth: 1, incomeStatuses: ['none'] }));
  assert.ok(yeongdeungpo.includes('yeongdeungpo-longevity'));
  assert.ok(!yeongdeungpo.includes('seocho-senior-transport'));

  const jangsu = ids(run({ province: '전북특별자치도', district: '장수군', birthYear: 1934, birthMonth: 1, incomeStatuses: ['none'], household: 'family' }));
  assert.ok(jangsu.includes('jangsu-filial'));

  const suwon = ids(run({ province: '경기도', district: '수원시', birthYear: 1942, birthMonth: 1, incomeStatuses: ['none'], household: 'family' }));
  assert.ok(suwon.includes('suwon-filial'));
});

test('household condition filters care and filial programs', () => {
  const family = ids(run({ household: 'family', incomeStatuses: ['basic'] }));
  assert.ok(!family.includes('custom-care'));
  assert.ok(!family.includes('emergency-safety'), '응급안전안심은 혼자·2인·조손 가구 대상');
  assert.ok(!family.includes('suwon-filial'), 'not in Suwon');

  const aloneInSuwon = ids(run({ province: '경기도', district: '수원시', birthYear: 1942, birthMonth: 1, incomeStatuses: ['none'], household: 'alone' }));
  assert.ok(!aloneInSuwon.includes('suwon-filial'));

  const couple = ids(run({ household: 'couple', incomeStatuses: ['basic'] }));
  assert.ok(!couple.includes('custom-care'));
  assert.ok(couple.includes('emergency-safety'));
});

test('housing condition is evaluated for programs that restrict it', () => {
  const program = {
    id: 'housing-only',
    period: '상시 신청',
    targets: {
      minAge: 65,
      income: ['any'],
      households: ['any'],
      housing: ['own'],
      region: { scope: 'nationwide' },
    },
  };
  assert.equal(matchBenefit(program, answers({ housing: 'own' }), { referenceDate: REF }).matched, true);
  assert.equal(matchBenefit(program, answers({ housing: 'rent' }), { referenceDate: REF }).matched, false);
});

test('basic livelihood always appears; only already-receiving basic is confirmed, others are needs-check', () => {
  for (const incomeStatuses of [['basic'], ['nearPoor'], ['pension'], ['none'], ['unknown'], ['basic', 'pension'], ['basic', 'nearPoor'], ['nearPoor', 'pension']]) {
    const result = run({ incomeStatuses });
    const livelihood = entry(result, 'basic-livelihood');
    assert.ok(livelihood, `${incomeStatuses.join(',')} should include basic-livelihood`);
    assert.equal(livelihood.program.content.detail.includes('주거급여'), true);
    if (incomeStatuses.includes('basic')) {
      assert.equal(livelihood.alreadyReceiving, true, `${incomeStatuses.join(',')} already receiving`);
      assert.equal(livelihood.needsCheck, false);
      assert.equal(livelihood.checkLabel, '');
    } else {
      assert.equal(livelihood.needsCheck, true, `${incomeStatuses.join(',')} needs check`);
      assert.equal(livelihood.checkLabel, '신청 가능 여부 확인 필요');
    }
  }
});

test('matrix: basic livelihood is included for all 5 income statuses across household and housing combinations', () => {
  const statuses = [['basic'], ['nearPoor'], ['pension'], ['none'], ['unknown']];
  for (const incomeStatuses of statuses) {
    for (const household of ['alone', 'couple', 'family', 'other']) {
      for (const housing of ['own', 'rent']) {
        const result = run({ incomeStatuses, household, housing });
        const livelihood = entry(result, 'basic-livelihood');
        const tag = `${incomeStatuses.join(',')}/${household}/${housing}`;
        assert.ok(livelihood, `${tag}: basic-livelihood missing`);
        if (incomeStatuses[0] === 'basic') {
          assert.equal(livelihood.alreadyReceiving, true, tag);
          assert.equal(livelihood.needsCheck, false, tag);
        } else {
          assert.equal(livelihood.needsCheck, true, tag);
          assert.equal(livelihood.checkLabel, '신청 가능 여부 확인 필요', tag);
        }
      }
    }
  }
});

test('unknown income status: every program with extra conditions is marked 확인 필요, never confirmed', () => {
  const result = run({ incomeStatuses: ['unknown'] });
  const conditional = result.matches.filter((m) => m.program.targets.conditionStatus === 'needs-check');
  assert.ok(conditional.length >= 10, `expected many conditional programs, got ${conditional.length}`);
  for (const match of conditional) {
    assert.equal(match.needsCheck, true, `${match.program.id} must be needs-check for unknown status`);
    assert.match(match.checkLabel, /확인 필요/, `${match.program.id} check label`);
  }
  for (const id of ['health-insurance-discount', 'dementia-screening', 'catastrophic-medical', 'ltc-insurance', 'denture-support', 'implant-support', 'senior-jobs', 'emergency-welfare', 'pneumococcal-vaccine', 'eye-surgery', 'knee-surgery', 'energy-voucher', 'energy-efficiency', 'custom-care', 'emergency-safety']) {
    const match = entry(result, id);
    assert.ok(match, `${id} should be shown for unknown status`);
    assert.equal(match.needsCheck, true, `${id} must show 확인 필요 for unknown status`);
    assert.match(match.checkLabel, /확인 필요/, `${id} label`);
  }
  // Programs whose conditions are fully covered by the questions stay confirmed.
  for (const id of ['senior-transport', 'senior-culture', 'flu-vaccine']) {
    const match = entry(result, id);
    assert.ok(match, `${id} should be shown`);
    assert.equal(match.needsCheck, false, `${id} has no extra conditions`);
    assert.equal(match.program.targets.conditionStatus, 'confirmed');
  }
});
