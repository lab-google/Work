/**
 * Work Monster (工作怪獸) — Interactive UI Panels for Extended PRD Modules
 * Non-intrusively appends collapsible <details data-prd-ui> panels to matching tabs
 * in /admin/, /employee/, and /mini/ without mutating existing app.js controls or trial state keys.
 */

import {
  taipeiDateKey,
  validateShiftShare,
  createShiftExchangeRecord,
  respondShiftExchange,
  reviewShiftExchange,
  evaluateMemberQualifications,
  scheduleEmploymentLifecycleEvent,
  applyDueEmploymentEvents,
  computeCompTimeBalance,
  evaluateLaborComplianceRules,
  buildPayrollHandoffExport,
  isWithinQuietHours,
  validateTenantBranding,
  buildFieldExceptionPunch
} from './prd-modules.mjs';

const EXT_STORAGE_KEY = 'wm_prd_ext_trial_v1';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createDefaultExtState() {
  return {
    skills: [
      { id: 'sk-food-hygiene', name: '食品從業人員體檢', category: 'certification', requires_expiry: true, expiry_warn_days: 30, active: true },
      { id: 'sk-first-aid', name: '急救人員證照', category: 'license', requires_expiry: true, expiry_warn_days: 30, active: true }
    ],
    memberSkills: [],
    employmentEvents: [],
    compTimeLedger: [
      { id: 'ct-seed-1', member_id: 'trial-emp', entry_type: 'accrual', hours: 4, effective_date: '2026-12-01', expires_on: '2027-06-01', note: '核准加班轉補休（示範）' }
    ],
    laborRules: { labor_regime: 'standard', min_rest_minutes: 660, max_consecutive_days: 6, max_weekly_hours: 40 },
    branding: { brand_display_name: '', brand_logo_url: '', brand_primary_color: '' },
    quietHours: { enabled: false, startHHMM: '22:00', endHHMM: '07:00' },
    shiftShares: [],
    shiftExchanges: [],
    fieldPunches: []
  };
}

function readExtState() {
  try {
    const raw = localStorage.getItem(EXT_STORAGE_KEY);
    if (!raw) return createDefaultExtState();
    return { ...createDefaultExtState(), ...JSON.parse(raw) };
  } catch {
    return createDefaultExtState();
  }
}

function writeExtState(state) {
  try {
    localStorage.setItem(EXT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

function readTrialWorkspace() {
  try {
    const raw = localStorage.getItem('wm_work_trial_v4');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function activeTabId() {
  return document.querySelector('#nav button.active')?.dataset?.tab || 'overview';
}

function isAdminSurface() {
  return document.documentElement.dataset.wmEntry === 'workspace' || location.pathname.includes('/admin');
}

function applyTenantBrandingVisual(branding) {
  if (!branding) return;
  if (branding.brand_primary_color && /^#[0-9A-Fa-f]{6}$/.test(branding.brand_primary_color)) {
    document.documentElement.style.setProperty('--wm-tenant-primary', branding.brand_primary_color);
  }
  if (branding.brand_display_name) {
    const titleEl = document.querySelector('.brand b');
    if (titleEl && !titleEl.dataset.wmOrigTitle) titleEl.dataset.wmOrigTitle = titleEl.textContent;
    if (titleEl) titleEl.textContent = branding.brand_display_name;
  }
}

function renderPanelShell(id, title, badge, bodyHtml) {
  return `
    <details class="card wf-prd-panel" data-prd-ui="${esc(id)}" style="margin-top:16px">
      <summary style="cursor:pointer;font-weight:600;display:flex;align-items:center;justify-content:space-between;gap:8px">
        <span>${esc(title)}</span>
        <span class="pill" style="font-size:12px">${esc(badge)}</span>
      </summary>
      <div style="margin-top:12px">${bodyHtml}</div>
    </details>
  `;
}

export function renderAdminEmployeesPanels(state, ws) {
  const members = (ws?.members || []).filter(m => m.status === 'active');
  const memberOptions = members.map(m => `<option value="${esc(m.id)}">${esc(m.display_name || m.id)}</option>`).join('')
    || '<option value="trial-emp">示範員工</option>';
  const skillOptions = state.skills.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');

  const skillRows = state.memberSkills.map(ms => {
    const sk = state.skills.find(s => s.id === ms.skill_id);
    const mem = members.find(m => m.id === ms.member_id);
    const check = evaluateMemberQualifications({
      skillDefinitions: state.skills,
      memberSkills: [ms],
      requiredSkillIds: [ms.skill_id],
      shiftDate: taipeiDateKey(Date.now())
    });
    const statusText = !check.qualified ? '已過期' : check.expiringSoonSkills.length ? '即將到期' : '有效';
    return `<li>${esc(mem?.display_name || ms.member_id)} — ${esc(sk?.name || ms.skill_id)}（效期：${esc(ms.expires_on || '永久')}｜${esc(statusText)}）</li>`;
  }).join('') || '<li class="muted">尚未登錄員工證照</li>';

  const skillsHtml = `
    <p class="muted">管理企業技能／證照定義與員工效期，供排班前自動核對資格（PRD HR-ORG-05 / ORG-14）。</p>
    <form data-prd-form="add_skill" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
      <input name="name" required maxlength="80" placeholder="新增技能或證照名稱（如：丙級廚師證）" />
      <label style="display:inline-flex;align-items:center;gap:4px"><input type="checkbox" name="requires_expiry" checked /> 需效期</label>
      <button type="submit" class="btn small">新增定義</button>
    </form>
    <form data-prd-form="assign_skill" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
      <select name="member_id">${memberOptions}</select>
      <select name="skill_id">${skillOptions}</select>
      <input type="date" name="expires_on" aria-label="到期日" />
      <button type="submit" class="btn small primary">登錄員工證照</button>
    </form>
    <ul style="margin:6px 0 0 18px">${skillRows}</ul>
    <div data-prd-msg="skills" class="muted" role="status" style="margin-top:6px"></div>
  `;

  const eventRows = state.employmentEvents.map(ev => {
    const mem = (ws?.members || []).find(m => m.id === ev.member_id);
    const blocker = ev.handover_snapshot?.has_blockers
      ? `（交接提醒：下屬 ${ev.handover_snapshot.active_subordinates || 0}、未來班 ${ev.handover_snapshot.future_published_shifts || 0}、待審 ${ev.handover_snapshot.pending_requests || 0}）`
      : '（無交接阻礙）';
    return `<li>${esc(ev.effective_date)} · ${esc(mem?.display_name || ev.member_id)} · ${esc(ev.event_type)} · [${esc(ev.status)}] ${esc(blocker)}</li>`;
  }).join('') || '<li class="muted">尚無排程中的離職／留停／復職異動</li>';

  const lifecycleHtml = `
    <p class="muted">排程未來生效之離職、留停與復職異動，自動檢查未結交接項目並完整保留法定歷史（PRD HR-ORG-03 / ORG-15）。</p>
    <form data-prd-form="schedule_lifecycle" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
      <select name="member_id">${memberOptions}</select>
      <select name="event_type">
        <option value="leave_of_absence">留職停薪</option>
        <option value="resign">離職</option>
        <option value="reinstate">復職</option>
      </select>
      <input type="date" name="effective_date" required value="${esc(taipeiDateKey(Date.now() + 86400000))}" />
      <input name="reason" maxlength="200" placeholder="異動說明（選填）" />
      <button type="submit" class="btn small primary">排程異動並檢查交接</button>
      <button type="button" class="btn small" data-prd-action="apply_due_lifecycle">套用到期異動</button>
    </form>
    <ul style="margin:6px 0 0 18px">${eventRows}</ul>
    <div data-prd-msg="lifecycle" class="muted" role="status" style="margin-top:6px"></div>
  `;

  return (
    renderPanelShell('skills', '技能與證照管理（PRD HR-ORG-05）', `${state.skills.length} 項定義`, skillsHtml) +
    renderPanelShell('lifecycle', '未來生效人事異動排程（PRD HR-ORG-03 / ORG-15）', `${state.employmentEvents.length} 筆排程`, lifecycleHtml)
  );
}

export function renderAdminSchedulePanel(state, ws) {
  const members = (ws?.members || []).filter(m => m.status === 'active');
  const memberOptions = members.map(m => `<option value="${esc(m.id)}">${esc(m.display_name || m.id)}</option>`).join('')
    || '<option value="trial-emp">示範員工</option>';
  const r = state.laborRules;
  const html = `
    <p class="muted">依企業適用勞動制度檢查連續工作日、班間最低休息與週工時（行政預警，須經法遵確認，PRD HR-SCH-05 / SCH-20）。</p>
    <form data-prd-form="check_compliance" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
      <select name="member_id">${memberOptions}</select>
      <select name="labor_regime">
        <option value="standard" ${r.labor_regime === 'standard' ? 'selected' : ''}>一般工時制</option>
        <option value="two_week_flex" ${r.labor_regime === 'two_week_flex' ? 'selected' : ''}>二週變形工時</option>
        <option value="four_week_flex" ${r.labor_regime === 'four_week_flex' ? 'selected' : ''}>四週變形工時</option>
        <option value="eight_week_flex" ${r.labor_regime === 'eight_week_flex' ? 'selected' : ''}>八週變形工時</option>
      </select>
      <input type="number" name="min_rest_minutes" min="0" max="1440" value="${esc(r.min_rest_minutes)}" style="width:96px" title="班間最低休息(分)" />
      <input type="number" name="max_consecutive_days" min="1" max="14" value="${esc(r.max_consecutive_days)}" style="width:76px" title="連續上班上限(天)" />
      <button type="submit" class="btn small primary">執行排班法遵檢核</button>
    </form>
    <div data-prd-msg="compliance" class="muted" role="status"></div>
  `;
  return renderPanelShell('compliance', '排班資格與勞動法遵檢核（PRD HR-SCH-05 / SCH-20）', r.labor_regime, html);
}

export function renderAdminReportsPanel(state) {
  const summary = computeCompTimeBalance(state.compTimeLedger, taipeiDateKey(Date.now()));
  const html = `
    <p class="muted">追蹤不可變加班補休帳本，並匯出標準薪資系統介接檔（標註為行政試算，不等同正式核薪，PRD HR-LVE-05 / HR-RPT-06）。</p>
    <p><strong>目前可用補休：</strong>${summary.available_hours} 小時（累計 ${summary.accrued_hours}｜已用 ${summary.used_hours}｜已過期 ${summary.expired_hours}）</p>
    <form data-prd-form="add_comp_time" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
      <select name="entry_type">
        <option value="accrual">加班轉補休（+）</option>
        <option value="usage">使用補休（-）</option>
        <option value="payout_transfer">到期轉加班費（-）</option>
      </select>
      <input type="number" name="hours" step="0.5" min="0.5" max="24" value="2" required style="width:88px" />
      <input name="note" maxlength="120" placeholder="備註（選填）" />
      <button type="submit" class="btn small">登錄補休帳本</button>
      <button type="button" class="btn small primary" data-prd-action="export_payroll_handoff">下載薪資介接 CSV</button>
    </form>
    <div data-prd-msg="comp_time" class="muted" role="status"></div>
  `;
  return renderPanelShell('comp_time', '加班補休帳本與薪資介接匯出（PRD HR-LVE-05 / HR-RPT-06）', `可用 ${summary.available_hours}h`, html);
}

export function renderAdminSettingsPanel(state) {
  const b = state.branding;
  const q = state.quietHours;
  const html = `
    <p class="muted">設定企業自訂品牌識別與通知靜音時段（支援跨午夜，如 22:00–07:00，PRD HR-ATT-08 / OPS-08）。</p>
    <form data-prd-form="save_brand_quiet" style="display:grid;gap:8px;max-width:520px">
      <input name="displayName" maxlength="80" value="${esc(b.brand_display_name)}" placeholder="企業品牌顯示名稱" />
      <input name="logoUrl" maxlength="300" value="${esc(b.brand_logo_url)}" placeholder="LOGO 網址（僅接受 https:// 或相對路徑）" />
      <input name="primaryColor" maxlength="7" value="${esc(b.brand_primary_color)}" placeholder="主色色碼（例如 #1D4ED8）" />
      <label style="display:inline-flex;align-items:center;gap:6px">
        <input type="checkbox" name="quietEnabled" ${q.enabled ? 'checked' : ''} /> 啟用通知靜音時段
      </label>
      <div style="display:flex;gap:8px;align-items:center">
        <input type="time" name="quietStart" value="${esc(q.startHHMM)}" /> 至 <input type="time" name="quietEnd" value="${esc(q.endHHMM)}" />
      </div>
      <div><button type="submit" class="btn small primary">儲存品牌與靜音設定</button></div>
    </form>
    <div data-prd-msg="brand_quiet" class="muted" role="status" style="margin-top:6px"></div>
  `;
  return renderPanelShell('brand_quiet', '企業品牌與通知靜音時段（PRD HR-ATT-08 / OPS-08）', q.enabled ? `${q.startHHMM}-${q.endHHMM}` : '未啟用靜音', html);
}

export function renderEmployeeSchedulePanel(state) {
  const list = state.shiftExchanges.map(ex =>
    `<li>${esc(ex.exchange_mode === 'handoff' ? '代班' : '換班')} · 狀態：<strong>${esc(ex.status)}</strong> · 說明：${esc(ex.reason || '無')}</li>`
  ).join('') || '<li class="muted">尚無三方換班／代班紀錄</li>';
  const html = `
    <p class="muted">正式三方流程：班次持有人顯式分享 → 受邀同事同意／拒絕 → 授權主管核准後才變更正式班表（PRD HR-SCH-06 / SCH-16~18）。</p>
    <ul style="margin:6px 0 0 18px">${list}</ul>
    <div data-prd-msg="exchange" class="muted" role="status" style="margin-top:6px"></div>
  `;
  return renderPanelShell('exchange', '三方顯式分享換班／代班（PRD HR-SCH-06 / SCH-16~18）', `${state.shiftExchanges.length} 筆`, html);
}

export function renderEmployeePunchPanel(state) {
  const recent = state.fieldPunches.slice(-3).reverse().map(p =>
    `<li>[${esc(p.punch_type)}] ${esc(p.field_site_note)}（外勤例外，未覆寫原始紀錄）</li>`
  ).join('') || '<li class="muted">尚無外勤例外打卡紀錄</li>';
  const html = `
    <p class="muted">外勤或無固定門市定位時，可填寫外勤地點與任務說明進行例外打卡註記，不強制額外個資、不偽造 GPS（PRD HR-ATT-09）。</p>
    <form data-prd-form="field_punch" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
      <select name="punch_type">
        <option value="in">外勤上班打卡</option>
        <option value="out">外勤下班打卡</option>
      </select>
      <input name="field_site_note" required maxlength="200" placeholder="外勤地點或任務說明（必填）" style="min-width:220px" />
      <button type="submit" class="btn small primary">送出外勤例外打卡</button>
    </form>
    <ul style="margin:6px 0 0 18px">${recent}</ul>
    <div data-prd-msg="field_punch" class="muted" role="status" style="margin-top:6px"></div>
  `;
  return renderPanelShell('field_punch', '外勤例外打卡註記（PRD HR-ATT-09）', `${state.fieldPunches.length} 筆`, html);
}

function mountPanels() {
  const container = document.getElementById('appContent');
  if (!container || container.querySelector('.loading')) return;
  const tab = activeTabId();
  const state = readExtState();
  const ws = readTrialWorkspace();
  applyTenantBrandingVisual(state.branding);

  let html = '';
  if (isAdminSurface()) {
    if (tab === 'employees') html = renderAdminEmployeesPanels(state, ws);
    else if (tab === 'schedule') html = renderAdminSchedulePanel(state, ws);
    else if (tab === 'reports') html = renderAdminReportsPanel(state);
    else if (tab === 'settings') html = renderAdminSettingsPanel(state);
  } else {
    if (tab === 'schedule') html = renderEmployeeSchedulePanel(state);
    else if (tab === 'punch') html = renderEmployeePunchPanel(state);
  }

  let host = container.querySelector('#wfPrdExtensionPanel');
  if (!html) {
    if (host) host.remove();
    return;
  }
  if (!host) {
    host = document.createElement('section');
    host.id = 'wfPrdExtensionPanel';
    host.setAttribute('aria-label', 'PRD 進階功能模組');
    container.appendChild(host);
  }
  if (host.dataset.renderedTab !== tab || host.dataset.renderedCount !== String(JSON.stringify(state).length)) {
    host.innerHTML = html;
    host.dataset.renderedTab = tab;
    host.dataset.renderedCount = String(JSON.stringify(state).length);
  }
}

function bindEvents() {
  document.addEventListener('submit', event => {
    const form = event.target?.closest?.('form[data-prd-form]');
    if (!form) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const kind = form.dataset.prdForm;
    const fd = new FormData(form);
    const state = readExtState();
    const ws = readTrialWorkspace();
    try {
      if (kind === 'add_skill') {
        const name = String(fd.get('name') || '').trim();
        if (!name) throw new Error('請輸入技能名稱');
        state.skills.push({
          id: 'sk-' + Date.now(),
          name,
          category: 'certification',
          requires_expiry: form.elements.namedItem('requires_expiry')?.checked ?? true,
          expiry_warn_days: 30,
          active: true
        });
        writeExtState(state);
        mountPanels();
        const msg = document.querySelector('[data-prd-msg="skills"]');
        if (msg) msg.textContent = `已新增技能定義「${name}」`;
      } else if (kind === 'assign_skill') {
        const memberId = String(fd.get('member_id') || '');
        const skillId = String(fd.get('skill_id') || '');
        const expiresOn = String(fd.get('expires_on') || '') || null;
        state.memberSkills = state.memberSkills.filter(x => !(x.member_id === memberId && x.skill_id === skillId));
        state.memberSkills.push({ member_id: memberId, skill_id: skillId, expires_on: expiresOn });
        writeExtState(state);
        mountPanels();
        const msg = document.querySelector('[data-prd-msg="skills"]');
        if (msg) msg.textContent = '已更新員工技能與效期';
      } else if (kind === 'schedule_lifecycle') {
        const memberId = String(fd.get('member_id') || '');
        const target = (ws?.members || []).find(m => m.id === memberId) || { id: memberId, tenant_id: 'demo', role: 'employee', status: 'active' };
        const ev = scheduleEmploymentLifecycleEvent({
          actorMember: { id: 'actor-hr', tenant_id: target.tenant_id || 'demo', role: 'hr', status: 'active' },
          targetMember: target,
          eventType: String(fd.get('event_type') || 'leave_of_absence'),
          effectiveDate: String(fd.get('effective_date') || ''),
          reason: String(fd.get('reason') || ''),
          workspace: ws || {}
        });
        state.employmentEvents.push({ ...ev, id: 'ev-' + Date.now() });
        writeExtState(state);
        mountPanels();
        const msg = document.querySelector('[data-prd-msg="lifecycle"]');
        if (msg) msg.textContent = ev.handover_snapshot?.has_blockers ? '已排程異動（注意：尚有未結交接項目）' : '已排程異動（無交接阻礙）';
      } else if (kind === 'check_compliance') {
        const memberId = String(fd.get('member_id') || '');
        state.laborRules = {
          labor_regime: String(fd.get('labor_regime') || 'standard'),
          min_rest_minutes: Number(fd.get('min_rest_minutes') || 660),
          max_consecutive_days: Number(fd.get('max_consecutive_days') || 6),
          max_weekly_hours: 40
        };
        writeExtState(state);
        const shifts = (ws?.shifts || []).filter(s => s.member_id === memberId);
        const report = evaluateLaborComplianceRules({ shifts, rules: state.laborRules });
        const msg = document.querySelector('[data-prd-msg="compliance"]');
        if (msg) {
          msg.textContent = report.warnings.length
            ? `檢出 ${report.warnings.length} 項提醒：${report.warnings.map(w => w.message).join('；')}`
            : '所選員工目前排班未檢出違反設定門檻（仍須依適用制度法遵確認）。';
        }
      } else if (kind === 'add_comp_time') {
        state.compTimeLedger.push({
          id: 'ct-' + Date.now(),
          member_id: 'trial-emp',
          entry_type: String(fd.get('entry_type') || 'accrual'),
          hours: Number(fd.get('hours') || 0),
          effective_date: taipeiDateKey(Date.now()),
          note: String(fd.get('note') || '')
        });
        writeExtState(state);
        mountPanels();
        const msg = document.querySelector('[data-prd-msg="comp_time"]');
        if (msg) msg.textContent = '已登錄補休帳本異動';
      } else if (kind === 'save_brand_quiet') {
        const branding = validateTenantBranding({
          displayName: String(fd.get('displayName') || ''),
          logoUrl: String(fd.get('logoUrl') || ''),
          primaryColor: String(fd.get('primaryColor') || '')
        });
        state.branding = branding;
        state.quietHours = {
          enabled: form.elements.namedItem('quietEnabled')?.checked ?? false,
          startHHMM: String(fd.get('quietStart') || '22:00'),
          endHHMM: String(fd.get('quietEnd') || '07:00')
        };
        writeExtState(state);
        applyTenantBrandingVisual(branding);
        const nowHHMM = new Date(Date.now() + 8 * 3600000).toISOString().slice(11, 16);
        const quietNow = isWithinQuietHours({ ...state.quietHours, currentHHMM: nowHHMM });
        const msg = document.querySelector('[data-prd-msg="brand_quiet"]');
        if (msg) msg.textContent = `設定已儲存（目前台灣時間 ${nowHHMM}，${quietNow ? '處於靜音時段' : '非靜音時段'}）`;
      } else if (kind === 'field_punch') {
        const payload = buildFieldExceptionPunch({
          memberId: 'trial-emp',
          branchId: null,
          punchType: String(fd.get('punch_type') || 'in'),
          fieldSiteNote: String(fd.get('field_site_note') || ''),
          idempotencyKey: 'fp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
        });
        state.fieldPunches.push(payload);
        writeExtState(state);
        mountPanels();
        const msg = document.querySelector('[data-prd-msg="field_punch"]');
        if (msg) msg.textContent = '外勤例外打卡註記已記錄';
      }
    } catch (error) {
      const msg = form.parentElement?.querySelector('[data-prd-msg]');
      if (msg) msg.textContent = error instanceof Error ? error.message : '操作失敗';
    }
  }, true);

  document.addEventListener('click', event => {
    const btn = event.target?.closest?.('[data-prd-action]');
    if (!btn) return;
    const action = btn.dataset.prdAction;
    const state = readExtState();
    const ws = readTrialWorkspace();
    if (action === 'apply_due_lifecycle') {
      const res = applyDueEmploymentEvents({
        events: state.employmentEvents,
        members: ws?.members || [],
        todayTaipei: taipeiDateKey(Date.now())
      });
      state.employmentEvents = res.events;
      writeExtState(state);
      mountPanels();
      const msg = document.querySelector('[data-prd-msg="lifecycle"]');
      if (msg) msg.textContent = `已檢查到期異動，本次套用 ${res.appliedCount} 筆`;
    } else if (action === 'export_payroll_handoff') {
      const comp = computeCompTimeBalance(state.compTimeLedger, taipeiDateKey(Date.now()));
      const rows = (ws?.members || [{ employee_code: 'W001', display_name: '示範員工' }]).map(m => ({
        employee_code: m.employee_code || '',
        display_name: m.display_name || '',
        regular_hours_estimate: 160,
        overtime_hours_approved: 0,
        paid_leave_hours: 0,
        unpaid_leave_hours: 0,
        comp_time_available_hours: comp.available_hours,
        unpaired_punch_days: 0
      }));
      const handoff = buildPayrollHandoffExport({
        tenantId: ws?.tenant?.id || 'demo',
        periodLabel: taipeiDateKey(Date.now()).slice(0, 7),
        rows
      });
      const blob = new Blob([handoff.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `work-payroll-handoff-${handoff.period}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const msg = document.querySelector('[data-prd-msg="comp_time"]');
      if (msg) msg.textContent = `已匯出 ${handoff.row_count} 筆薪資介接 CSV（行政試算）`;
    }
  });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let timer = null;
  const scheduleMount = () => {
    clearTimeout(timer);
    timer = setTimeout(mountPanels, 60);
  };
  bindEvents();
  const observer = new MutationObserver(scheduleMount);
  const start = () => {
    const appEl = document.getElementById('appContent');
    if (appEl) observer.observe(appEl, { childList: true });
    scheduleMount();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}
