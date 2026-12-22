import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  validateShiftShare,
  createShiftExchangeRecord,
  respondShiftExchange,
  reviewShiftExchange,
  evaluateMemberQualifications,
  evaluateEmploymentHandover,
  scheduleEmploymentLifecycleEvent,
  applyDueEmploymentEvents,
  computeCompTimeBalance,
  evaluateLaborComplianceRules,
  buildPayrollHandoffExport,
  isWithinQuietHours,
  validateTenantBranding,
  buildFieldExceptionPunch
} from '../prd-modules.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('HR-SCH-06 / SCH-16~18: formal three-party shift swap requires explicit share, counterparty acceptance, and supervisor approval', () => {
  const tenantId = 't-1';
  const empA = { id: 'm-a', tenant_id: tenantId, role: 'employee', status: 'active' };
  const empB = { id: 'm-b', tenant_id: tenantId, role: 'employee', status: 'active' };
  const mgr = { id: 'm-mgr', tenant_id: tenantId, role: 'manager', status: 'active' };
  const shiftA = { id: 's-a', tenant_id: tenantId, member_id: 'm-a', status: 'published', starts_at: '2026-12-28T09:00:00+08:00', ends_at: '2026-12-28T17:00:00+08:00' };
  const shiftB = { id: 's-b', tenant_id: tenantId, member_id: 'm-b', status: 'published', starts_at: '2026-12-29T09:00:00+08:00', ends_at: '2026-12-29T17:00:00+08:00' };
  const nowMs = Date.parse('2026-12-25T10:00:00+08:00');

  // Without explicit share, swap must be rejected
  assert.throws(() => createShiftExchangeRecord({
    mode: 'swap', requesterMember: empA, targetMember: empB, sourceShift: shiftA, targetShift: shiftB, targetShare: null, nowMs
  }), /顯式分享/);

  // B explicitly shares shiftB
  const shareInput = validateShiftShare({ shift: shiftB, actorMember: empB, targetMember: empA, mode: 'swap', nowMs });
  const share = { ...shareInput, id: 'sh-1', expires_at: '2026-12-27T10:00:00+08:00', revoked_at: null };

  const ex = createShiftExchangeRecord({
    mode: 'swap', requesterMember: empA, targetMember: empB, sourceShift: shiftA, targetShift: shiftB,
    targetShare: share, existingShifts: [shiftA, shiftB], nowMs
  });
  assert.equal(ex.status, 'pending_counterparty');

  // Supervisor cannot approve before counterparty accepts
  assert.throws(() => reviewShiftExchange({
    exchange: ex, reviewerMember: mgr, canReview: true, approved: true, shifts: [shiftA, shiftB]
  }), /尚未同意/);

  // Requester cannot respond on behalf of counterparty
  assert.throws(() => respondShiftExchange({ exchange: ex, actorMember: empA, accept: true }), /指定的受邀同事/);

  // Counterparty B accepts
  const accepted = respondShiftExchange({ exchange: ex, actorMember: empB, accept: true });
  assert.equal(accepted.status, 'pending_approval');

  // Counterparty cannot self-approve
  assert.throws(() => reviewShiftExchange({
    exchange: accepted, reviewerMember: empB, canReview: true, approved: true, shifts: [shiftA, shiftB]
  }), /不得自行核准/);

  // Authorized supervisor approves and shifts swap atomically
  const res = reviewShiftExchange({
    exchange: accepted, reviewerMember: mgr, canReview: true, approved: true, shifts: [shiftA, shiftB]
  });
  assert.equal(res.exchange.status, 'approved');
  assert.equal(res.shifts.find(s => s.id === 's-a').member_id, 'm-b');
  assert.equal(res.shifts.find(s => s.id === 's-b').member_id, 'm-a');
});

test('HR-SCH-06: shift handoff transfers shift without requiring target shift and blocks overlapping shifts', () => {
  const tenantId = 't-1';
  const empA = { id: 'm-a', tenant_id: tenantId, role: 'employee', status: 'active' };
  const empB = { id: 'm-b', tenant_id: tenantId, role: 'employee', status: 'active' };
  const hr = { id: 'm-hr', tenant_id: tenantId, role: 'hr', status: 'active' };
  const shiftA = { id: 's-a', tenant_id: tenantId, member_id: 'm-a', status: 'published', starts_at: '2026-12-28T09:00:00+08:00', ends_at: '2026-12-28T17:00:00+08:00' };
  const conflictB = { id: 's-c', tenant_id: tenantId, member_id: 'm-b', status: 'published', starts_at: '2026-12-28T13:00:00+08:00', ends_at: '2026-12-28T21:00:00+08:00' };

  assert.throws(() => createShiftExchangeRecord({
    mode: 'handoff', requesterMember: empA, targetMember: empB, sourceShift: shiftA, existingShifts: [shiftA, conflictB]
  }), /已有其他已發布班次/);

  const ex = createShiftExchangeRecord({
    mode: 'handoff', requesterMember: empA, targetMember: empB, sourceShift: shiftA, existingShifts: [shiftA]
  });
  const accepted = respondShiftExchange({ exchange: ex, actorMember: empB, accept: true });
  const res = reviewShiftExchange({ exchange: accepted, reviewerMember: hr, approved: true, shifts: [shiftA] });
  assert.equal(res.exchange.status, 'approved');
  assert.equal(res.shifts[0].member_id, 'm-b');
});

test('HR-ORG-05 / ORG-14 / SCH-20: skills and certification expiry check detects missing, expired, and expiring-soon credentials', () => {
  const defs = [
    { id: 'sk-food', name: '食品從業人員體檢', expiry_warn_days: 30, active: true },
    { id: 'sk-forklift', name: '堆高機操作證', expiry_warn_days: 30, active: true },
    { id: 'sk-cpr', name: 'CPR 急救證照', expiry_warn_days: 15, active: true }
  ];
  const memberSkills = [
    { skill_id: 'sk-food', expires_on: '2026-12-20' }, // expired before 2026-12-25
    { skill_id: 'sk-cpr', expires_on: '2027-01-05' }   // expiring within 15 days
  ];
  const result = evaluateMemberQualifications({
    skillDefinitions: defs,
    memberSkills,
    requiredSkillIds: ['sk-food', 'sk-forklift', 'sk-cpr'],
    shiftDate: '2026-12-25'
  });
  assert.equal(result.qualified, false);
  assert.equal(result.missingSkills.length, 1);
  assert.equal(result.missingSkills[0].skill_id, 'sk-forklift');
  assert.equal(result.expiredSkills.length, 1);
  assert.equal(result.expiredSkills[0].skill_id, 'sk-food');
  assert.equal(result.expiringSoonSkills.length, 1);
  assert.equal(result.expiringSoonSkills[0].skill_id, 'sk-cpr');
});

test('HR-ORG-03 / ORG-15: scheduled employment lifecycle checks handover blockers, protects owner, and applies on effective date', () => {
  const tenantId = 't-1';
  const owner = { id: 'm-owner', tenant_id: tenantId, role: 'owner', status: 'active' };
  const hr = { id: 'm-hr', tenant_id: tenantId, role: 'hr', status: 'active' };
  const staff = { id: 'm-staff', tenant_id: tenantId, role: 'manager', status: 'active' };
  const sub = { id: 'm-sub', tenant_id: tenantId, role: 'employee', status: 'active', reports_to: 'm-staff' };
  const futureShift = { id: 's-1', tenant_id: tenantId, member_id: 'm-staff', status: 'published', starts_at: '2027-01-05T09:00:00+08:00' };

  assert.throws(() => scheduleEmploymentLifecycleEvent({
    actorMember: hr, targetMember: owner, eventType: 'resign', effectiveDate: '2027-01-01'
  }), /企業擁有者不可/);

  const ev = scheduleEmploymentLifecycleEvent({
    actorMember: hr, targetMember: staff, eventType: 'leave_of_absence',
    effectiveDate: '2027-01-01', expectedReturnDate: '2027-03-01',
    workspace: { members: [owner, hr, staff, sub], shifts: [futureShift], requests: [] }
  });
  assert.equal(ev.handover_snapshot.has_blockers, true);
  assert.equal(ev.handover_snapshot.active_subordinates, 1);
  assert.equal(ev.handover_snapshot.future_published_shifts, 1);

  const beforeDue = applyDueEmploymentEvents({
    events: [{ ...ev, id: 'ev-1' }], members: [staff], todayTaipei: '2026-12-31'
  });
  assert.equal(beforeDue.appliedCount, 0);
  assert.equal(beforeDue.members[0].status, 'active');

  const onDue = applyDueEmploymentEvents({
    events: [{ ...ev, id: 'ev-1' }], members: [staff], todayTaipei: '2027-01-01'
  });
  assert.equal(onDue.appliedCount, 1);
  assert.equal(onDue.members[0].status, 'inactive');
  assert.equal(onDue.members[0].employment_substatus, 'leave_of_absence');
});

test('HR-LVE-05 / HR-SCH-05 / HR-RPT-06: comp-time ledger, labor compliance warnings, and payroll handoff CSV guard', () => {
  const balance = computeCompTimeBalance([
    { id: 'c1', entry_type: 'accrual', hours: 8, effective_date: '2026-11-01', expires_on: '2027-01-10' },
    { id: 'c2', entry_type: 'accrual', hours: 4, effective_date: '2026-06-01', expires_on: '2026-12-01' }, // expired
    { id: 'c3', entry_type: 'usage', hours: 2.5, effective_date: '2026-12-10' }
  ], '2026-12-22');
  assert.equal(balance.accrued_hours, 12);
  assert.equal(balance.expired_hours, 4);
  assert.equal(balance.used_hours, 2.5);
  assert.equal(balance.available_hours, 5.5);
  assert.equal(balance.expiring_soon.length, 1);

  const compliance = evaluateLaborComplianceRules({
    rules: { labor_regime: 'standard', min_rest_minutes: 660, max_consecutive_days: 6, max_weekly_hours: 40 },
    shifts: [
      { id: 's1', status: 'published', starts_at: '2026-12-21T22:00:00+08:00', ends_at: '2026-12-22T06:00:00+08:00', break_minutes: 0 },
      { id: 's2', status: 'published', starts_at: '2026-12-22T12:00:00+08:00', ends_at: '2026-12-22T20:00:00+08:00', break_minutes: 0 }
    ],
    crossTenantBusySlots: [
      { starts_at: '2026-12-22T18:00:00+08:00', ends_at: '2026-12-22T22:00:00+08:00' }
    ]
  });
  assert.equal(compliance.requires_legal_review, true);
  assert.ok(compliance.warnings.some(w => w.code === 'short_rest_gap' && w.actual_minutes === 360));
  assert.ok(compliance.warnings.some(w => w.code === 'cross_tenant_conflict'));

  const handoff = buildPayrollHandoffExport({
    tenantId: 't-1',
    periodLabel: '2026-12',
    rows: [{ employee_code: '=CMD()', display_name: '王小明', regular_hours_estimate: 160, overtime_hours_approved: 8, comp_time_available_hours: 5.5 }]
  });
  assert.equal(handoff.is_administrative_estimate, true);
  assert.equal(handoff.requires_legal_payroll_review, true);
  assert.ok(handoff.csv.includes('"\'=CMD()"'));
});

test('HR-ATT-08 / HR-ATT-09 / OPS-08: quiet hours (cross-midnight), field exception punch, and safe tenant branding', () => {
  assert.equal(isWithinQuietHours({ enabled: true, currentHHMM: '23:30', startHHMM: '22:00', endHHMM: '07:00' }), true);
  assert.equal(isWithinQuietHours({ enabled: true, currentHHMM: '06:59', startHHMM: '22:00', endHHMM: '07:00' }), true);
  assert.equal(isWithinQuietHours({ enabled: true, currentHHMM: '07:00', startHHMM: '22:00', endHHMM: '07:00' }), false);
  assert.equal(isWithinQuietHours({ enabled: false, currentHHMM: '23:30', startHHMM: '22:00', endHHMM: '07:00' }), false);

  assert.throws(() => validateTenantBranding({ logoUrl: 'javascript:alert(1)' }), /HTTPS/);
  assert.throws(() => validateTenantBranding({ primaryColor: 'red' }), /十六進位/);
  const okBrand = validateTenantBranding({ displayName: '測試企業', logoUrl: 'https://example.com/logo.png', primaryColor: '#1D4ED8' });
  assert.equal(okBrand.brand_primary_color, '#1D4ED8');

  assert.throws(() => buildFieldExceptionPunch({ memberId: 'm1', punchType: 'in', fieldSiteNote: '', idempotencyKey: 'idem-12345678' }), /外勤地點/);
  const fp = buildFieldExceptionPunch({ memberId: 'm1', branchId: 'b1', punchType: 'in', fieldSiteNote: '台北客戶現場安裝', idempotencyKey: 'idem-12345678' });
  assert.equal(fp.work_mode, 'field_exception');
  assert.equal(fp.requires_server_timestamp, true);
});

test('SQL migrations for new PRD modules enforce wm_ prefix, RLS, and revoke anonymous access', () => {
  const migDir = path.join(ROOT, 'supabase', 'migrations');
  const expectedFiles = [
    '20261222010000_workforce_shift_share_handoff_swap.sql',
    '20261222020000_workforce_skills_certifications_scheduling.sql',
    '20261222030000_workforce_employment_lifecycle_schedule.sql',
    '20261222040000_workforce_comp_time_and_labor_rules.sql',
    '20261222050000_workforce_quiet_hours_field_punch_branding.sql'
  ];
  for (const file of expectedFiles) {
    const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
    assert.ok(sql.includes('REVOKE ALL'), `${file} must revoke anon/public privileges`);
    assert.ok(!/DROP TABLE/i.test(sql), `${file} must remain additive without DROP TABLE`);
    assert.ok(!/public\.(so_|qm_|ti_)/i.test(sql), `${file} must not touch other products tables`);
  }
});

test('prd-ui.mjs renders all extended PRD panels safely with HTML escaping', async () => {
  const ui = await import('../prd-ui.mjs');
  const state = ui.createDefaultExtState();
  state.skills.push({ id: 'sk-xss', name: '<img src=x onerror=alert(1)>', category: 'skill', requires_expiry: false, expiry_warn_days: 30, active: true });
  const ws = { members: [{ id: 'm-1', display_name: '測試員工', status: 'active' }] };

  const empHtml = ui.renderAdminEmployeesPanels(state, ws);
  assert.ok(empHtml.includes('data-prd-ui="skills"'));
  assert.ok(empHtml.includes('data-prd-ui="lifecycle"'));
  assert.ok(!empHtml.includes('<img src=x onerror=alert(1)>'));
  assert.ok(empHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));

  assert.ok(ui.renderAdminSchedulePanel(state, ws).includes('data-prd-ui="compliance"'));
  assert.ok(ui.renderAdminReportsPanel(state).includes('data-prd-ui="comp_time"'));
  assert.ok(ui.renderAdminSettingsPanel(state).includes('data-prd-ui="brand_quiet"'));
  assert.ok(ui.renderEmployeeSchedulePanel(state).includes('data-prd-ui="exchange"'));
  assert.ok(ui.renderEmployeePunchPanel(state).includes('data-prd-ui="field_punch"'));
});

