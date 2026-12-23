/**
 * Work Monster (工作怪獸) — PRD Extended Domain Modules
 * Covers:
 * 1. Three-party shift share / swap / handoff state machine (HR-SCH-06, SCH-16~18, E2E-07)
 * 2. Employee skills, certifications & expiry-aware shift qualification (HR-ORG-05, ORG-14, SCH-20)
 * 3. Scheduled employment lifecycle events & handover checks (HR-ORG-03, ORG-15, ORG-16)
 * 4. Immutable comp-time ledger, labor compliance warnings & payroll handoff export (HR-LVE-05, HR-SCH-05, HR-RPT-06)
 * 5. Notification quiet hours, field-work exception punch & tenant branding (HR-ATT-08, HR-ATT-09, HR-OPS, OPS-08)
 *
 * Pure domain functions are exported for Node.js tests and attached to window.wfPrdModules in browsers.
 */

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;

function toMs(value) {
  const ms = typeof value === 'number' ? value : Date.parse(String(value || ''));
  return Number.isFinite(ms) ? ms : NaN;
}

function rangesOverlap(startA, endA, startB, endB) {
  const a1 = toMs(startA), a2 = toMs(endA), b1 = toMs(startB), b2 = toMs(endB);
  if (![a1, a2, b1, b2].every(Number.isFinite)) return false;
  return a1 < b2 && b1 < a2;
}

export function taipeiDateKey(isoOrMs) {
  const ms = toMs(isoOrMs);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + TAIPEI_OFFSET_MS).toISOString().slice(0, 10);
}

/* ============================================================================
 * 1. Formal Three-Party Shift Share, Swap & Handoff (HR-SCH-06 / SCH-16~18)
 * ========================================================================== */

export function validateShiftShare({ shift, actorMember, targetMember = null, mode = 'swap', nowMs = Date.now() }) {
  if (!['swap', 'handoff'].includes(mode)) throw new Error('無效的分享模式');
  if (!shift || shift.status !== 'published') throw new Error('只能分享已發布的班次');
  if (!actorMember || actorMember.status !== 'active' || shift.member_id !== actorMember.id) {
    throw new Error('只有班次本人可以建立分享');
  }
  if (shift.tenant_id !== actorMember.tenant_id) throw new Error('跨企業操作已拒絕');
  if (toMs(shift.ends_at) <= nowMs) throw new Error('已結束的班次不可建立分享');
  if (targetMember) {
    if (targetMember.id === actorMember.id) throw new Error('不能分享給自己');
    if (targetMember.tenant_id !== actorMember.tenant_id || targetMember.status !== 'active') {
      throw new Error('指定的同事不在本企業在職名單內');
    }
  }
  return {
    tenant_id: shift.tenant_id,
    shift_id: shift.id,
    owner_member_id: actorMember.id,
    share_mode: mode,
    target_member_id: targetMember ? targetMember.id : null
  };
}

export function createShiftExchangeRecord({
  mode,
  requesterMember,
  targetMember,
  sourceShift,
  targetShift = null,
  targetShare = null,
  existingShifts = [],
  existingExchanges = [],
  approvedLeaves = [],
  reason = '',
  nowMs = Date.now()
}) {
  if (!['swap', 'handoff'].includes(mode)) throw new Error('無效的申請類型');
  if (!requesterMember || requesterMember.status !== 'active') throw new Error('申請人必須為本企業在職員工');
  if (!targetMember || targetMember.status !== 'active' || targetMember.tenant_id !== requesterMember.tenant_id) {
    throw new Error('受邀對象必須為同企業在職員工');
  }
  if (requesterMember.id === targetMember.id) throw new Error('不能向自己提出換班或代班');
  if (!sourceShift || sourceShift.status !== 'published' || sourceShift.member_id !== requesterMember.id) {
    throw new Error('只能對本人已發布的班次提出申請');
  }
  if (sourceShift.tenant_id !== requesterMember.tenant_id) throw new Error('跨企業班次操作已拒絕');

  const duplicate = existingExchanges.some(
    ex => ex.source_shift_id === sourceShift.id && ['pending_counterparty', 'pending_approval'].includes(ex.status)
  );
  if (duplicate) throw new Error('這個班次已有進行中的換班或代班申請');

  if (mode === 'swap') {
    if (!targetShift || !targetShare) throw new Error('換班必須使用對方顯式分享的班次');
    const shareValid =
      targetShare.tenant_id === requesterMember.tenant_id &&
      targetShare.shift_id === targetShift.id &&
      targetShare.owner_member_id === targetMember.id &&
      targetShare.share_mode === 'swap' &&
      !targetShare.revoked_at &&
      toMs(targetShare.expires_at) > nowMs &&
      (!targetShare.target_member_id || targetShare.target_member_id === requesterMember.id);
    if (!shareValid) throw new Error('對方尚未分享該班次或分享已失效');
    if (targetShift.status !== 'published' || targetShift.member_id !== targetMember.id) {
      throw new Error('對方班次已異動或未發布');
    }
  }

  // Overlap check: target must not have conflicting published shifts or approved leaves during sourceShift
  const targetConflict = existingShifts.some(
    s => s.status === 'published' && s.member_id === targetMember.id && s.id !== targetShift?.id &&
      rangesOverlap(s.starts_at, s.ends_at, sourceShift.starts_at, sourceShift.ends_at)
  );
  if (targetConflict) throw new Error('受邀同事在該時段已有其他已發布班次');

  const targetLeaveConflict = approvedLeaves.some(
    l => l.status === 'approved' && l.member_id === targetMember.id &&
      rangesOverlap(l.starts_at, l.ends_at, sourceShift.starts_at, sourceShift.ends_at)
  );
  if (targetLeaveConflict) throw new Error('受邀同事在該時段已有已核准請假');

  if (mode === 'swap' && targetShift) {
    const reqConflict = existingShifts.some(
      s => s.status === 'published' && s.member_id === requesterMember.id && s.id !== sourceShift.id &&
        rangesOverlap(s.starts_at, s.ends_at, targetShift.starts_at, targetShift.ends_at)
    );
    if (reqConflict) throw new Error('申請人在對方班次時段已有其他已發布班次');
  }

  return {
    tenant_id: requesterMember.tenant_id,
    exchange_mode: mode,
    requester_member_id: requesterMember.id,
    target_member_id: targetMember.id,
    source_shift_id: sourceShift.id,
    target_shift_id: mode === 'swap' ? targetShift.id : null,
    target_share_id: mode === 'swap' ? targetShare.id : null,
    reason: String(reason || '').slice(0, 500),
    status: 'pending_counterparty',
    counterparty_decision: null,
    counterparty_decided_at: null,
    reviewer_member_id: null,
    reviewed_at: null
  };
}

export function respondShiftExchange({ exchange, actorMember, accept, note = '', nowIso = new Date().toISOString() }) {
  if (!exchange || exchange.status !== 'pending_counterparty') {
    throw new Error('此申請目前不可由受邀對象回覆');
  }
  if (!actorMember || actorMember.status !== 'active' || actorMember.id !== exchange.target_member_id) {
    throw new Error('只有指定的受邀同事可以同意或拒絕');
  }
  if (actorMember.tenant_id !== exchange.tenant_id) throw new Error('跨企業操作已拒絕');
  return {
    ...exchange,
    status: accept ? 'pending_approval' : 'rejected',
    counterparty_decision: accept ? 'accepted' : 'rejected',
    counterparty_decided_at: nowIso,
    counterparty_note: String(note || '').slice(0, 300)
  };
}

export function reviewShiftExchange({
  exchange,
  reviewerMember,
  canReview = false,
  approved,
  shifts = [],
  note = '',
  nowIso = new Date().toISOString()
}) {
  if (!exchange || exchange.status !== 'pending_approval' || exchange.counterparty_decision !== 'accepted') {
    throw new Error('受邀同事尚未同意前，主管不可核准');
  }
  if (!reviewerMember || reviewerMember.status !== 'active' || reviewerMember.tenant_id !== exchange.tenant_id) {
    throw new Error('審核者身分無效');
  }
  if (reviewerMember.id === exchange.requester_member_id || reviewerMember.id === exchange.target_member_id) {
    throw new Error('申請人或受邀對象不得自行核准');
  }
  const authorized = ['owner', 'hr'].includes(reviewerMember.role) || Boolean(canReview);
  if (!authorized) throw new Error('沒有權限核准此換班／代班申請');

  let updatedShifts = shifts.map(s => ({ ...s }));
  if (approved) {
    const src = updatedShifts.find(s => s.id === exchange.source_shift_id);
    if (!src || src.status !== 'published' || src.member_id !== exchange.requester_member_id) {
      throw new Error('原班次已異動或未發布，無法核准');
    }
    if (exchange.exchange_mode === 'handoff') {
      src.member_id = exchange.target_member_id;
    } else {
      const tgt = updatedShifts.find(s => s.id === exchange.target_shift_id);
      if (!tgt || tgt.status !== 'published' || tgt.member_id !== exchange.target_member_id) {
        throw new Error('對方班次已異動或未發布，無法核准');
      }
      src.member_id = exchange.target_member_id;
      tgt.member_id = exchange.requester_member_id;
    }
  }

  return {
    exchange: {
      ...exchange,
      status: approved ? 'approved' : 'rejected',
      reviewer_member_id: reviewerMember.id,
      reviewed_at: nowIso,
      review_note: String(note || '').slice(0, 300)
    },
    shifts: updatedShifts
  };
}

/* ============================================================================
 * 2. Employee Skills, Certifications & Qualification Check (HR-ORG-05 / SCH-20)
 * ========================================================================== */

export function evaluateMemberQualifications({
  skillDefinitions = [],
  memberSkills = [],
  requiredSkillIds = [],
  shiftDate = taipeiDateKey(Date.now())
}) {
  const defMap = new Map(skillDefinitions.filter(s => s.active !== false).map(s => [s.id, s]));
  const heldMap = new Map(memberSkills.map(ms => [ms.skill_id, ms]));
  const missingSkills = [];
  const expiredSkills = [];
  const expiringSoonSkills = [];
  const shiftMs = Date.parse(shiftDate + 'T00:00:00Z');

  for (const skillId of requiredSkillIds) {
    const def = defMap.get(skillId);
    const label = def ? def.name : skillId;
    const held = heldMap.get(skillId);
    if (!held) {
      missingSkills.push({ skill_id: skillId, name: label });
      continue;
    }
    if (held.expires_on) {
      const expMs = Date.parse(held.expires_on + 'T00:00:00Z');
      if (Number.isFinite(expMs) && Number.isFinite(shiftMs)) {
        if (expMs < shiftMs) {
          expiredSkills.push({ skill_id: skillId, name: label, expires_on: held.expires_on });
        } else {
          const warnDays = Number(def?.expiry_warn_days ?? 30);
          const daysLeft = Math.floor((expMs - shiftMs) / 86400000);
          if (daysLeft <= warnDays) {
            expiringSoonSkills.push({ skill_id: skillId, name: label, expires_on: held.expires_on, days_left: daysLeft });
          }
        }
      }
    }
  }

  return {
    qualified: missingSkills.length === 0 && expiredSkills.length === 0,
    missingSkills,
    expiredSkills,
    expiringSoonSkills
  };
}

/* ============================================================================
 * 3. Scheduled Employment Lifecycle & Handover Checks (HR-ORG-03 / ORG-15~16)
 * ========================================================================== */

export function evaluateEmploymentHandover({ memberId, effectiveDate, members = [], shifts = [], requests = [] }) {
  const cutoffMs = Date.parse(effectiveDate + 'T00:00:00+08:00');
  const activeSubordinates = members.filter(m => m.reports_to === memberId && m.status === 'active').length;
  const futurePublishedShifts = shifts.filter(
    s => s.member_id === memberId && s.status === 'published' && toMs(s.starts_at) >= cutoffMs
  ).length;
  const pendingRequests = requests.filter(r => r.member_id === memberId && r.status === 'pending').length;

  return {
    member_id: memberId,
    effective_date: effectiveDate,
    active_subordinates: activeSubordinates,
    future_published_shifts: futurePublishedShifts,
    pending_requests: pendingRequests,
    has_blockers: activeSubordinates > 0 || futurePublishedShifts > 0 || pendingRequests > 0
  };
}

export function scheduleEmploymentLifecycleEvent({
  actorMember,
  targetMember,
  eventType,
  effectiveDate,
  expectedReturnDate = null,
  reason = '',
  workspace = {}
}) {
  if (!actorMember || !['owner', 'hr'].includes(actorMember.role) || actorMember.status !== 'active') {
    throw new Error('只有企業擁有者或人資可排程人事異動');
  }
  if (!targetMember || targetMember.tenant_id !== actorMember.tenant_id) {
    throw new Error('找不到指定的本企業員工');
  }
  const allowed = ['hire', 'leave_of_absence', 'reinstate', 'resign', 'terminate'];
  if (!allowed.includes(eventType)) throw new Error('無效的人事異動類型');
  if (targetMember.role === 'owner' && ['leave_of_absence', 'resign', 'terminate'].includes(eventType)) {
    throw new Error('企業擁有者不可直接透過一般人事異動停權或離職');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(effectiveDate || ''))) throw new Error('生效日期格式無效');
  if (expectedReturnDate && expectedReturnDate < effectiveDate) {
    throw new Error('預計復職日不得早於生效日');
  }

  const handover = ['leave_of_absence', 'resign', 'terminate'].includes(eventType)
    ? evaluateEmploymentHandover({
        memberId: targetMember.id,
        effectiveDate,
        members: workspace.members || [],
        shifts: workspace.shifts || [],
        requests: workspace.requests || []
      })
    : { has_blockers: false };

  return {
    tenant_id: actorMember.tenant_id,
    member_id: targetMember.id,
    event_type: eventType,
    effective_date: effectiveDate,
    expected_return_date: expectedReturnDate || null,
    status: 'scheduled',
    reason: String(reason || '').slice(0, 500),
    handover_snapshot: handover,
    created_by: actorMember.id
  };
}

export function applyDueEmploymentEvents({ events = [], members = [], todayTaipei = taipeiDateKey(Date.now()) }) {
  const nextMembers = members.map(m => ({ ...m }));
  const appliedIds = [];
  const nextEvents = events.map(ev => {
    if (ev.status !== 'scheduled' || ev.effective_date > todayTaipei) return { ...ev };
    const member = nextMembers.find(m => m.id === ev.member_id && m.tenant_id === ev.tenant_id);
    if (!member) return { ...ev };
    if (ev.event_type === 'reinstate' || ev.event_type === 'hire') {
      member.status = 'active';
    } else if (ev.event_type === 'leave_of_absence') {
      member.status = 'inactive';
      member.employment_substatus = 'leave_of_absence';
    } else if (ev.event_type === 'resign' || ev.event_type === 'terminate') {
      member.status = 'inactive';
      member.employment_substatus = ev.event_type;
    }
    appliedIds.push(ev.id);
    return { ...ev, status: 'applied', applied_at: todayTaipei + 'T00:00:00+08:00' };
  });
  return { events: nextEvents, members: nextMembers, appliedCount: appliedIds.length };
}

/* ============================================================================
 * 4. Comp-Time Ledger, Labor Compliance & Payroll Export (HR-LVE-05/SCH-05/RPT-06)
 * ========================================================================== */

export function computeCompTimeBalance(ledgerEntries = [], asOfDate = taipeiDateKey(Date.now())) {
  let accrued = 0, used = 0, expired = 0, paidOut = 0, adjusted = 0;
  const expiringSoon = [];
  const asOfMs = Date.parse(asOfDate + 'T00:00:00Z');

  for (const entry of ledgerEntries) {
    if (entry.effective_date && entry.effective_date > asOfDate) continue;
    const h = Number(entry.hours) || 0;
    if (entry.entry_type === 'accrual') {
      accrued += h;
      if (entry.expires_on && Number.isFinite(asOfMs)) {
        const expMs = Date.parse(entry.expires_on + 'T00:00:00Z');
        if (expMs < asOfMs) {
          expired += h;
        } else if ((expMs - asOfMs) / 86400000 <= 30) {
          expiringSoon.push({ id: entry.id, hours: h, expires_on: entry.expires_on });
        }
      }
    } else if (entry.entry_type === 'usage') {
      used += Math.abs(h);
    } else if (entry.entry_type === 'expiry') {
      expired += Math.abs(h);
    } else if (entry.entry_type === 'payout_transfer') {
      paidOut += Math.abs(h);
    } else if (entry.entry_type === 'adjustment') {
      adjusted += h;
    }
  }

  const available = Math.max(0, Number((accrued + adjusted - used - expired - paidOut).toFixed(2)));
  return {
    as_of_date: asOfDate,
    accrued_hours: Number(accrued.toFixed(2)),
    used_hours: Number(used.toFixed(2)),
    expired_hours: Number(expired.toFixed(2)),
    payout_transfer_hours: Number(paidOut.toFixed(2)),
    adjustment_hours: Number(adjusted.toFixed(2)),
    available_hours: available,
    expiring_soon: expiringSoon
  };
}

export function evaluateLaborComplianceRules({
  shifts = [],
  rules = {},
  crossTenantBusySlots = []
}) {
  const minRestMinutes = Number(rules.min_rest_minutes ?? 660);
  const maxConsecutiveDays = Number(rules.max_consecutive_days ?? 6);
  const maxWeeklyHours = Number(rules.max_weekly_hours ?? 40);
  const laborRegime = rules.labor_regime || 'standard';

  const activeShifts = shifts
    .filter(s => s.status !== 'cancelled')
    .slice()
    .sort((a, b) => toMs(a.starts_at) - toMs(b.starts_at));

  const warnings = [];

  // 1. Minimum rest gap between consecutive shifts
  for (let i = 1; i < activeShifts.length; i++) {
    const prev = activeShifts[i - 1];
    const curr = activeShifts[i];
    const gapMin = Math.round((toMs(curr.starts_at) - toMs(prev.ends_at)) / 60000);
    if (gapMin < 0) {
      warnings.push({ code: 'shift_overlap', severity: 'error', shift_ids: [prev.id, curr.id], message: '班次時間重疊' });
    } else if (minRestMinutes > 0 && gapMin < minRestMinutes) {
      warnings.push({
        code: 'short_rest_gap',
        severity: 'warning',
        shift_ids: [prev.id, curr.id],
        actual_minutes: gapMin,
        required_minutes: minRestMinutes,
        message: `班間休息僅 ${gapMin} 分鐘，低於企業設定 ${minRestMinutes} 分鐘（須依適用制度法遵確認）`
      });
    }
  }

  // 2. Max consecutive work days (by Taipei start date)
  const uniqueDays = [...new Set(activeShifts.map(s => taipeiDateKey(s.starts_at)).filter(Boolean))].sort();
  let streak = 1;
  for (let i = 1; i < uniqueDays.length; i++) {
    const diffDays = Math.round((Date.parse(uniqueDays[i] + 'T00:00:00Z') - Date.parse(uniqueDays[i - 1] + 'T00:00:00Z')) / 86400000);
    streak = diffDays === 1 ? streak + 1 : 1;
    if (streak > maxConsecutiveDays) {
      warnings.push({
        code: 'consecutive_days_exceeded',
        severity: 'warning',
        streak_days: streak,
        limit_days: maxConsecutiveDays,
        date: uniqueDays[i],
        message: `連續排班達 ${streak} 天，超過設定上限 ${maxConsecutiveDays} 天（${laborRegime}）`
      });
    }
  }

  // 3. Weekly hours check (ISO week bucket)
  const weeklyMinutes = new Map();
  for (const s of activeShifts) {
    const mins = Math.max(0, Math.round((toMs(s.ends_at) - toMs(s.starts_at)) / 60000) - Number(s.break_minutes || 0));
    const day = taipeiDateKey(s.starts_at);
    const d = new Date(Date.parse(day + 'T00:00:00Z'));
    const mondayOffset = (d.getUTCDay() + 6) % 7;
    const weekStart = new Date(d.getTime() - mondayOffset * 86400000).toISOString().slice(0, 10);
    weeklyMinutes.set(weekStart, (weeklyMinutes.get(weekStart) || 0) + mins);
  }
  for (const [weekStart, mins] of weeklyMinutes.entries()) {
    const hours = Number((mins / 60).toFixed(2));
    if (hours > maxWeeklyHours) {
      warnings.push({
        code: 'weekly_hours_exceeded',
        severity: 'warning',
        week_start: weekStart,
        actual_hours: hours,
        limit_hours: maxWeeklyHours,
        message: `週起日 ${weekStart} 累計排班 ${hours} 小時，超過設定 ${maxWeeklyHours} 小時`
      });
    }
  }

  // 4. Cross-tenant personal schedule conflict (SCH-19 / HR-SCH-05)
  for (const s of activeShifts) {
    for (const busy of crossTenantBusySlots) {
      if (rangesOverlap(s.starts_at, s.ends_at, busy.starts_at, busy.ends_at)) {
        warnings.push({
          code: 'cross_tenant_conflict',
          severity: 'warning',
          shift_id: s.id,
          message: '此班次與員工在其他企業的個人行程重疊（僅顯示衝突警示，不揭露他企業細節）'
        });
      }
    }
  }

  return {
    labor_regime: laborRegime,
    requires_legal_review: true,
    has_errors: warnings.some(w => w.severity === 'error'),
    warnings
  };
}

function safeCsvCell(value) {
  const raw = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
  return '"' + guarded.replace(/"/g, '""') + '"';
}

export function buildPayrollHandoffExport({ tenantId, periodLabel, rows = [] }) {
  const header = [
    'employee_code',
    'display_name',
    'regular_hours_estimate',
    'overtime_hours_approved',
    'paid_leave_hours',
    'unpaid_leave_hours',
    'comp_time_available_hours',
    'unpaired_punch_days',
    'compliance_notice'
  ];
  const num=(n,digits=2)=>n===null||n===undefined||n===''||!Number.isFinite(Number(n))?'':Number(n).toFixed(digits);
  const lines = [header.map(safeCsvCell).join(',')];
  for (const r of rows) {
    lines.push([
      r.employee_code || '',
      r.display_name || '',
      num(r.regular_hours_estimate),
      num(r.overtime_hours_approved),
      num(r.paid_leave_hours),
      num(r.unpaid_leave_hours),
      num(r.comp_time_available_hours),
      num(r.unpaired_punch_days,0),
      '行政試算，須經企業薪資與法遵複核'
    ].map(safeCsvCell).join(','));
  }
  return {
    format: 'work-payroll-handoff-v1',
    tenant_id: tenantId,
    period: periodLabel,
    is_administrative_estimate: true,
    requires_legal_payroll_review: true,
    row_count: rows.length,
    csv: '\uFEFF' + lines.join('\r\n')
  };
}

/* ============================================================================
 * 5. Quiet Hours, Field Exception Punch & Tenant Branding (HR-ATT-08/09, OPS-08)
 * ========================================================================== */

function parseHHMM(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
  if (!match) return NaN;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isWithinQuietHours({ enabled = false, currentHHMM, startHHMM = '22:00', endHHMM = '07:00' }) {
  if (!enabled) return false;
  const cur = parseHHMM(currentHHMM);
  const start = parseHHMM(startHHMM);
  const end = parseHHMM(endHHMM);
  if (![cur, start, end].every(Number.isFinite) || start === end) return false;
  if (start < end) return cur >= start && cur < end;
  // Cross-midnight window, e.g. 22:00 -> 07:00
  return cur >= start || cur < end;
}

export function validateTenantBranding({ displayName = '', logoUrl = '', primaryColor = '' }) {
  const name = String(displayName || '').trim();
  const logo = String(logoUrl || '').trim();
  const color = String(primaryColor || '').trim();
  if (name.length > 80) throw new Error('品牌顯示名稱不可超過 80 字');
  if (logo && !/^(https:\/\/|\.\/|\/)/.test(logo)) {
    throw new Error('LOGO 網址僅接受 HTTPS 或站內相對路徑');
  }
  if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
    throw new Error('主色必須為 6 碼十六進位色碼（例如 #1D4ED8）');
  }
  return { brand_display_name: name, brand_logo_url: logo, brand_primary_color: color };
}

export function buildFieldExceptionPunch({ memberId, branchId, punchType, fieldSiteNote = '', idempotencyKey }) {
  if (!['in', 'out', 'break_start', 'break_end'].includes(punchType)) throw new Error('無效的打卡類型');
  const note = String(fieldSiteNote || '').trim();
  if (!note) throw new Error('外勤例外打卡須填寫外勤地點或任務說明');
  if (!idempotencyKey || String(idempotencyKey).length < 8) throw new Error('缺少有效的冪等識別碼');
  return {
    member_id: memberId,
    branch_id: branchId || null,
    punch_type: punchType,
    work_mode: 'field_exception',
    field_site_note: note.slice(0, 200),
    idempotency_key: String(idempotencyKey),
    gps_spoofed: false,
    requires_server_timestamp: true
  };
}

if (typeof window !== 'undefined') {
  window.wfPrdModules = Object.freeze({
    taipeiDateKey,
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
  });
}

// A balance is for one identified member of one tenant. Never deliver a pooled company balance.
export function compTimeAccount(entries,tenant,member,asOf) {
  const dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  if(!tenant||!member||!dateOK(asOf)||!Array.isArray(entries))throw Error('補休來源未確認');
  const ids=new Set(),types=new Set(['accrual','usage','payout_transfer','adjustment','expiry']);
  for(const x of entries){
    if(!x.id||ids.has(x.id)||x.tenant_id!==tenant||x.member_id!==member||!types.has(x.entry_type)||
       !dateOK(x.effective_date)||!Number.isFinite(Number(x.hours))||Number(x.hours)===0||
       (x.entry_type==='accrual'&&Number(x.hours)<0)||x.expires_on&&(!dateOK(x.expires_on)||x.expires_on<x.effective_date))throw Error('補休明細與所選員工無法核對，未產生餘額');
    ids.add(x.id);
  }
  const seen=entries.filter(x=>x.effective_date<=asOf),sum=computeCompTimeBalance(seen,asOf);
  const claimed=seen.filter(e=>['usage','payout_transfer','expiry'].includes(e.entry_type)||e.entry_type==='adjustment'&&Number(e.hours)<0);
  const ambiguous=seen.some(a=>a.entry_type==='accrual'&&a.expires_on&&a.expires_on<asOf&&claimed.some(c=>c.effective_date>=a.effective_date&&(c.effective_date<=a.expires_on||c.entry_type==='expiry')));
  const negative=sum.accrued_hours+sum.adjustment_hours-sum.used_hours-sum.expired_hours-sum.payout_transfer_hours<-.00001;
  return {rows:seen.slice().sort((a,b)=>b.effective_date.localeCompare(a.effective_date)||String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id).localeCompare(String(a.id))),
    available:ambiguous||negative?null:sum.available_hours,reason:ambiguous?'舊明細有到期與扣用，無法唯一核對剩餘批次。':negative?'扣用超過可核對的已登錄時數。':'',sum};
}
