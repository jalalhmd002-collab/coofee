// ═══ دفتر المقهى ═══ 11-extras.js — تذكير النسخ، تقرير اليوم، نقص المخزون، الأكثر مبيعاً
// (مقسوم من app.js — الأسطر 5342-5518)

// ─── End Period Close ───────────────────────────────────────────────────────

// ─── النسخ الاحتياطي: تذكير أسبوعي ──────────────────────────────────────────

const LAST_BACKUP_KEY = "cafe-pos-last-backup-at";
const BACKUP_SNOOZE_KEY = "cafe-pos-backup-snooze-until";

function workspaceClone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function workspaceBackupBundle() {
  if (!workspaceRegistry) workspaceRegistry = loadWorkspaceRegistry();
  const profiles = Object.create(null);
  const manifest = [];
  const missingProfiles = [];
  for (const profile of workspaceRegistry.profiles) {
    const activeState = combinedWorkspaceMode ? combinedWorkspaceReturnState : state;
    const parsed = (profile.id === workspaceRegistry.activeId && !profile.archived
      ? workspaceClone(activeState) : cafeStorage.snapshot(profile.id)) || await recoverWorkspaceState(profile);
    if (parsed) {
      profiles[profile.id] = parsed;
      manifest.push({
        id: profile.id,
        name: profile.name,
        archived: Boolean(profile.archived),
        invoices: Array.isArray(parsed.invoices) ? parsed.invoices.length : 0,
        purchases: Array.isArray(parsed.purchases) ? parsed.purchases.length : 0,
        customers: Array.isArray(parsed.customers) ? parsed.customers.length : 0,
        workers: Array.isArray(parsed.workers) ? parsed.workers.length : 0
      });
    } else {
      missingProfiles.push({ id: profile.id, name: profile.name });
    }
  }
  return {
    registry: workspaceClone(workspaceRegistry),
    profiles,
    manifest,
    missingProfiles,
    complete: missingProfiles.length === 0 && Object.keys(profiles).length === workspaceRegistry.profiles.length
  };
}

async function restoreWorkspaceBackupBundle(bundle) {
  if (!bundle?.registry || !bundle?.profiles) return false;
  const registry = normalizeWorkspaceRegistry(bundle.registry);
  const profiles = Object.create(null);
  for (const profile of registry.profiles) {
    const profileState = Object.hasOwn(bundle.profiles, profile.id) && bundle.profiles[profile.id];
    if (!cafeStorageSchema.isLegacyState(profileState)) throw new Error(`بيانات ملف «${profile.name}» مفقودة من النسخة.`);
    profiles[profile.id] = normalizeState(profileState);
  }
  if (registry.profiles.find(({ id }) => id === registry.activeId)?.archived) {
    registry.activeId = registry.profiles.find((profile) => !profile.archived)?.id || registry.activeId;
  }
  await cafeStorage.replace(registry, profiles);
  workspaceRegistry = registry;
  saveWorkspaceRegistry();
  return true;
}

function renderWorkspaceSwitcher() {
  if (!els.workspaceProfileSelect) return;
  if (!workspaceRegistry) workspaceRegistry = loadWorkspaceRegistry();
  els.workspaceProfileSelect.innerHTML = workspaceRegistry.profiles.map((profile) => `
    <option value="${escapeAttr(profile.id)}">${escapeHtml(profile.name)}${profile.archived ? " (قديم)" : " (حالي)"}</option>
  `).join("");
  els.workspaceProfileSelect.value = workspaceRegistry.activeId;
  els.workspaceProfileSelect.disabled = combinedWorkspaceMode;
  if (els.workspaceCreateButton) {
    els.workspaceCreateButton.hidden = true;
    els.workspaceCreateButton.disabled = true;
  }
  if (els.workspaceListButton) els.workspaceListButton.disabled = combinedWorkspaceMode;
  if (els.workspaceReadonlyBanner) els.workspaceReadonlyBanner.hidden = !workspaceIsReadOnly();
  const readonlyTitle = document.getElementById("workspaceReadonlyTitle");
  const readonlyText = document.getElementById("workspaceReadonlyText");
  const combinedExitButton = document.getElementById("workspaceCombinedExitButton");
  if (readonlyTitle) readonlyTitle.textContent = combinedWorkspaceMode ? "عرض مجمّع لكل ملفات العمل" : "أنت داخل ملف قديم للعرض فقط";
  if (readonlyText) readonlyText.textContent = combinedWorkspaceMode
    ? "كل العملاء والأصناف والفواتير والمشتريات والعمال والشركاء من جميع الملفات ظاهرة معاً. تنقّل بين الصفحات كالمعتاد؛ العرض للقراءة فقط."
    : "يمكنك البحث والطباعة ومراجعة كل البيانات، لكن التسجيل محفوظ للملف الحالي.";
  if (combinedExitButton) combinedExitButton.hidden = !combinedWorkspaceMode;
  document.body.classList.toggle("is-workspace-readonly", workspaceIsReadOnly());
}

function combinedWorkspaceRecordKey(record, index) {
  return String(record?.id || record?.number || `${record?.createdAt || record?.date || ""}-${index}`);
}

function combinedWorkspaceEntityKey(entity, index, kind) {
  const id = String(entity?.id || "").trim();
  if (id) return `id:${id}`;
  const name = String(entity?.name || entity?.supplier || "").trim().toLowerCase();
  return name ? `name:${name}` : `${kind}:${index}`;
}

function mergeWorkspaceEntities(profileStates, key) {
  const merged = new Map();
  profileStates.forEach(({ profile, state: profileState }) => {
    (profileState[key] || []).forEach((entity, index) => {
      const entityKey = combinedWorkspaceEntityKey(entity, index, key);
      const previous = merged.get(entityKey) || {};
      merged.set(entityKey, {
        ...previous,
        ...workspaceClone(entity),
        sourceWorkspaceId: profile.id,
        sourceWorkspaceName: profile.name
      });
    });
  });
  return Array.from(merged.values());
}

async function openCombinedWorkspaceView() {
  if (combinedWorkspaceMode) return;
  if (!workspaceRegistry) workspaceRegistry = loadWorkspaceRegistry();
  await persistStateNow({ backup: true });
  combinedWorkspaceReturnState = workspaceClone(state);
  const profileStates = [];
  for (const profile of workspaceRegistry.profiles) {
    let profileState = null;
    if (profile.id === workspaceRegistry.activeId) profileState = workspaceClone(state);
    else {
      profileState = cafeStorage.snapshot(profile.id) || await recoverWorkspaceState(profile);
    }
    if (profileState) profileStates.push({ profile, state: profileState });
  }
  profileStates.sort((a, b) => new Date(a.profile.createdAt || 0) - new Date(b.profile.createdAt || 0));
  const merged = workspaceClone(state);
  const listKeys = [
    "invoices", "purchases", "expenses", "workerConsumptions", "workerTransactions", "workerLeaves",
    "inventoryCounts", "inventoryWaste", "periodCloses", "cashAdjustments", "cashTransfers",
    "ownerWithdrawals", "partnerFundingTransactions", "supplierPayments", "supplierTransactions", "auditLog"
  ];
  listKeys.forEach((key) => {
    const seen = new Set();
    merged[key] = profileStates.flatMap(({ profile, state: profileState }) => (profileState[key] || []).map((record) => ({
      ...workspaceClone(record), sourceWorkspaceId: profile.id, sourceWorkspaceName: profile.name
    }))).filter((record, index) => {
      const recordKey = combinedWorkspaceRecordKey(record, index);
      if (seen.has(recordKey)) return false;
      seen.add(recordKey);
      return true;
    });
  });
  ["customers", "workers", "menu", "combos", "partners", "customerPrices", "manualPurchaseInventoryItems"].forEach((key) => {
    merged[key] = mergeWorkspaceEntities(profileStates, key);
  });
  merged.tableNames = profileStates.reduce((result, entry) => ({ ...result, ...workspaceClone(entry.state.tableNames || {}) }), {});
  merged.workspaceSources = profileStates.map(({ profile, state: profileState }) => ({
    id: profile.id,
    name: profile.name,
    archived: Boolean(profile.archived),
    invoices: Number(profileState.invoices?.length || 0),
    purchases: Number(profileState.purchases?.length || 0),
    customers: Number(profileState.customers?.length || 0),
    workers: Number(profileState.workers?.length || 0)
  }));
  merged.openOrders = {};
  merged.view = "reports";
  combinedWorkspaceMode = true;
  state = merged;
  closeWorkspaceListModal();
  renderWorkspaceSwitcher();
  render();
  showToast(`تم جمع كل البيانات من ${profileStates.length} ملفات. يمكنك فتح أي صفحة للمراجعة.`);
}

function exitCombinedWorkspaceView() {
  if (!combinedWorkspaceMode || !combinedWorkspaceReturnState) return;
  state = combinedWorkspaceReturnState;
  combinedWorkspaceReturnState = null;
  combinedWorkspaceMode = false;
  lastSavedSerialized = JSON.stringify(state);
  renderWorkspaceSwitcher();
  render();
  showToast("تم الرجوع إلى ملف العمل الحالي.");
}

async function openWorkspaceListModal() {
  if (!els.workspaceListModal || !els.workspaceProfileList) return;
  if (!workspaceRegistry) workspaceRegistry = loadWorkspaceRegistry();
  els.workspaceListModal.hidden = false;
  els.workspaceProfileList.innerHTML = '<div class="empty-state">جاري تحميل ملفات العمل...</div>';
  const cards = [];
  for (const profile of workspaceRegistry.profiles) {
    let profileState = null;
    if (profile.id === workspaceRegistry.activeId) profileState = state;
    else {
      profileState = cafeStorage.snapshot(profile.id) || await recoverWorkspaceState(profile);
    }
    const active = profile.id === workspaceRegistry.activeId;
    cards.push(`
      <article class="workspace-profile-card ${active ? "is-active" : ""}">
        <div class="workspace-profile-head">
          <div><strong>${escapeHtml(profile.name)}</strong><small>${active ? "مفتوح الآن" : profile.archived ? "ملف قديم للعرض" : "ملف عمل"}</small></div>
          <span class="workspace-profile-status ${active ? "is-current" : ""}">${active ? "الحالي" : "قديم"}</span>
        </div>
        <div class="workspace-profile-stats">
          <span><b>${quantityText(profileState?.invoices?.length || 0)}</b> فاتورة</span>
          <span><b>${quantityText(profileState?.purchases?.length || 0)}</b> مشتريات</span>
          <span><b>${quantityText(profileState?.customers?.length || 0)}</b> عميل</span>
          <span><b>${quantityText(profileState?.workers?.length || 0)}</b> عمال</span>
        </div>
        <button class="${active ? "secondary-button" : "primary-button"}" type="button" data-open-workspace-profile="${escapeAttr(profile.id)}" ${active ? "disabled" : ""}>${active ? "مفتوح الآن" : "فتح الملف"}</button>
      </article>`);
  }
  els.workspaceProfileList.innerHTML = cards.join("") || '<div class="empty-state">لا توجد ملفات عمل محفوظة.</div>';
}

function closeWorkspaceListModal() {
  if (els.workspaceListModal) els.workspaceListModal.hidden = true;
}

function openWorkspaceCreateModal() {
  if (!isManagerMode()) return;
  showToast("تم إيقاف الملفات الجديدة. استمر بالتسجيل في الملف الرئيسي حتى تبقى الحسبة موحدة.");
  return;
  /* محفوظ للتوافق مع النسخ السابقة، ولا يُفتح من الواجهة. */
  if (workspaceIsReadOnly()) {
    showToast("ارجع إلى ملف العمل الحالي قبل إنشاء ملف جديد.");
    return;
  }
  els.workspaceCreateModal.hidden = false;
  els.workspaceNameInput.value = `العمل الجديد ${new Date().getFullYear()}`;
  setTimeout(() => { els.workspaceNameInput.focus(); els.workspaceNameInput.select(); }, 0);
}

function closeWorkspaceCreateModal() {
  els.workspaceCreateModal.hidden = true;
}

function continuationWorkspaceState() {
  const now = new Date().toISOString();
  const today = todayDateInputValue();
  const cash = cashOnHand();
  const inventory = typeof purchaseInventoryItems === "function" ? purchaseInventoryItems() : [];
  const supplierOpenings = typeof supplierBalances === "function" ? supplierBalances() : [];
  const next = defaultState();

  next.workspaceStartedAt = now;
  next.businessName = state.businessName;
  next.theme = state.theme;
  next.appPin = state.appPin;
  next.printSize = state.printSize;
  next.autoBackup = state.autoBackup;
  next.autoBackupTime = state.autoBackupTime;
  next.tableCount = state.tableCount;
  next.tableNames = workspaceClone(state.tableNames || {});
  next.lowStockThreshold = state.lowStockThreshold;
  next.loyalty = workspaceClone(state.loyalty || next.loyalty);
  next.menu = workspaceClone(state.menu || []);
  next.combos = workspaceClone(state.combos || []);
  next.customerPrices = workspaceClone(state.customerPrices || []);
  next.customers = (state.customers || []).map((customer) => ({
    ...workspaceClone(customer),
    openingBalance: Number(customer.balance || 0),
    openingTotalBilled: 0,
    openingTotalPaid: 0,
    balance: Number(customer.balance || 0),
    totalBilled: 0,
    totalPaid: 0,
    createdAt: customer.createdAt || now,
    updatedAt: now
  }));
  next.workers = (state.workers || []).map((worker) => {
    const account = workerMonthlyAccount(worker);
    const todaySalary = workerGrossSalaryForRange(worker, today, today);
    const openingDue = Number(account.due || 0) - Number(todaySalary || 0);
    return {
      ...workspaceClone(worker),
      openingDue,
      openingAccount: {
        due: openingDue,
        salary: Math.max(Number(account.salary || 0) - Number(todaySalary || 0), 0),
        advances: Number(account.advances || 0),
        salaryPaid: Number(account.salaryPaid || 0),
        paymentIn: Number(account.paymentIn || 0),
        salaryDeductions: Number(account.drinkStats?.salaryDeductions || 0),
        sourceWorkspace: activeWorkspaceProfile()?.name || "الملف السابق",
        transferredAt: now
      },
      periodFrom: today,
      periodTo: "",
      salaryHistory: [{ from: today, salary: Number(worker.salary || 0) }]
    };
  });
  next.partners = workspaceClone(state.partners || []);
  next.partnerOpeningFunding = (state.partners || []).reduce((result, partner) => {
    result[partner.id] = Number(partnerFundingBalance(partner.id).outstandingRefundable || 0);
    return result;
  }, {});
  next.supplierOpeningBalances = supplierOpenings.map((supplier) => ({ supplier: supplier.supplier, owed: Number(supplier.owed || 0), createdAt: now }));
  next.manualPurchaseInventoryItems = inventory.filter((item) => Number(item.stockQty || 0) > 0.001).map((item) => ({
    id: uid("opening-stock"),
    name: item.name || item.rawName,
    stockQty: Number(item.stockQty || 0),
    stockUnit: item.stockUnit || "وحدة",
    purchaseUnit: item.purchaseUnit || item.stockUnit || "وحدة",
    cost: Number(item.lastPurchaseUnitCost || item.cost || 0),
    status: item.availabilityStatus || "active",
    note: "رصيد افتتاحي من ملف العمل السابق",
    createdAt: now,
    updatedAt: now
  }));
  next.openingCash = {
    cash: Number(cash.methods.cash.current || 0),
    bank: Number(cash.methods.bank.current || 0),
    wallet: Number(cash.methods.wallet.current || 0)
  };
  next.selectedTable = 1;
  next.view = "dashboard";
  next.auditLog = [{ id: uid("audit"), action: "workspace.opening", details: { source: activeWorkspaceProfile()?.name || "الملف السابق" }, createdAt: now }];
  return normalizeState(next);
}

async function repairActiveWorkerOpeningAccounts() {
  if (!workspaceRegistry) workspaceRegistry = loadWorkspaceRegistry();
  const active = activeWorkspaceProfile();
  if (!active || active.archived || workspaceRegistry.profiles.length < 2) return false;
  const needsRepair = (state.workers || []).some((worker) => !worker.openingAccount);
  if (!needsRepair) return false;

  const activeTime = new Date(active.createdAt || state.workspaceStartedAt || 0).getTime();
  const previous = workspaceRegistry.profiles
    .filter((profile) => profile.id !== active.id && profile.archived && new Date(profile.createdAt || 0).getTime() <= activeTime)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];
  if (!previous) return false;

  const stored = cafeStorage.snapshot(previous.id);
  if (!stored) return false;
  const previousState = normalizeState(stored);
  previousState.workspaceEndedAt ||= active.createdAt;

  const currentState = state;
  const transferDay = String(active.createdAt || state.workspaceStartedAt || new Date().toISOString()).slice(0, 10);
  state = previousState;
  const openings = new Map((previousState.workers || []).map((worker) => {
    const range = workerRangeFor(worker);
    range.maxDate = transferDay;
    if (range.maxDate < range.minDate) range.maxDate = range.minDate;
    const account = workerAccountForRange(worker, range);
    const transitionSalary = workerGrossSalaryForRange(worker, transferDay, transferDay);
    const due = Number(account.due || 0) - Number(transitionSalary || 0);
    return [worker.id, {
      due,
      salary: Math.max(Number(account.salary || 0) - Number(transitionSalary || 0), 0),
      advances: Number(account.advances || 0),
      salaryPaid: Number(account.salaryPaid || 0),
      paymentIn: Number(account.paymentIn || 0),
      salaryDeductions: Number(account.drinkStats?.salaryDeductions || 0),
      sourceWorkspace: previous.name,
      transferredAt: active.createdAt || new Date().toISOString()
    }];
  }));
  state = currentState;

  let repaired = 0;
  state.workers.forEach((worker) => {
    if (worker.openingAccount) return;
    const opening = openings.get(worker.id) || [...openings.entries()].find(([id]) => {
      const oldWorker = previousState.workers.find((entry) => entry.id === id);
      return oldWorker && oldWorker.name.trim().toLowerCase() === worker.name.trim().toLowerCase();
    })?.[1];
    if (!opening) return;
    worker.openingDue = opening.due;
    worker.openingAccount = opening;
    repaired += 1;
  });
  if (!repaired) return false;

  await saveState({ immediate: true, backup: true });
  render();
  showToast(`تمت مزامنة حساب ${repaired} عامل بين الملف القديم والجديد.`);
  return true;
}

async function recoverWorkspaceState(profile) {
  const snapshots = await backupSnapshots();
  const laterProfileTimes = workspaceRegistry.profiles
    .filter((entry) => new Date(entry.createdAt || 0) > new Date(profile.createdAt || 0))
    .map((entry) => new Date(entry.createdAt || 0).getTime());
  const cutoff = laterProfileTimes.length ? Math.min(...laterProfileTimes) : Date.now();

  for (const snapshot of snapshots) {
    let parsed;
    try { parsed = JSON.parse(snapshot.payload); } catch (error) { continue; }
    const bundled = parsed?.workspacesBundle?.profiles?.[profile.id];
    if (bundled) {
      const normalized = normalizeState(bundled);
      if (profile.id !== LEGACY_WORKSPACE_ID || normalized.purchases.length) return normalized;
    }
    const snapshotTime = new Date(snapshot.createdAt || 0).getTime();
    if (profile.id === LEGACY_WORKSPACE_ID && snapshotTime <= cutoff && !parsed.workspaceStartedAt) {
      const normalized = normalizeState(parsed);
      if (normalized.purchases.length) return normalized;
    }
  }
  return null;
}

async function activateWorkspace(profileId) {
  const profile = workspaceRegistry?.profiles.find((entry) => entry.id === profileId);
  if (!profile || profile.id === workspaceRegistry.activeId) return;
  await persistStateNow({ backup: false });
  const stored = cafeStorage.snapshot(profile.id) || await recoverWorkspaceState(profile);
  if (!stored) {
    els.workspaceProfileSelect.value = workspaceRegistry.activeId;
    showToast("تعذر استرجاع الملف القديم تلقائياً. لم يتم تغيير الملف الحالي.");
    return;
  }
  workspaceRegistry.activeId = profile.id;
  saveWorkspaceRegistry();
  state = normalizeState(stored);
  if (profile.archived) {
    state.view = "purchases";
    selectedPurchaseSection = "records";
    if (els.purchaseSearchInput) els.purchaseSearchInput.value = "";
    if (els.purchaseRecordFilterInput) els.purchaseRecordFilterInput.value = "all";
    if (els.purchaseExpensePurposeFilterInput) els.purchaseExpensePurposeFilterInput.value = "all";
    const dateFrom = document.getElementById("purchaseDateFromInput");
    const dateTo = document.getElementById("purchaseDateToInput");
    if (dateFrom) dateFrom.value = "";
    if (dateTo) dateTo.value = "";
  }
  lastSavedSerialized = JSON.stringify(state);
  selectedCustomerId = state.customers[0]?.id || null;
  selectedWorkerId = state.workers[0]?.id || null;
  lastClosedInvoice = state.invoices[0] || null;
  purchaseDraftItems = [];
  renderWorkspaceSwitcher();
  applyAppTheme();
  render();
  showToast(`تم فتح ${profile.name}.`);
}

async function openCustomerOpeningInvoices(customerId) {
  if (!workspaceRegistry) workspaceRegistry = loadWorkspaceRegistry();
  const currentProfile = activeWorkspaceProfile();
  const currentCustomer = getCustomer(customerId);
  if (!currentProfile || !currentCustomer) return;

  const currentTime = new Date(currentProfile.createdAt || state.workspaceStartedAt || 0).getTime();
  const previousProfile = workspaceRegistry.profiles
    .filter((profile) => profile.id !== currentProfile.id && profile.archived)
    .filter((profile) => new Date(profile.createdAt || 0).getTime() <= currentTime)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))[0];

  if (!previousProfile) {
    showToast("لا يوجد ملف قديم مرتبط لعرض فواتير الرصيد المرحّل.");
    return;
  }

  const customerName = String(currentCustomer.name || "").trim().toLowerCase();
  await activateWorkspace(previousProfile.id);
  const oldCustomer = state.customers.find((customer) => customer.id === customerId)
    || state.customers.find((customer) => String(customer.name || "").trim().toLowerCase() === customerName);

  if (!oldCustomer) {
    showToast("تم فتح الملف القديم، لكن لم يتم العثور على حساب العميل داخله.");
    return;
  }

  selectedCustomerId = oldCustomer.id;
  state.lastSelectedCustomerId = oldCustomer.id;
  state.view = "customers";
  render();
  setTimeout(() => {
    document.querySelector("#view-customers .customer-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 50);
  showToast(`تم فتح فواتير ${oldCustomer.name} في ${previousProfile.name}.`);
}

async function createContinuationWorkspace(event) {
  event.preventDefault();
  const name = String(els.workspaceNameInput.value || "").trim();
  if (!name) { showToast("اكتب اسم الملف الجديد."); return; }
  if (!workspaceRegistry) workspaceRegistry = loadWorkspaceRegistry();
  const duplicateName = workspaceRegistry.profiles.some((profile) => String(profile.name || "").trim().toLowerCase() === name.toLowerCase());
  if (duplicateName) { showToast("يوجد ملف عمل بهذا الاسم. اختر اسماً مختلفاً وواضحاً."); return; }
  const confirmed = await appConfirm("سيحفظ البرنامج نسخة كاملة أولاً، ثم يجعل الملف الحالي قديماً للعرض ويفتح ملفاً جديداً بالأرصدة الحالية. الفواتير القديمة لن تُحذف. هل تريد المتابعة؟", { yesLabel: "حفظ وإنشاء", danger: false });
  if (!confirmed) return;
  const submitButton = els.workspaceCreateSubmitButton;
  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "جاري حفظ النسخة...";
  }
  let backupSaved = false;
  try {
    backupSaved = await saveInternalBackupNow();
  } catch (error) {
    console.warn("Could not create pre-workspace backup", error);
  }
  if (!backupSaved) {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "حفظ نسخة ثم إنشاء الملف";
    }
    showToast("لم يتم إنشاء الملف لأن النسخة الاحتياطية الكاملة لم تُحفظ.");
    return;
  }
  if (submitButton) submitButton.textContent = "جاري إنشاء الملف...";
  const previous = activeWorkspaceProfile();
  const next = continuationWorkspaceState();
  const profile = { id: uid("workspace"), name, createdAt: new Date().toISOString(), archived: false };
  const registry = {
    ...workspaceRegistry, activeId: profile.id,
    profiles: [...workspaceRegistry.profiles.map((entry) => entry.id === previous.id ? { ...entry, archived: true } : entry), profile]
  };
  const bundle = await workspaceBackupBundle();
  if (!bundle.complete) {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "حفظ نسخة ثم إنشاء الملف";
    }
    showToast("تعذر حفظ جميع ملفات العمل.");
    return;
  }
  bundle.profiles[previous.id].workspaceEndedAt = profile.createdAt;
  bundle.profiles[profile.id] = next;
  await cafeStorage.replace(registry, bundle.profiles);
  workspaceRegistry = registry;
  saveWorkspaceRegistry();
  state = next;
  lastSavedSerialized = JSON.stringify(next);
  selectedCustomerId = state.customers[0]?.id || null;
  selectedWorkerId = state.workers[0]?.id || null;
  lastClosedInvoice = null;
  purchaseDraftItems = [];
  closeWorkspaceCreateModal();
  if (submitButton) {
    submitButton.disabled = false;
    submitButton.textContent = "حفظ نسخة ثم إنشاء الملف";
  }
  renderWorkspaceSwitcher();
  render();
  showToast("تم إنشاء ملف العمل الجديد، والقديم محفوظ للرجوع إليه.");
}

function openingSetupSummary() {
  const cash = cashOnHand();
  const customers = customerTotals();
  const suppliers = supplierBalances();
  const supplierDebt = suppliers.reduce((sum, entry) => sum + Math.max(Number(entry.owed || 0), 0), 0);
  const supplierCredit = suppliers.reduce((sum, entry) => sum + Math.max(-Number(entry.owed || 0), 0), 0);
  const workerDue = (state.workers || []).reduce((sum, worker) => sum + Math.max(Number(workerMonthlyAccount(worker).due || 0), 0), 0);
  const partnerFunding = partnerFundingTotals(state.partnerFundingTransactions || []);
  const stock = purchaseInventoryItems();
  const stockValue = stock.reduce((sum, item) => sum + Math.max(Number(item.stockQty || 0), 0) * Math.max(Number(item.lastPurchaseUnitCost || item.cost || 0), 0), 0);
  return { cash, customers, supplierDebt, supplierCredit, workerDue, partnerFunding, stock, stockValue };
}

function openOpeningSetup() {
  if (!isManagerMode() || state.openingBalancesLocked || !els.openingSetupModal) return;
  if (workspaceIsReadOnly()) {
    showToast("ارجع إلى الملف الرئيسي قبل اعتماد بداية جديدة.");
    return;
  }
  const summary = openingSetupSummary();
  const moneyField = (method, label) => {
    const expected = Number(summary.cash.methods[method]?.current || 0);
    return `<label class="opening-money-field"><span>${escapeHtml(label)}</span><small>حسب البرنامج ${money(expected)}</small><input type="number" min="0" step="any" inputmode="decimal" data-opening-actual="${escapeAttr(method)}" data-expected="${escapeAttr(expected)}" value="${escapeAttr(inputNumberValue(Math.max(expected, 0)))}" /><b data-opening-diff="${escapeAttr(method)}">مطابق</b></label>`;
  };
  els.openingSetupMoney.innerHTML = `
    <header><div><strong>الفلوس الفعلية الآن</strong><small>هذه الأرقام فقط سيتم تسويتها عند الاعتماد</small></div><span>المتوقع ${money(summary.cash.total.current)}</span></header>
    <div class="opening-money-grid">${moneyField("cash", "الكاش")}${moneyField("bank", "البنك")}${moneyField("wallet", "المحفظة")}</div>`;
  const reviewRow = (label, value, action, actionLabel) => `<div><span>${escapeHtml(label)}</span><strong>${money(value)}</strong><button class="secondary-button" type="button" data-opening-go="${escapeAttr(action)}">${escapeHtml(actionLabel)}</button></div>`;
  els.openingSetupReview.innerHTML = `
    <header><strong>أرصدة راجعها قبل البداية</strong><small>للمعلومة فقط، لن يغيّرها الاعتماد تلقائياً</small></header>
    ${reviewRow("ديون العملاء للكافيه", summary.customers.debt, "customers", "مراجعة العملاء")}
    ${reviewRow("علينا للموردين", summary.supplierDebt, "purchases", "مراجعة الموردين")}
    ${reviewRow("لنا عند الموردين", summary.supplierCredit, "purchases", "مراجعة الموردين")}
    ${reviewRow("مستحق العمال", summary.workerDue, "expenses", "مراجعة العمال")}
    ${reviewRow("تمويل الشركاء المسترد", summary.partnerFunding.outstandingRefundable, "partners", "مراجعة الشركاء")}
    <div><span>قيمة المخزون التقريبية</span><strong>${money(summary.stockValue)}</strong><button class="secondary-button" type="button" data-opening-go="inventory">عمل جرد</button></div>`;
  els.openingSetupNoteInput.value = "بداية مرتبة بعد مراجعة الحسابات";
  els.openingSetupModal.hidden = false;
  els.openingSetupMoney.querySelectorAll("[data-opening-actual]").forEach((input) => input.addEventListener("input", updateOpeningSetupDiffs));
  updateOpeningSetupDiffs();
}

function closeOpeningSetup() {
  if (els.openingSetupModal) els.openingSetupModal.hidden = true;
}

function updateOpeningSetupDiffs() {
  els.openingSetupMoney?.querySelectorAll("[data-opening-actual]").forEach((input) => {
    const method = input.dataset.openingActual;
    const expected = Number(input.dataset.expected || 0);
    const actual = Number(input.value || 0);
    const diff = actual - expected;
    const output = els.openingSetupMoney.querySelector(`[data-opening-diff="${method}"]`);
    if (!output) return;
    output.classList.toggle("is-positive", diff > 0.001);
    output.classList.toggle("is-negative", diff < -0.001);
    output.textContent = Math.abs(diff) <= 0.001 ? "مطابق" : diff > 0 ? `زيادة ${money(diff)}` : `نقص ${money(Math.abs(diff))}`;
  });
}

function handleOpeningSetupNavigation(event) {
  const button = event.target.closest("[data-opening-go]");
  if (!button) return;
  const target = button.dataset.openingGo;
  closeOpeningSetup();
  if (target === "partners") {
    state.view = "reports";
    selectedReportSection = "partners";
  } else {
    state.view = target;
  }
  render();
}

async function applyOpeningSetup(event) {
  event.preventDefault();
  if (!isManagerMode() || state.openingBalancesLocked || workspaceIsReadOnly()) return;
  const entries = Array.from(els.openingSetupMoney.querySelectorAll("[data-opening-actual]")).map((input) => ({
    method: input.dataset.openingActual,
    expected: Number(input.dataset.expected || 0),
    counted: Number(input.value)
  }));
  if (entries.some((entry) => !Number.isFinite(entry.counted) || entry.counted < 0)) {
    showToast("راجع مبالغ الكاش والبنك والمحفظة.");
    return;
  }
  const confirmed = await appConfirm("سيتم حفظ نسخة كاملة، وتسجيل فروقات الصندوق، وبدء التقارير من الآن. لن يُحذف أي سجل قديم. هل تعتمد البداية؟", { yesLabel: "اعتماد البداية", danger: false });
  if (!confirmed) return;
  const button = els.openingSetupSubmitButton;
  if (button) { button.disabled = true; button.textContent = "جاري حفظ النسخة..."; }
  try {
    const backupSaved = await saveInternalBackupNow();
    if (!backupSaved) throw new Error("backup-failed");
    const now = new Date();
    const createdAt = now.toISOString();
    const note = String(els.openingSetupNoteInput?.value || "").trim();
    state.cashAdjustments = state.cashAdjustments || [];
    entries.forEach((entry) => {
      const diff = entry.counted - entry.expected;
      if (Math.abs(diff) <= 0.001) return;
      state.cashAdjustments.push({ id: uid("cashadj"), method: entry.method, diff, counted: entry.counted, expected: entry.expected, note, source: "opening-setup", createdAt });
    });
    const previousStart = state.reportingStart?.localTime || "";
    const localTime = localDateTimeKey(createdAt);
    state.reportingStart = { localTime, createdAt, backupFile: "internal-backup" };
    auditAction("reports.opening-setup", { previousStart, start: localTime, note, adjustedMethods: entries.filter((entry) => Math.abs(entry.counted - entry.expected) > 0.001).map((entry) => entry.method) });
    saveState({ immediate: true, backup: true });
    closeOpeningSetup();
    applyReportingPeriod("current");
    render();
    showToast("تم اعتماد البداية الجديدة. القديم محفوظ والتقارير بدأت من الآن.");
  } catch (error) {
    console.warn("opening setup failed", error);
    showToast("لم يتم اعتماد البداية لأن النسخة الكاملة لم تُحفظ.");
  } finally {
    if (button) { button.disabled = false; button.textContent = "حفظ نسخة واعتماد البداية"; }
  }
}

function cleanOpeningMoneyField(method, label, expected) {
  return `<label><span>${escapeHtml(label)}</span><small>حسب البرنامج ${money(expected)}</small><input type="number" min="0" step="any" inputmode="decimal" data-clean-cash="${escapeAttr(method)}" data-expected="${escapeAttr(expected)}" value="${escapeAttr(inputNumberValue(Math.max(expected, 0)))}" /></label>`;
}

function openCleanOpeningCenter() {
  if (!isManagerMode() || state.openingBalancesLocked || workspaceIsReadOnly()) return;
  const modal = document.getElementById("cleanOpeningCenterModal");
  const body = document.getElementById("cleanOpeningCenterBody");
  if (!modal || !body) return;
  const cash = cashOnHand();
  const workers = (state.workers || []).slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ar"));
  const partners = (state.partners || []).slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ar"));
  const stock = (state.manualPurchaseInventoryItems || []).filter((item) => item.status !== "stopped").slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ar"));
  body.innerHTML = `
    <section class="clean-opening-section"><header><strong>1. أرصدة العمال السابقة</strong><small>الصافي = المستحق القديم ناقص السلف والمشاريب</small></header><div class="clean-opening-workers">${workers.length ? workers.map((worker) => { const account = worker.openingAccount || {}; return `<div data-clean-worker-row="${escapeAttr(worker.id)}"><strong>${escapeHtml(worker.name)}</strong><label><small>مستحق قديم له</small><input type="number" min="0" step="any" inputmode="decimal" data-clean-worker-due value="${escapeAttr(inputNumberValue(Math.max(Number(account.grossDue ?? worker.openingDue ?? 0), 0)))}" /></label><label><small>سلف افتتاحية عليه</small><input type="number" min="0" step="any" inputmode="decimal" data-clean-worker-advance value="${escapeAttr(inputNumberValue(Math.max(Number(account.advances || 0), 0)))}" /></label><label><small>مشاريب افتتاحية عليه</small><input type="number" min="0" step="any" inputmode="decimal" data-clean-worker-drinks value="${escapeAttr(inputNumberValue(Math.max(Number(account.salaryDeductions || 0), 0)))}" /></label></div>`; }).join("") : '<p>لا يوجد عمال.</p>'}</div></section>
    <section class="clean-opening-section"><header><strong>2. تمويل الشركاء المسترد</strong><small>المبلغ المتبقي الذي يجب أن يرجع لكل شريك</small></header><div class="clean-opening-rows">${partners.length ? partners.map((partner) => `<label><span>${escapeHtml(partner.name)}</span><input type="number" min="0" step="any" inputmode="decimal" data-clean-partner="${escapeAttr(partner.id)}" value="${escapeAttr(inputNumberValue(Math.max(Number(state.partnerOpeningFunding?.[partner.id] || 0), 0)))}" /></label>`).join("") : '<p>لا يوجد شركاء.</p>'}</div></section>
    <section class="clean-opening-section"><header><strong>3. المخزون الفعلي</strong><small>أدخل الكمية الموجودة وآخر تكلفة لوحدة المخزون</small></header><div class="clean-opening-stock">${stock.length ? stock.map((item) => `<div data-clean-stock-row="${escapeAttr(item.id)}"><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.stockUnit || "وحدة")}</small></span><label><small>الكمية</small><input type="number" min="0" step="any" inputmode="decimal" data-clean-stock-qty value="${escapeAttr(inputNumberValue(Math.max(Number(item.stockQty || 0), 0)))}" /></label><label><small>تكلفة الوحدة</small><input type="number" min="0" step="any" inputmode="decimal" data-clean-stock-cost value="${escapeAttr(inputNumberValue(Math.max(Number(item.cost || 0), 0)))}" /></label></div>`).join("") : '<p>لا توجد مواد مخزون منقولة.</p>'}</div></section>
    <section class="clean-opening-section"><header><strong>4. الفلوس الموجودة فعلياً</strong><small>عدّ المبالغ الآن، والفرق يُسجل كتسوية افتتاحية</small></header><div class="clean-opening-money">${cleanOpeningMoneyField("cash", "الكاش", Number(cash.methods.cash.current || 0))}${cleanOpeningMoneyField("bank", "البنك", Number(cash.methods.bank.current || 0))}${cleanOpeningMoneyField("wallet", "المحفظة", Number(cash.methods.wallet.current || 0))}</div></section>`;
  modal.hidden = false;
  updateCleanOpeningCenterTotals();
}

function closeCleanOpeningCenter() {
  const modal = document.getElementById("cleanOpeningCenterModal");
  if (modal) modal.hidden = true;
}

function updateCleanOpeningCenterTotals() {
  const body = document.getElementById("cleanOpeningCenterBody");
  const summary = document.getElementById("cleanOpeningCenterSummary");
  if (!body || !summary) return;
  const sum = (selector) => Array.from(body.querySelectorAll(selector)).reduce((total, input) => total + Math.max(Number(input.value || 0), 0), 0);
  const workers = Array.from(body.querySelectorAll("[data-clean-worker-row]")).reduce((total, row) => total + Number(row.querySelector("[data-clean-worker-due]")?.value || 0) - Number(row.querySelector("[data-clean-worker-advance]")?.value || 0) - Number(row.querySelector("[data-clean-worker-drinks]")?.value || 0), 0);
  const partners = sum("[data-clean-partner]");
  const cash = sum("[data-clean-cash]");
  const stockValue = Array.from(body.querySelectorAll("[data-clean-stock-row]")).reduce((total, row) => total + Math.max(Number(row.querySelector("[data-clean-stock-qty]")?.value || 0), 0) * Math.max(Number(row.querySelector("[data-clean-stock-cost]")?.value || 0), 0), 0);
  const customerDebt = (state.customers || []).reduce((total, customer) => total + Math.max(Number(customer.openingBalance || 0), 0), 0);
  const supplierDebt = (state.supplierOpeningBalances || []).reduce((total, entry) => total + Math.max(Number(entry.owed || 0), 0), 0);
  summary.innerHTML = `<div><span>ديون العملاء</span><strong>${money(customerDebt)}</strong></div><div><span>ديون الموردين</span><strong>${money(supplierDebt)}</strong></div><div><span>صافي رصيد العمال</span><strong>${money(workers)}</strong></div><div><span>تمويل الشركاء</span><strong>${money(partners)}</strong></div><div><span>قيمة المخزون</span><strong>${money(stockValue)}</strong></div><div><span>الفلوس الفعلية</span><strong>${money(cash)}</strong></div>`;
}

async function finalizeCleanOpeningCenter(event) {
  event.preventDefault();
  if (state.openingBalancesLocked) { showToast("الأرصدة الافتتاحية مخفية ومقفلة."); return; }
  const body = document.getElementById("cleanOpeningCenterBody");
  if (!body) return;
  const allInputs = Array.from(body.querySelectorAll("input[type='number']"));
  if (allInputs.some((input) => !Number.isFinite(Number(input.value)) || Number(input.value) < 0)) {
    showToast("راجع الأرقام؛ كل قيمة يجب أن تكون صفراً أو رقماً موجباً.");
    return;
  }
  const changingFinalized = Boolean(state.openingSetupFinalizedAt);
  const confirmed = await appConfirm(changingFinalized ? "هذه البداية معتمدة سابقاً. سيتم حفظ نسخة ثم تعديل الأرصدة الافتتاحية. هل تريد المتابعة؟" : "سيتم حفظ نسخة كاملة واعتماد هذه الأرقام كبداية رسمية. لن تُنشأ مبيعات أو مشتريات قديمة. هل تريد المتابعة؟", { yesLabel: changingFinalized ? "حفظ التعديل" : "اعتماد البداية", danger: false });
  if (!confirmed) return;
  const button = document.getElementById("cleanOpeningCenterSubmitButton");
  if (button) { button.disabled = true; button.textContent = "جاري حفظ النسخة..."; }
  try {
    if (!(await saveInternalBackupNow())) throw new Error("backup-failed");
    body.querySelectorAll("[data-clean-worker-row]").forEach((row) => {
      const worker = getWorker(row.dataset.cleanWorkerRow);
      if (!worker) return;
      const grossDue = Number(row.querySelector("[data-clean-worker-due]")?.value || 0);
      const advances = Number(row.querySelector("[data-clean-worker-advance]")?.value || 0);
      const drinks = Number(row.querySelector("[data-clean-worker-drinks]")?.value || 0);
      const due = grossDue;
      worker.openingDue = due;
      worker.openingAccount = { ...(worker.openingAccount || {}), grossDue, due: grossDue - advances - drinks, advances, salaryDeductions: drinks, informationalOnly: false, deductFromNet: true, sourceWorkspace: "البداية النظيفة", transferredAt: new Date().toISOString() };
    });
    state.partnerOpeningFunding = state.partnerOpeningFunding || {};
    body.querySelectorAll("[data-clean-partner]").forEach((input) => { state.partnerOpeningFunding[input.dataset.cleanPartner] = Number(input.value || 0); });
    body.querySelectorAll("[data-clean-stock-row]").forEach((row) => {
      const item = (state.manualPurchaseInventoryItems || []).find((entry) => entry.id === row.dataset.cleanStockRow);
      if (!item) return;
      item.stockQty = Number(row.querySelector("[data-clean-stock-qty]")?.value || 0);
      item.cost = Number(row.querySelector("[data-clean-stock-cost]")?.value || 0);
      item.updatedAt = new Date().toISOString();
    });
    const createdAt = new Date().toISOString();
    const currentCash = cashOnHand();
    state.cashAdjustments = state.cashAdjustments || [];
    body.querySelectorAll("[data-clean-cash]").forEach((input) => {
      const method = input.dataset.cleanCash;
      const counted = Number(input.value || 0);
      const expected = Number(currentCash.methods[method]?.current || 0);
      const diff = counted - expected;
      if (Math.abs(diff) > 0.001) state.cashAdjustments.push({ id: uid("cashadj"), method, diff, counted, expected, note: "اعتماد البداية النظيفة", source: "clean-opening-center", createdAt });
    });
    state.openingSetupFinalizedAt = createdAt;
    state.reportingStart = { localTime: localDateTimeKey(createdAt), createdAt, backupFile: "clean-opening-final" };
    auditAction("clean-start.finalize", { createdAt });
    saveState({ immediate: true, backup: true });
    closeCleanOpeningCenter();
    render();
    showToast("تم اعتماد البداية وحفظ النسخة. يمكنك بدء العمل الآن.");
  } catch (error) {
    console.warn("clean opening finalize failed", error);
    showToast("لم يتم اعتماد البداية لأن النسخة الاحتياطية لم تُحفظ.");
  } finally {
    if (button) { button.disabled = false; button.textContent = "حفظ نسخة واعتماد البداية"; }
  }
}

function blockArchivedWorkspaceMutation(event) {
  if (!workspaceIsReadOnly()) return;
  if (event.type === "submit") {
    event.preventDefault();
    event.stopImmediatePropagation();
    showToast("الملف القديم للعرض فقط. ارجع للملف الحالي للتسجيل.");
    return;
  }
  const button = event.target.closest("button");
  if (!button || !button.closest("main")) return;
  const allowed = button.matches(`
    [data-go-view],
    [data-open-invoice-customer],
    [data-customer-card],
    [data-show-more-invoices],
    [data-show-more-customer-ledger],
    [data-show-more-inventory-history],
    [data-show-more-worker-ledger],
    [data-show-more-cash-ledger],
    [data-invoice-record-filter],
    [data-invoice-quick-range],
    [data-report-quick-range],
    [data-report-section-tab],
    [data-report-special],
    [data-purchase-section-tab],
    [data-open-supplier],
    [data-worker-section-tab],
    [data-partner-source],
    .invoice-print-button,
    .customer-statement-button,
    #reportClearTimeButton,
    #reportingHistoryButton,
    #reportingStartCancelButton,
    #reportSoldItemsJumpButton
  `);
  if (allowed) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  showToast("الملف القديم للعرض فقط. ارجع للملف الحالي للتسجيل.");
}

function markBackupDone() {
  localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  els.backupReminderBanner.hidden = true;
}

function renderBackupReminder() {
  if (!isManagerMode()) {
    els.backupReminderBanner.hidden = true;
    return;
  }
  const hasData = state.invoices.length || (state.purchases || []).length;
  if (!hasData) { els.backupReminderBanner.hidden = true; return; }

  const snoozeUntil = localStorage.getItem(BACKUP_SNOOZE_KEY);
  if (snoozeUntil && new Date() < new Date(snoozeUntil)) {
    els.backupReminderBanner.hidden = true;
    return;
  }

  const last = localStorage.getItem(LAST_BACKUP_KEY);
  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
  const due = !last || days >= 7;
  els.backupReminderBanner.hidden = !due;
  if (due) {
    const text = document.getElementById("backupReminderText");
    if (text) {
      text.textContent = last
        ? `⚠️ آخر نسخة احتياطية قبل ${days} يوم — صدّر نسخة واحفظها على جوجل درايف أو ابعثها واتساب لنفسك!`
        : "⚠️ ما في ولا نسخة احتياطية — بياناتك كلها على هذا الجهاز فقط! صدّر نسخة الآن.";
    }
  }
}

function snoozeBackupReminder() {
  const tomorrow = new Date(Date.now() + 86400000);
  localStorage.setItem(BACKUP_SNOOZE_KEY, tomorrow.toISOString());
  els.backupReminderBanner.hidden = true;
}

// ─── تنقّل الجوال: قائمة المزيد ───────────────────────────────────────────────

const MOBILE_MORE_VIEWS = ["settings", "purchases", "inventory", "expenses", "close", "guide"];

function openMoreSheet() {
  if (els.mobileMoreSheet) els.mobileMoreSheet.hidden = false;
}

function closeMoreSheet() {
  if (els.mobileMoreSheet) els.mobileMoreSheet.hidden = true;
}

function syncMobileMoreActive() {
  if (!els.mobileMoreButton) return;
  els.mobileMoreButton.classList.toggle("is-active", MOBILE_MORE_VIEWS.includes(state.view));
}

// ─── اسم المحل + صفحة الدليل ─────────────────────────────────────────────────

function businessName() {
  return (state.businessName && state.businessName.trim()) || "دفتر المقهى";
}

function applyBusinessName() {
  const name = businessName();
  if (els.brandTitle) els.brandTitle.textContent = name;
  if (els.brandMark) els.brandMark.textContent = name.trim().charAt(0) || "د";
  document.title = `${name} | نظام طاولات وفواتير`;
}

function appTheme() {
  return state.theme === "dark" ? "dark" : "light";
}

function applyAppTheme() {
  const theme = appTheme();
  document.documentElement.dataset.theme = theme;
  document.body.dataset.theme = theme;
  try {
    localStorage.setItem(APP_THEME_KEY, theme);
  } catch (error) {
    // تجاهل منع التخزين في بعض المتصفحات.
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", theme === "dark" ? "#09141a" : "#0f8b8d");
  if (els.themeToggleButton) {
    els.themeToggleButton.classList.toggle("is-dark", theme === "dark");
    els.themeToggleButton.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    const icon = els.themeToggleButton.querySelector(".theme-toggle-icon");
    const text = els.themeToggleButton.querySelector(".theme-toggle-text");
    if (icon) icon.textContent = theme === "dark" ? "☀" : "☾";
    if (text) text.textContent = theme === "dark" ? "نهاري" : "ليلي";
  }
}

let themeSwitchTimer = null;
function toggleAppTheme() {
  state.theme = appTheme() === "dark" ? "light" : "dark";
  // تفعيل الانتقال الناعم لحظة التبديل فقط (حتى لا يبطّئ التحميل أو حركات الأزرار).
  const root = document.documentElement;
  root.classList.add("theme-switching");
  if (themeSwitchTimer) clearTimeout(themeSwitchTimer);
  themeSwitchTimer = setTimeout(() => root.classList.remove("theme-switching"), 450);
  applyAppTheme();
  saveState();
  showToast(state.theme === "dark" ? "تم تشغيل الوضع الليلي." : "تم تشغيل الوضع النهاري.");
}

function saveBusinessName() {
  const value = (els.businessNameInput.value || "").trim();
  if (!value) { showToast("اكتب اسم المحل."); return; }
  state.businessName = value;
  saveState();
  applyBusinessName();
  showToast("تم حفظ الاسم.");
}

function renderGuide() {
  if (els.businessNameInput && document.activeElement !== els.businessNameInput) {
    els.businessNameInput.value = businessName();
  }
  if (!els.guideLive) return;
  const cash = cashOnHand().total.current;
  const last = localStorage.getItem(LAST_BACKUP_KEY);
  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
  const backupText = last ? `آخر نسخة احتياطية قبل ${days} يوم` : "ما في نسخة احتياطية بعد ⚠️";
  const backupClass = (!last || days >= 7) ? "guide-live-warn" : "guide-live-ok";
  const lastClose = (state.periodCloses || []).slice().sort((a, b) => String(b.to).localeCompare(String(a.to)))[0];
  const health = dataHealthReport();
  const healthClass = health.ok ? "guide-live-ok" : "guide-live-warn";
  const healthText = health.ok ? "سليم" : health.issues.slice(0, 2).join("، ");
  if (els.guideBackupStatus) {
    els.guideBackupStatus.textContent = last
      ? `آخر نسخة قبل ${days} يوم — ${days >= 7 ? "متأخرة، صدّر نسخة الآن" : "تمام"}`
      : "ما في نسخة بعد — صدّر نسخة واحفظها بمكان آمن";
  }
  renderBackupCenter();
  if (typeof renderFolderBackupSetting === "function") renderFolderBackupSetting();
  els.guideLive.innerHTML = `
    <article class="guide-live-card"><span>💵 الكاش اللي معك الآن</span><strong>${money(cash)}</strong></article>
    <article class="guide-live-card ${backupClass}"><span>🛡️ النسخ الاحتياطي</span><strong>${backupText}</strong></article>
    <article class="guide-live-card"><span>🔒 آخر إغلاق</span><strong>${lastClose ? lastClose.to : "لا يوجد"}</strong></article>
    <article class="guide-live-card ${healthClass}"><span>🧪 صحة البيانات</span><strong>${escapeHtml(healthText || "راجع البيانات")}</strong></article>
    <article class="guide-live-card"><span>🧾 سجل التدقيق</span><strong>${(state.auditLog || []).length} عملية</strong></article>
  `;

  const auditHost = document.getElementById("auditLogList");
  if (auditHost) {
    const rows = (state.auditLog || []).slice(0, 8);
    auditHost.innerHTML = rows.length
      ? `<div class="audit-log-head"><strong>آخر عمليات التدقيق</strong><span>آخر ${rows.length} من ${state.auditLog.length}</span></div>
        ${rows.map((entry) => `
          <article class="audit-log-row">
            <span>${escapeHtml(auditActionLabel(entry.action))}</span>
            <small>${formatDate(entry.createdAt)}</small>
          </article>
        `).join("")}`
      : "";
  }
}

function backupSourceLabel(source) {
  return {
    manual: "حفظ يدوي",
    daily: "نسخة يومية",
    auto: "حفظ تلقائي",
    before_restore: "قبل استرجاع",
    before_import: "قبل استيراد"
  }[source] || "نسخة داخلية";
}

function backupSizeText(bytes) {
  const size = Number(bytes || 0);
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} م.ب`;
  if (size >= 1024) return `${Math.round(size / 1024)} ك.ب`;
  return `${size} بايت`;
}

function backupSnapshotStats(nextState) {
  return [
    `فواتير ${quantityText(nextState.invoices.length)}`,
    `عملاء ${quantityText(nextState.customers.length)}`,
    `أصناف ${quantityText(nextState.menu.length)}`,
    `عمال ${quantityText(nextState.workers.length)}`,
    `تمويل شركاء ${quantityText((nextState.partnerFundingTransactions || []).length)}`,
    `موردين ${quantityText((nextState.supplierTransactions || []).length + (nextState.supplierPayments || []).length)}`
  ].join(" | ");
}

async function renderBackupCenter() {
  if (!els.backupCenter) return;
  const snapshots = await backupSnapshots();
  const latest = snapshots[0] || null;
  const latestState = snapshotState(latest);
  if (els.restoreLatestBackupButton) {
    els.restoreLatestBackupButton.disabled = !latestState;
  }

  if (!latest || !latestState) {
    els.backupCenter.innerHTML = `
      <article class="backup-center-card is-empty">
        <span>النسخ الداخلية</span>
        <strong>لا توجد نسخة داخلية بعد</strong>
        <small>اضغط حفظ نسخة داخلية أو انتظر الحفظ التلقائي بعد استخدام البرنامج.</small>
      </article>
    `;
    return;
  }

  const latestHealth = dataHealthReport(latestState);
  const rows = snapshots.slice(0, 8).map((snapshot, index) => {
    const nextState = snapshotState(snapshot);
    if (!nextState) return "";
    const health = dataHealthReport(nextState);
    const key = backupSnapshotKey(snapshot);
    const isLatest = index === 0;
    return `
      <article class="backup-snapshot-row ${isLatest ? "is-latest" : ""}">
        <div>
          <strong>${escapeHtml(formatDate(snapshot.createdAt))}</strong>
          <small>${escapeHtml(backupSourceLabel(snapshot.source))} | ${backupSnapshotStats(nextState)} | ${backupSizeText(snapshot.payloadSize)}</small>
          <em class="${health.ok ? "is-ok" : "is-warn"}">${health.ok ? "سليمة" : `تحتاج مراجعة: ${escapeHtml(health.issues.join("، "))}`}</em>
        </div>
        <div class="backup-snapshot-actions">
          <button class="secondary-button" type="button" data-download-backup-snapshot="${escapeAttr(key)}">تنزيل</button>
          <button class="invoice-cancel-button" type="button" data-restore-backup-snapshot="${escapeAttr(key)}">استرجاع</button>
        </div>
      </article>
    `;
  }).join("");

  els.backupCenter.innerHTML = `
    <article class="backup-center-card ${latestHealth.ok ? "is-ok" : "is-warn"}">
      <span>آخر نسخة داخلية</span>
      <strong>${formatDate(latest.createdAt)}</strong>
      <small>${quantityText(Math.max(snapshots.length, 1))} محفوظة | ${backupSnapshotStats(latestState)} | ${latestHealth.ok ? "النسخة سليمة" : `ملاحظات: ${escapeHtml(latestHealth.issues.join("، "))}`}</small>
    </article>
    <div class="backup-snapshot-list">
      ${rows || '<div class="empty-state">لا توجد نسخ داخلية صالحة للعرض.</div>'}
    </div>
  `;
}

function auditActionLabel(action) {
  return {
    "backup.internal": "حفظ نسخة داخلية",
    "backup.import": "استيراد نسخة احتياطية",
    "backup.restore": "استرجاع نسخة داخلية",
    "customer.update": "تعديل عميل",
    "customer.payment.pos": "دفعة عميل من صفحة البيع",
    "customer.merge": "دمج عميلين",
    "customers.import": "استيراد عملاء",
    "invoices.import": "استيراد فواتير",
    "menu.import": "استيراد أصناف",
    "invoice.cancel": "إلغاء فاتورة",
    "invoice.edit": "تعديل فاتورة",
    "invoice.delete": "حذف فاتورة",
    "table.merge": "دمج/نقل طاولة",
    "purchase.create": "إضافة فاتورة مشتريات",
    "purchase.edit": "تعديل فاتورة مشتريات",
    "purchase.delete": "حذف فاتورة مشتريات",
    "supplier.transaction": "حركة حساب مورد",
    "supplier.transaction.edit": "تعديل حركة مورد",
    "supplier.transaction.delete": "حذف حركة مورد",
    "expense.create": "إضافة مصروف",
    "expense.edit": "تعديل مصروف",
    "expense.delete": "حذف مصروف",
    "owner_withdrawal.create": "تسجيل سحب حصة",
    "owner_withdrawal.delete": "حذف سحب حصة",
    "partner.withdrawal_create": "إضافة سحب شريك",
    "partner.withdrawal_edit": "تعديل سحب شريك",
    "partner.withdrawal_delete": "حذف سحب شريك",
    "worker.transaction.create": "إضافة حركة عامل",
    "worker.transaction.edit": "تعديل حركة عامل",
    "worker.transaction.delete": "حذف حركة عامل",
    "worker.consumption.create": "إضافة مشروب عامل",
    "worker.consumption.edit": "تعديل مشروب عامل",
    "worker.consumption.delete": "حذف مشروب عامل",
    "partner.worker_link": "ربط عامل كشريك",
    "partner.funding_create": "إضافة تمويل شريك",
    "partner.funding_edit": "تعديل تمويل شريك",
    "partner.funding_delete": "حذف تمويل شريك",
    "period_close.approve": "اعتماد إغلاق فترة",
    "period_close.delete": "حذف إغلاق فترة",
    "workers.pay_all": "تسوية رواتب العمال"
  }[action] || action || "عملية";
}

// ─── تقرير نهاية اليوم (Z-Report) ───────────────────────────────────────────

function printDayReport() {
  const range = selectedReportRange();
  const data = reportData(range);
  const cashbox = cashboxBreakdown(data);
  const itemRows = reportItemRows(range);
  const customerRows = reportCustomerRows();
  const managerHealth = reportManagerHealth(data, cashbox);
  const managerInsights = reportActionInsights(data, cashbox, itemRows);

  const averageInvoice = data.saleInvoices.length ? data.salesTotal / data.saleInvoices.length : 0;
  const collectionRate = data.salesTotal > 0 ? (data.paidTotal / data.salesTotal) * 100 : 0;
  const itemProfitMargin = data.salesTotal > 0 ? (data.itemProfit / data.salesTotal) * 100 : 0;
  const inventoryNet = Number(data.inventorySummary.net || 0);
  const profitAfterInventory = data.profitWithWorkersPayrollAndInventory;

  const kpiRow = (label, value) => `<tr><th>${label}</th><td>${value}</td></tr>`;
  const insightRows = managerInsights.length
    ? managerInsights.map((insight) => `<tr><th>${escapeHtml(insight.title)}</th><td>${escapeHtml(insight.detail)}</td></tr>`).join("")
    : `<tr><td colspan="2">لا توجد ملاحظات مهمة</td></tr>`;

  const methodRows = paymentMethods.map((method) => `
    <tr>
      <td>${paymentLabels[method]}</td>
      <td>${money(cashbox.boxIn[method])}</td>
      <td>${money(cashbox.boxOut[method])}</td>
      <td class="${cashbox.boxNet[method] >= 0 ? "is-pos" : "is-neg"}">${cashbox.boxNet[method] >= 0 ? "+" : "−"}${money(Math.abs(cashbox.boxNet[method]))}</td>
    </tr>
  `).join("");

  const itemRowsHtml = itemRows.length
    ? itemRows.map(({ item, stats, workerStats }) => `
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${quantityText(stats.qty)}</td>
        <td>${workerStats.qty > 0 ? quantityText(workerStats.qty) : "-"}</td>
        <td>${money(stats.sales)}</td>
        <td>${money(stats.profit)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="5">لا توجد مبيعات أصناف بهالفترة</td></tr>`;

  const customerRowsHtml = customerRows.length
    ? customerRows.map((customer) => `<tr><td>${escapeHtml(customer.name)}</td><td>${balanceText(Number(customer.balance || 0))}</td></tr>`).join("")
    : `<tr><td colspan="2">لا يوجد أرصدة حالية</td></tr>`;

  const host = document.createElement("div");
  host.className = "print-host";
  host.innerHTML = `
    <div class="print-invoice">
      <header class="pro-report-header">
        <h1>${escapeHtml(businessName())}</h1>
        <p class="pro-report-subtitle">🧾 تقرير مالي شامل</p>
        <p class="pro-report-period">${escapeHtml(rangeText(range))} | طبع بتاريخ ${formatDate(new Date().toISOString())}</p>
      </header>

      <section class="pro-report-section">
        <h2>مركز المدير</h2>
        <table class="statement-table">
          ${kpiRow("الحالة العامة", managerHealth.label)}
          ${kpiRow("قراءة مختصرة", escapeHtml(managerHealth.sentence))}
          ${kpiRow("الربح الصافي", money(profitAfterInventory))}
          ${kpiRow("صافي الصندوق", money(cashbox.cashNet))}
          ${kpiRow("نسبة التحصيل", data.salesTotal > 0 ? `${collectionRate.toFixed(1)}%` : "لا يوجد")}
          ${kpiRow("ديون العملاء الحالية (كل الفترات)", data.customerSummary.debt > 0.001 ? money(data.customerSummary.debt) : "لا يوجد")}
        </table>
        <table class="statement-table">
          <thead><tr><th>ملاحظة</th><th>التفصيل</th></tr></thead>
          <tbody>${insightRows}</tbody>
        </table>
      </section>

      <section class="pro-report-section">
        <h2>📊 نظرة سريعة</h2>
        <table class="statement-table">
          ${kpiRow("عدد فواتير البيع", quantityText(data.saleInvoices.length))}
          ${kpiRow("إجمالي المبيعات", money(data.salesTotal))}
          ${kpiRow("المقبوض داخل فواتير البيع", money(data.paidTotal))}
          ${kpiRow("تسديد ديون عملاء بالفترة", money(cashbox.paymentsReceived || 0))}
          ${kpiRow("متوسط الفاتورة", data.saleInvoices.length ? money(averageInvoice) : "لا يوجد")}
          ${kpiRow("نسبة التحصيل", data.salesTotal > 0 ? `${collectionRate.toFixed(1)}%` : "لا يوجد")}
          ${kpiRow("هامش ربح الأصناف", data.salesTotal > 0 ? `${itemProfitMargin.toFixed(1)}%` : "لا يوجد")}
        </table>
      </section>

      <section class="pro-report-section">
        <h2>💰 الصندوق حسب طريقة الدفع</h2>
        <table class="statement-table">
          <thead><tr><th>الطريقة</th><th>دخل</th><th>طلع</th><th>الصافي</th></tr></thead>
          <tbody>${methodRows}</tbody>
        </table>
        <p class="pro-report-total">صافي الصندوق كامل (كل الطرق): <strong>${money(cashbox.cashNet)}</strong></p>
      </section>

      <section class="pro-report-section">
        <h2>📉 المصروفات والالتزامات</h2>
        <table class="statement-table">
          ${kpiRow("مشتريات", money(data.purchasesTotal))}
          ${Number(data.purchaseDiscountTotal || 0) > 0.001 ? kpiRow("خصومات مشتريات", money(data.purchaseDiscountTotal)) : ""}
          ${kpiRow("مدفوع للموردين", money(data.supplierPaymentsTotal))}
          ${kpiRow("دين مباشر لمورد", money(data.supplierDirectDebtsTotal || 0))}
          ${kpiRow("مصروفات عامة", money(data.expensesTotal))}
          ${expenseCategoryIds.map((category) => {
            const total = data.expenses
              .filter((expense) => inferExpenseCategory(expense) === category)
              .reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
            return total > 0.001 ? kpiRow(`مصروفات: ${expenseCategoryLabel(category)}`, money(total)) : "";
          }).join("")}
          ${kpiRow("سلف عمال", money(data.workerTransactionSummary.advances))}
          ${kpiRow("قبضات عمال مدفوعة", money(data.workerTransactionSummary.salaryPaid))}
          ${kpiRow("دفعات من العمال", money(data.workerTransactionSummary.paymentIn))}
          ${kpiRow("سحب أرباح", money(data.ownerWithdrawalSummary?.profit || 0))}
          ${kpiRow("سحب شخصي للشركاء", money(data.ownerWithdrawalSummary?.personal || 0))}
        </table>
      </section>

      <section class="pro-report-section">
        <h2>📦 الجرد</h2>
        <table class="statement-table">
          ${kpiRow("فرق الجرد (للمعرفة فقط)", money(inventoryNet))}
          ${kpiRow("قيمة الزيادة", money(data.inventorySummary.increase))}
          ${kpiRow("قيمة النقص", money(data.inventorySummary.decrease))}
          ${kpiRow("تالف مخزون", money(data.inventoryWasteTotal || 0))}
        </table>
      </section>

      <section class="pro-report-section">
        <h2>📈 الربح</h2>
        <table class="statement-table">
          ${kpiRow("ربح الأصناف المباعة", money(data.itemProfit))}
          ${kpiRow("صافي استهلاك العمال", money(data.workerSummary.net))}
          ${kpiRow("الربح الصافي النهائي", money(profitAfterInventory))}
        </table>
      </section>

      <section class="pro-report-section">
        <h2>🏆 كل الأصناف (مبيعات + استهلاك عمال)</h2>
        <table class="statement-table">
          <thead><tr><th>الصنف</th><th>المباعة</th><th>استهلاك عمال</th><th>المبيعات</th><th>الربح</th></tr></thead>
          <tbody>${itemRowsHtml}</tbody>
        </table>
      </section>

      <section class="pro-report-section">
        <h2>👥 ديون العملاء الحالية</h2>
        <table class="statement-table">
          <thead><tr><th>العميل</th><th>الحالة</th></tr></thead>
          <tbody>${customerRowsHtml}</tbody>
        </table>
      </section>

      <footer class="pro-report-footer">
        <div class="pro-report-signature">
          <span>توقيع المسؤول: ______________________</span>
          <span>التاريخ: ______________________</span>
        </div>
      </footer>
    </div>
  `;
  document.body.appendChild(host);
  window.print();
  host.remove();
}

// ─── تنبيه نقص المخزون ──────────────────────────────────────────────────────

function lowStockItems() {
  const threshold = Number(state.lowStockThreshold || 0);
  const purchaseItems = purchaseInventoryItems();
  const menuItems = state.menu.filter((item) => isStockTracked(item) && !menuItemComponents(item).length);
  return purchaseItems.concat(menuItems)
    .filter((item) => typeof purchaseInventoryCanAlert !== "function" || purchaseInventoryCanAlert(item))
    .filter((item) => Number(item.stockQty || 0) <= threshold)
    .sort((a, b) => Number(a.stockQty || 0) - Number(b.stockQty || 0));
}

function inactiveLowPurchaseItems() {
  if (typeof normalizePurchaseInventoryStatus !== "function") return [];
  const threshold = Number(state.lowStockThreshold || 0);
  return purchaseInventoryItems()
    .filter((item) => !item.hidden)
    .filter((item) => normalizePurchaseInventoryStatus(item.availabilityStatus) !== "active")
    .filter((item) => Number(item.stockQty || 0) <= threshold)
    .sort((a, b) => Number(a.stockQty || 0) - Number(b.stockQty || 0));
}

function purchaseSuggestionTarget() {
  const threshold = Math.max(Number(state.lowStockThreshold || 0), 0);
  return threshold > 0 ? Math.max(threshold * 2, threshold + 1) : 1;
}

function purchaseSuggestionForItem(item) {
  const current = Number(item.stockQty || 0);
  const target = purchaseSuggestionTarget();
  const needed = Math.max(target - current, 1);
  const unit = itemUnit(item);
  let buyText = quantityWithUnit(needed, unit);
  let detailText = `ارفعه إلى ${quantityWithUnit(target, unit)}`;

  if (typeof purchaseInventoryPackageInfo === "function") {
    const packageInfo = purchaseInventoryPackageInfo(item);
    if (packageInfo?.stockPerPurchase > 0 && packageInfo.purchaseUnit) {
      const purchaseQty = Math.max(Math.ceil(needed / packageInfo.stockPerPurchase), 1);
      const stockQty = purchaseQty * packageInfo.stockPerPurchase;
      buyText = quantityWithUnit(purchaseQty, packageInfo.purchaseUnit);
      detailText = `يدخل تقريباً ${quantityWithUnit(stockQty, packageInfo.stockUnit || unit)} | ${detailText}`;
    }
  }

  return { item, buyText, detailText };
}

function renderPurchaseSuggestions(items = lowStockItems()) {
  if (!els.purchaseSuggestionsList) return;
  const suggestions = items.map(purchaseSuggestionForItem);
  els.purchaseSuggestionsList.innerHTML = suggestions.length
    ? `
      <div class="purchase-suggestions-head">
        <div>
          <strong>قائمة شراء مقترحة</strong>
          <small>${quantityText(suggestions.length)} صنف نشط</small>
        </div>
        <button class="secondary-button" type="button" data-go-purchases-from-inventory>فتح المشتريات</button>
      </div>
      ${suggestions.map(({ item, buyText, detailText }) => `
        <article class="purchase-suggestion-row">
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <small>المتوفر الآن: ${quantityWithUnit(Number(item.stockQty || 0), itemUnit(item))}</small>
            ${item.inventorySource === "purchase" ? purchaseInventoryStatusBadge(item) : ""}
          </div>
          <span class="purchase-suggestion-qty">${escapeHtml(buyText)}</span>
          <small>${escapeHtml(detailText)}</small>
        </article>
      `).join("")}
    `
    : "";
}

function renderLowStock() {
  if (!els.lowStockPanel) return;
  els.lowStockThresholdInput.value = state.lowStockThreshold;
  const items = lowStockItems();
  const inactiveItems = inactiveLowPurchaseItems();
  const emptyItems = items.filter((item) => Number(item.stockQty || 0) <= 0);
  const lowItems = items.length - emptyItems.length;
  const inactiveNote = inactiveItems.length
    ? `<div class="low-stock-muted-note">تم فصل ${quantityText(inactiveItems.length)} مادة تصفية/موقوفة عن اقتراحات الشراء.</div>`
    : "";

  els.lowStockList.innerHTML = `
    <div class="low-stock-overview">
      <span>نشط ناقص</span>
      <strong>${quantityText(items.length)}</strong>
      <small>فارغ ${quantityText(emptyItems.length)} | على الحد ${quantityText(lowItems)}</small>
    </div>
    ${items.length
      ? items.map((item) => `
      <article class="low-stock-row ${Number(item.stockQty || 0) <= 0 ? "is-empty" : ""}">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <small>${item.inventorySource === "purchase" ? purchaseInventoryStatusLabel(item.availabilityStatus) : "صنف بيع"}</small>
        </div>
        <span>${quantityWithUnit(Number(item.stockQty || 0), itemUnit(item))}</span>
      </article>
    `).join("")
      : '<div class="empty-state">كل المخزون النشط فوق حد التنبيه ✓</div>'}
    ${inactiveNote}
  `;
  renderPurchaseSuggestions(items);

  // شارة على تبويب الجرد
  const inventoryTab = Array.from(els.tabs).find((tab) => tab.dataset.view === "inventory");
  if (inventoryTab) {
    let badge = inventoryTab.querySelector(".tab-alert-badge");
    if (items.length) {
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "tab-alert-badge";
        inventoryTab.appendChild(badge);
      }
      badge.textContent = items.length;
    } else if (badge) {
      badge.remove();
    }
  }
}

// ─── الأكثر مبيعاً + أوقات الذروة ───────────────────────────────────────────

function reportSaleInvoices(range) {
  return (state.invoices || []).filter((invoice) => {
    return invoice.type === "sale" && !invoiceIsCancelled(invoice) && invoiceMatchesDateRange(invoice, range);
  });
}

function reportTopItemRows(range) {
  const totals = new Map();
  reportSaleInvoices(range).forEach((invoice) => {
    (invoice.items || []).forEach((line) => {
      const key = String(line.id || line.name || "صنف");
      const net = invoiceLineNet(invoice, line);
      const cost = Number(line.cost || 0) * Number(line.qty || 0);
      const entry = totals.get(key) || { name: line.name || "صنف", qty: 0, sales: 0, profit: 0 };
      entry.qty += Number(line.qty || 0);
      entry.sales += net;
      entry.profit += net - cost;
      totals.set(key, entry);
    });
  });
  return Array.from(totals.values()).sort((a, b) => b.qty - a.qty || b.sales - a.sales);
}

function renderTopItemsAndPeakHours() {
  if (!els.reportTopItemsList) return;
  const range = selectedReportRange();
  const saleInvoices = reportSaleInvoices(range);

  // الأكثر مبيعاً
  const top = reportTopItemRows(range).slice(0, 10);
  const maxQty = top.length ? top[0].qty : 0;

  els.reportTopItemsList.innerHTML = top.length
    ? top.map((entry, index) => `
      <article class="top-item-row">
        <span class="top-item-rank">${index + 1}</span>
        <div class="top-item-info">
          <strong>${escapeHtml(entry.name)}</strong>
          <div class="top-item-bar"><div class="top-item-bar-fill" style="width:${maxQty ? Math.round((entry.qty / maxQty) * 100) : 0}%"></div></div>
        </div>
        <span class="top-item-figures">${quantityText(entry.qty)} | مبيعات ${money(entry.sales)} | ربح ${money(entry.profit)}</span>
      </article>
    `).join("")
    : '<div class="empty-state">لا توجد مبيعات ضمن الفترة.</div>';

  // أوقات الذروة
  const hours = new Array(24).fill(0);
  saleInvoices.forEach((invoice) => {
    const hour = new Date(invoice.createdAt).getHours();
    hours[hour] += Number(invoice.total || 0);
  });
  const maxHour = Math.max(...hours);

  els.reportHoursChart.innerHTML = maxHour > 0
    ? `<div class="peak-hours-bars">${hours.map((value, hour) => `
        <div class="peak-hour-col ${value === maxHour ? "is-peak" : ""}" title="الساعة ${hour}:00 — ${money(value)}">
          <div class="peak-hour-bar" style="height:${Math.max(Math.round((value / maxHour) * 100), value > 0 ? 4 : 0)}%"></div>
          <span class="peak-hour-label">${hour}</span>
        </div>
      `).join("")}</div>
      <p class="peak-hours-note">أعلى ذروة: الساعة ${hours.indexOf(maxHour)}:00 بمبيعات ${money(maxHour)}</p>`
    : '<div class="empty-state">لا توجد مبيعات ضمن الفترة.</div>';

  // مبيعات آخر 14 يوم (مستقل عن فلتر الفترة)
  const dailyHost = document.getElementById("reportDailyChart");
  if (dailyHost) {
    const dayKeyFor = (date) => {
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      return local.toISOString().slice(0, 10);
    };
    const days = [];
    const dayIndex = {};
    const base = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      const key = dayKeyFor(d);
      dayIndex[key] = days.length;
      days.push({ key, label: `${d.getDate()}/${d.getMonth() + 1}`, total: 0 });
    }
    state.invoices.forEach((invoice) => {
      if (invoice.type !== "sale" || invoiceIsCancelled(invoice)) return;
      const k = (invoice.createdAt || "").slice(0, 10);
      if (k in dayIndex) days[dayIndex[k]].total += Number(invoice.total || 0);
    });
    const maxDay = Math.max(...days.map((d) => d.total), 0);
    const totalRange = days.reduce((sum, d) => sum + d.total, 0);
    dailyHost.innerHTML = maxDay > 0
      ? `<div class="daily-bars">${days.map((d) => `
          <div class="daily-col ${d.total === maxDay ? "is-peak" : ""}" title="${d.label} — ${money(d.total)}">
            <div class="daily-bar" style="height:${Math.max(Math.round((d.total / maxDay) * 100), d.total > 0 ? 4 : 0)}%"></div>
            <span class="daily-label">${d.label}</span>
          </div>`).join("")}</div>
        <p class="peak-hours-note">إجمالي آخر 14 يوم: ${money(totalRange)} — أعلى يوم: ${money(maxDay)}</p>`
      : '<div class="empty-state">لا توجد مبيعات في آخر 14 يوم.</div>';
  }

  // تحليلات أعمق: ربح كل تصنيف + مقارنة بالشهر الماضي
  renderCategoryProfit(range);
  renderMonthComparison();
}

// ─── تحليلات: ربح كل تصنيف ──────────────────────────────────────
function lineCategoryName(line) {
  if (!line || !line.id) return "أصناف مؤقتة";
  const baseId = String(line.id).split("__")[0];
  const item = (state.menu || []).find((m) => m.id === baseId);
  if (item) return item.category || "بدون تصنيف";
  return line.temporary ? "أصناف مؤقتة" : "أخرى";
}

function reportCategoryRows(range) {
  const map = new Map();
  reportSaleInvoices(range).forEach((invoice) => {
    (invoice.items || []).forEach((line) => {
      const cat = lineCategoryName(line);
      const net = invoiceLineNet(invoice, line);
      const cost = Number(line.cost || 0) * Number(line.qty || 0);
      const entry = map.get(cat) || { category: cat, qty: 0, sales: 0, profit: 0 };
      entry.qty += Number(line.qty || 0);
      entry.sales += net;
      entry.profit += net - cost;
      map.set(cat, entry);
    });
  });
  return Array.from(map.values()).sort((a, b) => b.profit - a.profit);
}

function renderCategoryProfit(range) {
  const host = document.getElementById("reportCategoryList");
  if (!host) return;
  const rows = reportCategoryRows(range);
  const maxProfit = rows.reduce((m, r) => Math.max(m, r.profit), 0) || 1;
  host.innerHTML = rows.length
    ? rows.map((r) => `
      <article class="report-row category-row">
        <div class="category-row-main">
          <strong>${escapeHtml(r.category)}</strong>
          <div class="cat-bar"><div style="width:${Math.max(0, Math.round((r.profit / maxProfit) * 100))}%"></div></div>
        </div>
        <div class="category-row-figures">
          <span>مبيعات ${money(r.sales)}</span>
          <strong class="cat-profit ${r.profit < 0 ? "is-neg" : ""}">ربح ${money(r.profit)}</strong>
          <small>${quantityText(r.qty)} مباع</small>
        </div>
      </article>`).join("")
    : '<div class="empty-state">لا توجد مبيعات ضمن الفترة.</div>';
}

// ─── تحليلات: مقارنة بالشهر الماضي ──────────────────────────────
function monthRangeFor(offset) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  const key = (d) => {
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  };
  return { minDate: key(start), maxDate: key(end) };
}

function monthSalesProfit(range) {
  let sales = 0, profit = 0, count = 0;
  reportSaleInvoices(range).forEach((invoice) => {
    sales += Number(invoice.total || 0);
    profit += invoiceItemProfit(invoice);
    count += 1;
  });
  return { sales, profit, count };
}

function renderMonthComparison() {
  const host = document.getElementById("reportComparison");
  if (!host) return;
  const cur = monthSalesProfit(monthRangeFor(0));
  const prev = monthSalesProfit(monthRangeFor(-1));
  const row = (label, c, p, isMoney) => {
    const diff = c - p;
    const pct = p > 0 ? (diff / p) * 100 : (c > 0 ? 100 : 0);
    const up = diff >= 0;
    const fmt = isMoney ? money : (v) => quantityText(v);
    return `
      <article class="cmp-row ${up ? "is-up" : "is-down"}">
        <span class="cmp-label">${label}</span>
        <div class="cmp-vals"><strong>${fmt(c)}</strong><small>الشهر الماضي ${fmt(p)}</small></div>
        <span class="cmp-delta">${up ? "▲" : "▼"} ${Math.abs(pct).toFixed(0)}%</span>
      </article>`;
  };
  host.innerHTML = row("المبيعات", cur.sales, prev.sales, true)
    + row("ربح الأصناف", cur.profit, prev.profit, true)
    + row("عدد الفواتير", cur.count, prev.count, false);
}

// ═══ قفل البرنامج برمز PIN ══════════════════════════════════════
// تخزين الرمز مُجزّأ (hash) حتى لا يظهر صريحًا في النسخة الاحتياطية.
function hashPin(raw) {
  const text = String(raw || "");
  let h = 5381;
  for (let i = 0; i < text.length; i++) {
    h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  }
  return "p" + h.toString(36);
}

function hasAppPin() {
  return !!(state.appPin && String(state.appPin).length);
}

function isValidPinFormat(raw) {
  return /^\d{4,6}$/.test(String(raw || ""));
}

function setAppPin(raw) {
  if (!isValidPinFormat(raw)) {
    showToast("الرمز لازم يكون 4 إلى 6 أرقام.");
    return false;
  }
  state.appPin = hashPin(raw);
  saveState();
  showToast("تم تفعيل قفل البرنامج. 🔒");
  renderPinSettings();
  return true;
}

function clearAppPin(currentRaw) {
  if (!hasAppPin()) return true;
  if (hashPin(currentRaw) !== state.appPin) {
    showToast("الرمز الحالي غير صحيح.");
    return false;
  }
  state.appPin = "";
  saveState();
  currentUserRole = "manager";
  showToast("تم إلغاء قفل البرنامج.");
  renderPinSettings();
  render();
  return true;
}

function setUserRole(role, options = {}) {
  currentUserRole = role === "manager" ? "manager" : "cashier";
  ensurePermittedView();
  if (typeof syncRoleUi === "function") syncRoleUi();
  renderTabs();
  renderActiveView();
  saveState();
  if (!options.quiet) {
    showToast(isManagerMode() ? "تم تفعيل وضع المدير." : "تم الرجوع لوضع الكاشير.");
  }
}

function syncRoleUi() {
  if (document?.documentElement) document.documentElement.dataset.userRole = currentUserRole;
  if (els.roleToggleButton) {
    els.roleToggleButton.classList.toggle("is-manager", isManagerMode());
    els.roleToggleButton.classList.toggle("is-cashier", !isManagerMode());
    els.roleToggleButton.textContent = isManagerMode() ? "مدير" : "دخول مدير";
    els.roleToggleButton.title = isManagerMode() ? "الخروج إلى وضع الكاشير" : "إدخال رمز المدير";
  }

  els.tabs.forEach((tab) => {
    const hidden = isManagerOnlyView(tab.dataset.view) && !isManagerMode();
    tab.hidden = hidden;
    tab.setAttribute("aria-hidden", hidden ? "true" : "false");
    if (hidden) tab.classList.remove("is-active");
  });

  document.querySelectorAll("[data-manager-only]").forEach((node) => {
    const hidden = !isManagerMode();
    if (hidden) {
      if (!node.dataset.managerOriginalHidden) node.dataset.managerOriginalHidden = node.hidden ? "true" : "false";
      node.hidden = true;
    } else if (node.dataset.managerOriginalHidden) {
      node.hidden = node.dataset.managerOriginalHidden === "true";
      delete node.dataset.managerOriginalHidden;
    }
    node.setAttribute("aria-hidden", hidden ? "true" : "false");
  });

  document.querySelectorAll("[data-manager-disabled]").forEach((node) => {
    node.disabled = !isManagerMode();
    node.setAttribute("aria-disabled", !isManagerMode() ? "true" : "false");
  });

  if (els.mobileMoreButton) {
    const visibleMoreItems = Array.from(document.querySelectorAll(".mobile-more-item"))
      .some((button) => !button.hidden);
    els.mobileMoreButton.hidden = !isManagerMode() || !visibleMoreItems;
  }
}

function showManagerLoginCard(nextView = "") {
  if (document.getElementById("managerLoginOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "managerLoginOverlay";
  overlay.className = "app-lock-overlay manager-login-overlay";
  overlay.innerHTML = `
    <div class="app-lock-box manager-login-box">
      <div class="app-lock-icon">🔐</div>
      <h2>دخول المدير</h2>
      <p>اكتب رمز المدير لفتح العملاء والفواتير والتقارير والإعدادات والجرد.</p>
      <input id="managerLoginInput" class="app-lock-input" type="password" inputmode="numeric" autocomplete="off" maxlength="6" />
      <div class="app-lock-error" id="managerLoginError" hidden>الرمز غير صحيح</div>
      <button class="primary-button wide" id="managerLoginSubmitButton" type="button">دخول مدير</button>
      <button class="secondary-button wide manager-login-cancel" id="managerLoginCancelButton" type="button">إلغاء</button>
    </div>
  `;
  document.body.appendChild(overlay);
  const input = document.getElementById("managerLoginInput");
  const submit = document.getElementById("managerLoginSubmitButton");
  const cancel = document.getElementById("managerLoginCancelButton");
  const close = () => overlay.remove();
  const tryLogin = () => {
    if (hashPin(input.value) === state.appPin) {
      close();
      setUserRole("manager", { quiet: true });
      showToast("تم دخول المدير.");
      if (nextView) switchView(nextView);
      return;
    }
    const err = document.getElementById("managerLoginError");
    if (err) err.hidden = false;
    const box = overlay.querySelector(".app-lock-box");
    if (box) {
      box.classList.remove("is-shake");
      void box.offsetWidth;
      box.classList.add("is-shake");
    }
    input.value = "";
    input.focus();
  };
  submit.addEventListener("click", tryLogin);
  cancel.addEventListener("click", close);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") tryLogin();
    if (event.key === "Escape") close();
  });
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  setTimeout(() => input.focus(), 50);
}

function requestManagerAccess(nextView = "") {
  if (isManagerMode()) {
    if (nextView) switchView(nextView);
    return;
  }
  if (!hasAppPin()) {
    setUserRole("manager", { quiet: true });
    showToast("وضع المدير مفتوح. فعّل رمز المدير من الدليل لحماية الصلاحيات.");
    if (nextView) switchView(nextView);
    return;
  }
  showManagerLoginCard(nextView);
}

// شاشة القفل عند فتح البرنامج
function showLockScreen() {
  if (!hasAppPin()) return;
  if (document.getElementById("appLockOverlay")) return;
  const overlay = document.createElement("div");
  overlay.id = "appLockOverlay";
  overlay.className = "app-lock-overlay";
  overlay.innerHTML = `
    <div class="app-lock-box">
      <div class="app-lock-icon">🔒</div>
      <h2>${escapeHtml(state.businessName || "دفتر المقهى")}</h2>
      <p>اكتب رمز الدخول</p>
      <input id="appLockInput" class="app-lock-input" type="password" inputmode="numeric" autocomplete="off" maxlength="6" />
      <div class="app-lock-error" id="appLockError" hidden>الرمز غير صحيح</div>
      <button class="primary-button wide" id="appLockSubmitButton" type="button">دخول</button>
    </div>
  `;
  document.body.appendChild(overlay);
  document.body.classList.add("is-locked");
  const input = document.getElementById("appLockInput");
  const submit = document.getElementById("appLockSubmitButton");
  const tryUnlock = () => {
    if (hashPin(input.value) === state.appPin) {
      overlay.remove();
      document.body.classList.remove("is-locked");
      setUserRole("manager", { quiet: true });
    } else {
      const err = document.getElementById("appLockError");
      if (err) err.hidden = false;
      const box = overlay.querySelector(".app-lock-box");
      if (box) {
        box.classList.remove("is-shake");
        void box.offsetWidth;
        box.classList.add("is-shake");
      }
      input.value = "";
      input.focus();
    }
  };
  submit.addEventListener("click", tryUnlock);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") tryUnlock(); });
  setTimeout(() => input.focus(), 50);
}

// صندوق إعداد القفل في صفحة الدليل
function renderPinSettings() {
  const statusEl = document.getElementById("pinStatusText");
  const setBox = document.getElementById("pinSetBox");
  const clearBox = document.getElementById("pinClearBox");
  if (!statusEl || !setBox || !clearBox) return;
  if (hasAppPin()) {
    statusEl.textContent = "القفل مُفعّل — البرنامج بيطلب الرمز عند الفتح.";
    setBox.hidden = true;
    clearBox.hidden = false;
  } else {
    statusEl.textContent = "القفل غير مفعّل — أي حدا بيفتح الجهاز بيشوف كل البيانات.";
    setBox.hidden = false;
    clearBox.hidden = true;
  }
}

// ═══ حجم الطباعة (A4 / إيصال حراري 80mm / 58mm) ═════════════════
function applyPrintSize() {
  const mode = ["a4", "80mm", "58mm"].includes(state.printSize) ? state.printSize : "a4";
  let styleEl = document.getElementById("printPageSizeStyle");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "printPageSizeStyle";
    document.head.appendChild(styleEl);
  }
  if (mode === "a4") { styleEl.textContent = ""; return; }
  const pageW = mode === "58mm" ? "58mm" : "80mm";
  const invW = mode === "58mm" ? "52mm" : "74mm";
  const fs = mode === "58mm" ? "11px" : "12px";
  const h1 = mode === "58mm" ? "14px" : "16px";
  const margin = mode === "58mm" ? "2mm" : "3mm";
  styleEl.textContent = `@media print {
    @page { size: ${pageW} auto; margin: ${margin}; }
    .print-host { padding: 0 !important; }
    .print-invoice { width: ${invW} !important; margin: 0 auto !important; font-size: ${fs} !important; }
    .print-invoice h1 { font-size: ${h1} !important; text-align: center !important; margin-bottom: 4px !important; }
    .print-meta { text-align: center !important; font-size: 10.5px !important; margin-bottom: 8px !important; }
    .print-lines p, .print-total p { font-size: ${fs} !important; }
    .statement-table, .statement-summary { font-size: 9px !important; }
  }`;
}

function renderPrintSizeSetting() {
  const sel = document.getElementById("printSizeSelect");
  if (sel) sel.value = state.printSize || "a4";
}
