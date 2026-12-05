const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");

function fakeElement() {
  return {
    value: "",
    textContent: "",
    innerHTML: "",
    hidden: false,
    disabled: false,
    dataset: {},
    style: {},
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() { return false; }
    },
    appendChild() {},
    remove() {},
    focus() {},
    select() {},
    scrollIntoView() {},
    reset() {},
    addEventListener() {},
    removeAttribute() {},
    setAttribute() {},
    querySelector() { return fakeElement(); },
    querySelectorAll() { return []; },
    closest() { return null; },
    matches() { return false; }
  };
}

const elements = new Map();
const storage = new Map();
const context = {
  captureHandoverPreview(html, documentHtml) {
    if (!process.env.CAFE_HANDOVER_PREVIEW) return;
    const outputDir = path.join(root, "outputs");
    fs.mkdirSync(outputDir, { recursive: true });
    for (const theme of ["light", "dark"]) {
      fs.writeFileSync(path.join(outputDir, `handover-test-${theme}.html`), `<!doctype html><html lang="ar" dir="rtl" data-theme="${theme}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="../styles.css"><title>تقرير تسليم - بيانات اختبار</title></head><body><main style="max-width:1200px;margin:16px auto;padding:16px;background:var(--surface)"><h1>بيانات اختبار فقط</h1>${html}</main></body></html>`);
    }
    fs.writeFileSync(path.join(outputDir, "handover-test-export.html"), documentHtml);
  },
  captureMeetingPreview(html) {
    if (!process.env.CAFE_MEETING_PREVIEW) return;
    const output = path.join(root, "outputs", "meeting-test-preview.html");
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="../styles.css"><title>معاينة كشف الشركاء ببيانات اختبار</title></head><body><main style="max-width:1100px;margin:16px auto;padding:16px;background:var(--surface)"><h2>كشف جلسة الشركاء - بيانات اختبار</h2>' + html + '</main></body></html>');
  },
  assert,
  console,
  Intl,
  JSON,
  Math,
  Date,
  Number,
  String,
  Boolean,
  Array,
  Object,
  Map,
  Set,
  Promise,
  Blob,
  Response,
  Uint8Array,
  CompressionStream,
  DecompressionStream,
  URL: { createObjectURL() { return "blob:handover-test"; }, revokeObjectURL() {} },
  clearTimeout() {},
  setTimeout() { return 0; },
  prompt() { return "test reason"; },
  print() {},
  localStorage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  },
  document: {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, fakeElement());
      return elements.get(selector);
    },
    querySelectorAll() { return []; },
    createElement() { return fakeElement(); },
    body: fakeElement(),
    documentElement: { dataset: {} }
  },
  navigator: {},
  location: { protocol: "http:" },
  window: {}
};

context.window = context;
vm.createContext(context);

const files = [
  "js/00-storage-schema.js",
  "js/01-core.js",
  "js/02-domain.js",
  "js/03-pos.js",
  "js/04-customers-invoices.js",
  "js/05-workers.js",
  "js/06-inventory-menu.js",
  "js/07-reports.js",
  "js/08-checkout.js",
  "js/09-actions.js",
  "js/10-close.js",
  "js/11-extras.js"
];

for (const file of files) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}

const scenario = `
(async () => {
const ledgerForTest = new Map();
const cafeStorage = globalThis.cafeStorage = {
  save(registry, id, value) {
    ledgerForTest.set(id, cafeStorageSchema.encode(id, value));
    return Promise.resolve();
  },
  snapshot(id) {
    return ledgerForTest.has(id) ? cafeStorageSchema.decode(ledgerForTest.get(id)) : null;
  },
  async replace(registry, profiles) {
    ledgerForTest.clear();
    for (const profile of registry.profiles) await this.save(registry, profile.id, profiles[profile.id]);
  }
};
let backupHistoryForTest = [];
updateBackupHistory = async function (snapshots) { backupHistoryForTest = trimBackupHistory([...snapshots, ...backupHistoryForTest]); };
readBackupEntry = async function (id) { return id === "history" ? { snapshots: backupHistoryForTest } : null; };
render = function () {};
renderMenu = function () {};
renderOrderTotals = function () {};
renderStats = function () {};
renderTables = function () {};
renderCustomerDetail = function () {};
renderCustomers = function () {};
renderInvoices = function () {};
renderActiveView = function () {};
renderBackupReminder = function () {};
markBackupDone = function () {};
renderBackupCenter = function () {};
let durableBackupSnapshotForTest = null;
writeDurableBackup = async function (snapshot) { durableBackupSnapshotForTest = snapshot; };
readDurableBackup = async function () { return durableBackupSnapshotForTest; };
applyBusinessName = function () {};
applyAppTheme = function () {};
const confirmMessages = [];
appConfirm = async function (message) {
  confirmMessages.push(message);
  return true;
};

assert.strictEqual(els.purchasePaidInput, document.querySelector("#purchasePaidInput"));
assert.strictEqual(els.purchaseCashPaidInput, document.querySelector("#purchaseCashPaidInput"));
assert.strictEqual(els.purchaseBankPaidInput, document.querySelector("#purchaseBankPaidInput"));
assert.strictEqual(els.purchaseWalletPaidInput, document.querySelector("#purchaseWalletPaidInput"));
assert.strictEqual(els.purchaseDiscountInput, document.querySelector("#purchaseDiscountInput"));
assert.strictEqual(els.purchaseSupplierCreditUsedInput, document.querySelector("#purchaseSupplierCreditUsedInput"));

state = defaultState();
state.menu = normalizeMenuItems([
  {
    id: "coffee",
    name: "قهوة",
    price: 8,
    cost: 2,
    category: "مشروبات",
    options: [{ id: "large", label: "كبير", price: 12 }]
  },
  { id: "tea", name: "شاي", price: 6, cost: 1, category: "مشروبات" }
]);
state.customers = [];
state.invoices = [];
state.openOrders = {};
state.auditLog = [];

assert.strictEqual(inferExpenseCategory({ title: "إيجار المحل" }), "rent");
assert.strictEqual(inferExpenseCategory({ title: "اجار المحل" }), "rent");
assert.strictEqual(inferExpenseCategory({ title: "رواتب العمال" }), "workers");
assert.strictEqual(inferExpenseCategory({ title: "اجار العمال" }), "workers");
assert.strictEqual(inferExpenseCategory({ title: "أجار العمال" }), "workers");
assert.strictEqual(inferExpenseCategory({ title: "دهان وتجهيز جديد" }), "renovation");
assert.strictEqual(inferExpenseCategory({ note: "تصليح ماكينة القهوة" }), "maintenance");
assert.strictEqual(inferExpenseCategory({ title: "فاتورة كهربا" }), "operations");
assert.strictEqual(inferExpenseCategory({ title: "مصروف غير معروف" }), "other");
assert.strictEqual(normalizeExpense({ title: "إيجار قديم" }).category, "rent");
assert.strictEqual(normalizeExpense({ title: "إيجار", category: "maintenance" }).category, "maintenance");
assert.strictEqual(normalizeExpense({ title: "دهان قديم", amount: 60 }).purpose, "operations");
assert.strictEqual(normalizeExpense({ title: "دهان جديد", amount: 40, purpose: "renovation" }).purpose, "renovation");
assert.strictEqual(normalizeExpense({ purpose: "unknown" }).purpose, "operations");
assert.strictEqual(expensePurposeLabel("operations"), "تشغيل الكافيه");

const purposeExpenseRows = [
  normalizeExpense({ id: "expense-operating", title: "كهرباء", amount: 60, method: "cash" }),
  normalizeExpense({ id: "expense-renovation", title: "دهان", amount: 40, method: "cash", purpose: "renovation" })
];
const purposeTotals = expensePurposeTotalsFor(purposeExpenseRows);
assert.strictEqual(purposeTotals.operations, 60);
assert.strictEqual(purposeTotals.renovation, 40);
assert.strictEqual(expenseMatchesPurposeFilter(purposeExpenseRows[0], "operations"), true);
assert.strictEqual(expenseMatchesPurposeFilter(purposeExpenseRows[0], "renovation"), false);
assert.strictEqual(expenseMatchesPurposeFilter(purposeExpenseRows[1], "renovation"), true);

state.expenses = purposeExpenseRows;
const purposeReport = reportData({});
assert.strictEqual(purposeReport.expensesTotal, 100);
assert.strictEqual(purposeReport.operatingExpensesTotal, 60);
assert.strictEqual(purposeReport.renovationExpensesTotal, 40);
assert.strictEqual(
  purposeReport.operatingProfitWithWorkersPayrollAndInventory - purposeReport.profitWithWorkersPayrollAndInventory,
  40
);
assert.strictEqual(cashboxBreakdown(purposeReport).cashOut, 100);

els.generalExpensePurposeInputs = [
  { value: "operations", checked: false },
  { value: "renovation", checked: true }
];
els.generalExpenseTitleInput.value = "كرسي جديد";
els.generalExpenseAmountInput.value = "75";
els.generalExpenseMethodInput.value = "cash";
els.generalExpenseCategoryInput.value = "other";
els.generalExpenseDateInput.value = "2026-09-23";
els.generalExpenseNoteInput.value = "تجهيز الصالة";
recordGeneralExpense();
const createdRenovationExpense = state.expenses.find((expense) => expense.title === "كرسي جديد");
assert(createdRenovationExpense);
assert.strictEqual(createdRenovationExpense.purpose, "renovation");
editingGeneralExpenseId = createdRenovationExpense.id;
els.generalExpensePurposeInputs[0].checked = true;
els.generalExpensePurposeInputs[1].checked = false;
els.generalExpenseTitleInput.value = "كرسي جديد";
els.generalExpenseAmountInput.value = "75";
els.generalExpenseMethodInput.value = "cash";
els.generalExpenseCategoryInput.value = "other";
els.generalExpenseDateInput.value = "2026-09-23";
els.generalExpenseNoteInput.value = "تمت إعادة التصنيف";
recordGeneralExpense();
assert.strictEqual(state.expenses.find((expense) => expense.id === createdRenovationExpense.id).purpose, "operations");
state.expenses = [];

const healthyReportData = {
  salesTotal: 1000,
  paidTotal: 950,
  debtTotal: 50,
  purchasePaidTotal: 120,
  supplierDirectDebtsTotal: 0,
  supplierCreditNotesTotal: 0,
  purchaseCreditUsedTotal: 0,
  supplierReceiptsTotal: 0,
  workerDueTotal: 0,
  profitWithWorkersPayrollAndInventory: 240,
  customerSummary: { debt: 80, credit: 0 },
  inventorySummary: { count: 0, net: 0, increase: 0, decrease: 0 },
  inventoryWasteTotal: 0,
  saleInvoices: [{}, {}],
  purchases: [],
  workerTransactionSummary: { advances: 0, salaryPaid: 0 }
};
const healthyHealth = reportManagerHealth(healthyReportData, { cashIn: 950, cashOut: 300, cashNet: 650 });
assert.strictEqual(healthyHealth.label, "ممتاز");
assert.strictEqual(healthyHealth.tone, "success");
assert.strictEqual(Math.round(healthyHealth.collectionRate), 95);

const riskyReportData = {
  salesTotal: 1000,
  paidTotal: 400,
  debtTotal: 600,
  purchasePaidTotal: 180,
  supplierDirectDebtsTotal: 70,
  supplierCreditNotesTotal: 0,
  purchaseCreditUsedTotal: 0,
  supplierReceiptsTotal: 0,
  workerDueTotal: 30,
  profitWithWorkersPayrollAndInventory: -25,
  customerSummary: { debt: 900, credit: 0 },
  inventorySummary: { count: 1, net: -15, increase: 0, decrease: 15 },
  inventoryWasteTotal: 5,
  saleInvoices: [{}, {}],
  purchases: [],
  workerTransactionSummary: { advances: 0, salaryPaid: 0 }
};
const riskyHealth = reportManagerHealth(riskyReportData, { cashIn: 400, cashOut: 700, cashNet: -300 });
assert.strictEqual(riskyHealth.label, "خطر");
assert.strictEqual(riskyHealth.tone, "danger");
assert.strictEqual(riskyHealth.customerDebt, 900);

const riskyInsights = reportActionInsights(
  riskyReportData,
  {
    cashIn: 400,
    cashOut: 700,
    cashNet: -300,
    cashOutParts: [
      { label: "مشتريات مدفوعة", amount: 180 },
      { label: "مصروفات عامة", amount: 90 }
    ]
  },
  [{ item: { name: "قهوة" }, stats: { qty: 12, sales: 120, profit: 60 }, workerStats: { qty: 0 } }]
);
assert(riskyInsights.length >= 3 && riskyInsights.length <= 5);
assert(riskyInsights.some((item) => item.title === "الربح النهائي سالب"));
assert(riskyInsights.some((item) => item.title === "التحصيل منخفض"));
assert(riskyInsights.some((item) => item.title === "ديون العملاء الحالية"));

const miniStatements = reportMiniStatements(riskyReportData, { cashIn: 400, cashOut: 700, cashNet: -300 });
assert.strictEqual(miniStatements.length, 4);
assert(miniStatements.some((card) => card.title === "الصندوق" && card.tone === "danger"));
assert(miniStatements.some((card) => card.title === "الجرد" && card.tone === "danger"));

state.tableCount = 3;
state.tableNames = {};
assert.strictEqual(setTableLabel(1, "VIP", { notify: false }), true);
assert.strictEqual(setTableLabel(2, "VIP", { notify: false }), false);
assert.strictEqual(getTableLabel(2), defaultTableLabel(2));
assert.strictEqual(setTableLabel(2, "vip", { notify: false }), false);
state.tableNames = {};
assert.strictEqual(setTableLabel(2, defaultTableLabel(1), { notify: false }), false);
assert.strictEqual(setTableLabel(2, "العائلة", { notify: false }), true);
assert.strictEqual(getTableLabel(2), "العائلة");
state.tableNames = {};

state.purchases = [{
  id: "purchase-status-test",
  number: "PINV-STATUS",
  createdAt: new Date().toISOString(),
  method: "cash",
  items: [{
    id: "purchase-status-line",
    item: "مادة اختفت من السوق",
    qty: 1,
    unit: "كرتونة",
    stockQty: 1,
    stockPerUnit: 1,
    stockUnit: "قطعة",
    amount: 20
  }]
}];
state.purchaseInventoryAdjustments = {};
state.purchaseInventoryStatuses = {};
els.inventorySearchInput.value = "";
els.inventoryScopeInput.value = "purchases";
els.inventoryStatusInput.value = "all";
els.inventoryAvailabilityInput.value = "usable";
const oldMarketItem = purchaseInventoryItems().find((item) => item.name === "مادة اختفت من السوق");
assert(oldMarketItem);
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), true);
assert.strictEqual(lowStockItems().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), true);
adjustPurchaseInventoryStock(oldMarketItem.id, -1);
assert.strictEqual(inventoryItemById(oldMarketItem.id).stockQty, 0);
const shortageSaleLine = {
  id: "sale-uses-empty-purchase-stock",
  name: "صنف يستخدم مادة فارغة",
  qty: 1,
  stockUsage: [{ itemId: oldMarketItem.id, name: oldMarketItem.name, qty: 1, unit: "قطعة" }]
};
const shortageReduce = reduceStockForSoldItems([shortageSaleLine]);
assert.strictEqual(shortageReduce[0].applied, false);
assert.strictEqual(shortageReduce[0].uncoveredQty, 1);
assert.strictEqual(inventoryItemById(oldMarketItem.id).stockQty, 0);
restoreStockForSoldItems([shortageSaleLine]);
assert.strictEqual(inventoryItemById(oldMarketItem.id).stockQty, 0);
setPurchaseInventoryStatus(oldMarketItem.purchaseKey, "clearing");
assert.strictEqual(lowStockItems().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), false);
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), false);
els.inventoryAvailabilityInput.value = "clearing";
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), true);
setPurchaseInventoryStatus(oldMarketItem.purchaseKey, "stopped");
els.inventoryAvailabilityInput.value = "usable";
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), false);
els.inventoryAvailabilityInput.value = "stopped";
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), true);
setPurchaseInventoryStatus(oldMarketItem.purchaseKey, "active");
assert.strictEqual(state.purchaseInventoryStatuses[oldMarketItem.purchaseKey], undefined);
setPurchaseInventoryAlias(oldMarketItem.purchaseKey, "مادة موحدة");
let renamedOldMarketItem = purchaseInventoryItems().find((item) => item.purchaseKey === oldMarketItem.purchaseKey);
assert.strictEqual(renamedOldMarketItem.name, "مادة موحدة");
assert.strictEqual(renamedOldMarketItem.originalName, "مادة اختفت من السوق");
assert.strictEqual(purchaseInventoryItemFromUsage({ name: "مادة موحدة", unit: "قطعة" }).purchaseKey, oldMarketItem.purchaseKey);
setPurchaseInventoryAlias(oldMarketItem.purchaseKey, "مادة اختفت من السوق");
assert.strictEqual(state.purchaseInventoryAliases[oldMarketItem.purchaseKey], undefined);
await hidePurchaseInventoryItem(oldMarketItem.purchaseKey);
renamedOldMarketItem = purchaseInventoryItems().find((item) => item.purchaseKey === oldMarketItem.purchaseKey);
assert.strictEqual(renamedOldMarketItem.hidden, false);
els.inventoryAvailabilityInput.value = "usable";
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), true);
els.inventoryAvailabilityInput.value = "all";
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === oldMarketItem.purchaseKey), true);
restorePurchaseInventoryItem(oldMarketItem.purchaseKey);
assert.strictEqual(state.purchaseInventoryHiddenKeys[oldMarketItem.purchaseKey], undefined);
els.inventoryAvailabilityInput.value = "usable";

state.purchases = [
  {
    id: "purchase-price-old",
    number: "PINV-OLD",
    createdAt: "2026-07-22T08:00:00.000Z",
    method: "cash",
    items: [{
      id: "purchase-price-old-line",
      item: "قهوة خام",
      qty: 1,
      unit: "كيس",
      stockQty: 10,
      stockPerUnit: 10,
      stockUnit: "كيلو",
      amount: 20
    }]
  },
  {
    id: "purchase-price-new",
    number: "PINV-NEW",
    createdAt: "2026-07-22T12:00:00.000Z",
    method: "cash",
    items: [{
      id: "purchase-price-new-line",
      item: "قهوة خام",
      qty: 1,
      unit: "كيس",
      stockQty: 9,
      stockPerUnit: 9,
      stockUnit: "كيلو",
      amount: 45
    }]
  }
];
const expensivePurchaseItem = purchaseInventoryItems().find((item) => item.name === "قهوة خام");
assert(expensivePurchaseItem);
assert.strictEqual(expensivePurchaseItem.lastPurchaseUnitCost, 5);
assert(Math.abs(expensivePurchaseItem.averageUnitCost - (65 / 19)) < 0.0001);
const latestCostMenuItem = normalizeMenuItems([{
  id: "latest-cost-menu-item",
  name: "Latest Cost Drink",
  price: 20,
  cost: 1,
  category: "Tests",
  components: [{
    id: "latest-cost-component",
    itemId: expensivePurchaseItem.id,
    purchaseItemName: expensivePurchaseItem.name,
    qty: 2,
    unit: expensivePurchaseItem.stockUnit
  }]
}])[0];
state.menu.push(latestCostMenuItem);
assert.strictEqual(stockItemRecipeUnitCost(expensivePurchaseItem), 5);
assert.strictEqual(menuItemBaseCost(latestCostMenuItem), 10);
assert.strictEqual(menuItemRecipeCost(latestCostMenuItem), 10);
state.menu = state.menu.filter((item) => item.id !== latestCostMenuItem.id);
renderInventoryStockPanel();
assert(els.inventoryStockList.innerHTML.includes("آخر سعر شراء"));
assert(els.inventoryStockList.innerHTML.includes(money(5)));
state.purchases = [];
state.purchaseInventoryAdjustments = {};
state.purchaseInventoryStatuses = {};
state.purchaseInventoryAliases = {};
state.purchaseInventoryHiddenKeys = {};
state.manualPurchaseInventoryItems = [{
  id: "manual-stock-sugar",
  name: "سكر بني",
  stockQty: 3,
  stockUnit: "كيلو",
  purchaseUnit: "كيس",
  cost: 10,
  status: "active",
  note: "رصيد افتتاحي",
  createdAt: "2026-07-22T08:00:00.000Z"
}];
els.inventoryScopeInput.value = "purchases";
els.inventoryStatusInput.value = "all";
els.inventoryAvailabilityInput.value = "usable";
let manualStockItem = purchaseInventoryItems().find((item) => item.name === "سكر بني");
assert(manualStockItem);
assert.strictEqual(manualStockItem.manualCount, 1);
assert.strictEqual(manualStockItem.manualQty, 3);
assert.strictEqual(manualStockItem.stockQty, 3);
assert.strictEqual(manualStockItem.cost, 10);
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === manualStockItem.purchaseKey), true);
assert.strictEqual(lowStockItems().some((item) => item.purchaseKey === manualStockItem.purchaseKey), true);

state.purchases = [{
  id: "purchase-combine-manual",
  number: "PINV-COMBO",
  createdAt: "2026-07-22T09:00:00.000Z",
  method: "cash",
  items: [{
    id: "purchase-combine-manual-line",
    item: "سكر بني",
    qty: 2,
    unit: "كيس",
    stockQty: 4,
    stockPerUnit: 2,
    stockUnit: "كيلو",
    amount: 20
  }]
}];
manualStockItem = purchaseInventoryItems().find((item) => item.name === "سكر بني");
assert(manualStockItem);
assert.strictEqual(manualStockItem.lineCount, 1);
assert.strictEqual(manualStockItem.manualCount, 1);
assert.strictEqual(manualStockItem.stockQty, 7);
assert(Math.abs(manualStockItem.cost - (50 / 7)) < 0.0001);
const cashBeforeInventoryWaste = cashOnHand().methods.cash.current;
els.inventoryWasteItemInput.value = manualStockItem.id;
els.inventoryWasteQtyInput.value = "2";
els.inventoryWasteReasonInput.value = "كسر اختبار";
addInventoryWaste();
const wasteRecord = state.inventoryWaste[0];
assert(wasteRecord);
assert.strictEqual(wasteRecord.itemName, "سكر بني");
assert.strictEqual(wasteRecord.qty, 2);
assert.strictEqual(wasteRecord.totalCost, 10);
assert.strictEqual(inventoryItemById(manualStockItem.id).stockQty, 5);
assert.strictEqual(reportData({}).inventoryWasteTotal, 10);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeInventoryWaste);
await removeInventoryWaste(wasteRecord.id);
assert.strictEqual(state.inventoryWaste.length, 0);
assert.strictEqual(inventoryItemById(manualStockItem.id).stockQty, 7);

state.purchases = [];
state.purchaseInventoryStatuses = {};
state.manualPurchaseInventoryItems = [{
  id: "manual-stock-stopped",
  name: "مادة يدوية موقوفة",
  stockQty: 1,
  stockUnit: "كرتونة",
  purchaseUnit: "",
  cost: 4,
  status: "stopped",
  createdAt: "2026-07-22T10:00:00.000Z"
}];
const stoppedManualItem = purchaseInventoryItems().find((item) => item.name === "مادة يدوية موقوفة");
assert(stoppedManualItem);
assert.strictEqual(stoppedManualItem.availabilityStatus, "stopped");
assert.strictEqual(lowStockItems().some((item) => item.purchaseKey === stoppedManualItem.purchaseKey), false);
els.inventoryAvailabilityInput.value = "stopped";
assert.strictEqual(inventoryItemsForView().some((item) => item.purchaseKey === stoppedManualItem.purchaseKey), true);
state.manualPurchaseInventoryItems = [];
els.inventoryAvailabilityInput.value = "usable";

state.workers = [{
  id: "worker-partner-test",
  name: "شريك عامل",
  phone: "0590000000",
  salary: 1000,
  active: true,
  createdAt: new Date().toISOString()
}];
state.partners = [normalizePartner({ name: "شريك عامل", sharePercent: 50, workerId: "worker-partner-test" })];
state.openOrders = {
  4: {
    id: "open-order-backup-test",
    tableId: 4,
    customerName: "زبون مفتوح",
    items: [{ id: "tea", name: "شاي", qty: 2, price: 6, cost: 1 }],
    payments: { cash: 0, bank: 0, wallet: 0 },
    discount: 0,
    changeReturned: 0,
    createdAt: new Date().toISOString()
  }
};
await saveInternalBackupNow();
const internalBackupSnapshot = (await latestBackupSnapshot());
const internalBackupState = JSON.parse(internalBackupSnapshot.payload);
const firstInternalBackupKey = backupSnapshotKey(internalBackupSnapshot);
assert.strictEqual(internalBackupState.menu.length, 2);
assert.strictEqual(internalBackupState.workers.length, 1);
assert.strictEqual(internalBackupState.partners.length, 1);
assert.strictEqual(internalBackupState.partners[0].workerId, "worker-partner-test");
assert.strictEqual(internalBackupState.openOrders["4"].items.length, 1);
assert.strictEqual(internalBackupState.auditLog[0].action, "backup.internal");
assert.strictEqual(internalBackupState.auditLog[0].details.savedInsideProgram, true);
state.customers.push({ id: "backup-new-customer", name: "زبون بعد النسخة", phone: "", balance: 0, totalBilled: 0, totalPaid: 0, createdAt: new Date().toISOString() });
await saveInternalBackupNow();
const backupList = await backupSnapshots();
assert(backupList.length >= 2);
assert(backupList.some((snapshot) => backupSnapshotKey(snapshot) === firstInternalBackupKey));
await restoreBackupSnapshotByKey(firstInternalBackupKey);
assert.strictEqual(state.customers.some((customer) => customer.id === "backup-new-customer"), false);
assert.strictEqual(state.openOrders["4"].items.length, 1);
assert.strictEqual(state.auditLog[0].action, "backup.restore");
state.workers = [];
state.partners = [];
state.openOrders = {};
state.auditLog = [];

state.customers = [
  { id: "customer-a", name: "عميل أول", phone: "", balance: 0, totalBilled: 0, totalPaid: 0, createdAt: new Date().toISOString() },
  { id: "customer-b", name: "عميل محفوظ", phone: "", balance: 0, totalBilled: 0, totalPaid: 0, createdAt: new Date().toISOString() }
];
state.workers = [
  normalizeWorker({ id: "worker-a", name: "عامل أول", salary: 500 }),
  normalizeWorker({ id: "worker-b", name: "عامل محفوظ", salary: 600 })
];
selectedCustomerId = "customer-b";
selectedWorkerId = "worker-b";
selectedCategory = "مشروبات";
selectedReportSection = "expenses";
selectedPurchaseSection = "suppliers";
state.view = "reports";
state.selectedTable = 2;
rememberUiLocation();
saveUiState();
const savedUiState = JSON.parse(localStorage.getItem(UI_STATE_KEY));
assert.strictEqual(savedUiState.view, "reports");
assert.strictEqual(savedUiState.selectedTable, 2);
assert.strictEqual(savedUiState.lastSelectedCategory, "مشروبات");
assert.strictEqual(savedUiState.reportSection, "expenses");
assert.strictEqual(savedUiState.purchaseSection, "suppliers");
state.view = "pos";
state.selectedTable = 1;
selectedReportSection = "summary";
selectedPurchaseSection = "invoice";
restoreLastUiLocation();
assert.strictEqual(state.view, "reports");
assert.strictEqual(state.selectedTable, 2);
assert.strictEqual(selectedReportSection, "expenses");
assert.strictEqual(selectedPurchaseSection, "suppliers");
localStorage.removeItem(UI_STATE_KEY);
lastUiSerialized = "";
const rememberedState = normalizeState(JSON.parse(JSON.stringify(state)));
state = rememberedState;
selectedCustomerId = null;
selectedWorkerId = null;
selectedCategory = "الكل";
restoreLastUiLocation();
assert.strictEqual(selectedCustomerId, "customer-b");
assert.strictEqual(selectedWorkerId, "worker-b");
assert.strictEqual(selectedCategory, "مشروبات");
state.selectedTable = 3;
state.openOrders = {
  3: {
    id: "refresh-order-test",
    tableId: 3,
    customerId: "customer-b",
    customerName: "عميل محفوظ",
    customerPhone: "",
    items: [{ id: "tea", name: "شاي", qty: 2, price: 6, cost: 1 }],
    discount: 0,
    paymentMethod: "cash",
    payments: { cash: 0, bank: 0, wallet: 0 },
    changeReturned: 0,
    note: "طلب قبل التحديث",
    createdAt: new Date().toISOString()
  }
};
durableBackupSnapshotForTest = null;
saveState(true);
const immediateSavedState = cafeStorage.snapshot(workspaceRegistry.activeId);
assert.strictEqual(immediateSavedState.selectedTable, 3);
assert.strictEqual(immediateSavedState.openOrders["3"].items[0].qty, 2);
assert.strictEqual(localStorage.getItem(STORAGE_KEY), null);
assert.strictEqual(JSON.parse(durableBackupSnapshotForTest.payload).openOrders["3"].items[0].qty, 2);

localStorage.removeItem(AUTO_BACKUP_KEY);
localStorage.removeItem(BACKUP_HISTORY_KEY);
durableBackupSnapshotForTest = null;
state.openOrders["3"].note = "حفظ خفيف بدون نسخة ثقيلة";
saveState({ immediate: true, backup: false });
const lightSavedState = cafeStorage.snapshot(workspaceRegistry.activeId);
assert.strictEqual(lightSavedState.openOrders["3"].note, "حفظ خفيف بدون نسخة ثقيلة");
assert.strictEqual(localStorage.getItem(AUTO_BACKUP_KEY), null);
assert.strictEqual(localStorage.getItem(BACKUP_HISTORY_KEY), null);
assert.strictEqual(durableBackupSnapshotForTest, null);

const compactPayload = JSON.stringify(state);
localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify([
  backupSnapshot(compactPayload, { source: "auto", createdAt: "2026-01-01T00:06:00.000Z" }),
  backupSnapshot(compactPayload, { source: "auto", createdAt: "2026-01-01T00:05:00.000Z" }),
  backupSnapshot(compactPayload, { source: "auto", createdAt: "2026-01-01T00:04:00.000Z" }),
  backupSnapshot(compactPayload, { source: "auto", createdAt: "2026-01-01T00:03:00.000Z" }),
  backupSnapshot(compactPayload, { source: "manual", createdAt: "2026-01-01T00:02:00.000Z" }),
  backupSnapshot(compactPayload, { source: "daily", createdAt: "2026-01-01T00:01:00.000Z" })
]));
const compactedHistory = trimBackupHistory(legacyBackupSnapshots());
assert.strictEqual(compactedHistory.filter((snapshot) => (snapshot.source || "auto") === "auto").length, MAX_AUTO_BACKUP_HISTORY);
assert(compactedHistory.some((snapshot) => snapshot.source === "manual"));
assert(compactedHistory.some((snapshot) => snapshot.source === "daily"));
localStorage.removeItem(BACKUP_HISTORY_KEY);

const gzipPayload = JSON.stringify(state);
const gzipFile = await compressedBackup(gzipPayload);
assert.strictEqual(gzipFile.type, "application/gzip");
assert.strictEqual(JSON.stringify(await parseBackupFile(gzipFile)), gzipPayload);
assert.strictEqual(JSON.stringify(await parseBackupFile(new Blob([gzipPayload]))), gzipPayload);
localStorage.setItem(STORAGE_KEY, gzipPayload);
const legacyData = await legacyWorkspaceData();
assert.strictEqual(legacyData.profiles[legacyData.registry.activeId].openOrders["3"].note, "حفظ خفيف بدون نسخة ثقيلة");
localStorage.removeItem(STORAGE_KEY);
state.customers = [];
state.workers = [];
state.auditLog = [];

currentUserRole = "cashier";
assert.strictEqual(canAccessView("pos"), true);
assert.strictEqual(canAccessView("invoices"), false);
assert.strictEqual(canAccessView("customers"), false);
assert.strictEqual(canAccessView("reports"), false);
assert.strictEqual(canUsePermission("customer.viewAccounts"), false);
assert.strictEqual(canUsePermission("customer.settle"), false);
assert.strictEqual(canUsePermission("invoice.edit"), false);
assert.strictEqual(canUsePermission("invoice.cancel"), false);
assert.strictEqual(canUsePermission("customer.price"), false);
currentUserRole = "manager";
assert.strictEqual(canAccessView("reports"), true);
assert.strictEqual(canAccessView("customers"), true);
assert.strictEqual(canUsePermission("customer.viewAccounts"), true);
assert.strictEqual(canUsePermission("invoice.edit"), true);
assert.strictEqual(canUsePermission("invoice.cancel"), true);

state.invoices = [
  { id: "ledger-new-sale", number: "L-3", type: "sale", status: "debt", customerId: "ledger-customer", customerName: "عميل كشف", total: 10, paid: 6, delta: 4, createdAt: "2024-01-03T10:00:00.000Z" },
  { id: "ledger-payment", number: "L-2", type: "payment", status: "payment", customerId: "ledger-customer", customerName: "عميل كشف", total: 0, paid: 5, discount: 2, delta: -7, createdAt: "2024-01-02T10:00:00.000Z" },
  { id: "ledger-old-sale", number: "L-1", type: "sale", status: "debt", customerId: "ledger-customer", customerName: "عميل كشف", total: 20, paid: 0, delta: 20, createdAt: "2024-01-01T10:00:00.000Z" }
];
const ledgerRows = customerLedgerRows("ledger-customer");
assert.strictEqual(ledgerRows[0].invoice.id, "ledger-new-sale");
assert.strictEqual(ledgerRows[0].before, 13);
assert.strictEqual(ledgerRows[0].delta, 4);
assert.strictEqual(ledgerRows[0].after, 17);
assert.strictEqual(ledgerRows[1].invoice.id, "ledger-payment");
assert.strictEqual(ledgerRows[1].before, 20);
assert.strictEqual(ledgerRows[1].delta, -7);
assert.strictEqual(ledgerRows[1].after, 13);
assert(renderCustomerLedgerBalance(ledgerRows[0]).includes(balanceText(13)));
assert(renderCustomerLedgerBalance(ledgerRows[0]).includes(balanceText(17)));

state.invoices = [{
  id: "history",
  type: "sale",
  items: [{ id: "tea", name: "شاي", qty: 4, price: 6 }],
  createdAt: new Date().toISOString()
}];
assert.strictEqual(getQuickSaleItems(2)[0].id, "tea");
state.invoices = [];

function resetCheckoutFields() {
  els.customerNameInput.value = "";
  els.customerPhoneInput.value = "";
  els.customerSelect.value = "";
  els.discountInput.value = "";
  els.paymentMethodInput.value = "cash";
  els.paymentAmountInput.value = "";
  els.changeReturnedInput.value = "";
  els.noteInput.value = "";
}

resetCheckoutFields();

state.menu.push(...normalizeMenuItems([{
  id: "stock-cake",
  name: "كيك مخزون",
  price: 5,
  cost: 1,
  category: "حلويات",
  stockQty: 5,
  stockUnit: "قطعة"
}]));
const stockCake = () => state.menu.find((item) => item.id === "stock-cake");
state.selectedTable = 1;
state.openOrders = {};
addItem("stock-cake");
assert.strictEqual(stockCake().stockQty, 4);
let stockOrder = getOpenOrder();
assert.strictEqual(stockOrder.items[0].stockReservedQty, 1);
updateLine("stock-cake", "inc");
assert.strictEqual(stockCake().stockQty, 3);
assert.strictEqual(stockOrder.items[0].stockReservedQty, 2);
updateLine("stock-cake", "dec");
assert.strictEqual(stockCake().stockQty, 4);
assert.strictEqual(stockOrder.items[0].qty, 1);
assert.strictEqual(stockOrder.items[0].stockReservedQty, 1);
updateLine("stock-cake", "remove");
assert.strictEqual(stockCake().stockQty, 5);
assert.strictEqual(stockOrder.items.length, 0);

addItem("stock-cake");
assert.strictEqual(stockCake().stockQty, 4);
const orderBeforeNewOrder = getOpenOrder();
assert.strictEqual(orderBeforeNewOrder.items.length, 1);
startNewOrderForTable(1, { toast: false });
assert.strictEqual(stockCake().stockQty, 5);
assert.strictEqual(getOpenOrder(1).items.length, 0);
assert.notStrictEqual(getOpenOrder(1).id, orderBeforeNewOrder.id);

addItem("stock-cake");
assert.strictEqual(stockCake().stockQty, 4);
els.paymentAmountInput.value = "5";
await closeInvoice();
assert.strictEqual(stockCake().stockQty, 4);
assert.strictEqual(state.invoices[0].items[0].stockReservedQty, 1);
await cancelInvoice(state.invoices[0].id);
assert.strictEqual(stockCake().stockQty, 5);
state.invoices = [];
state.openOrders = {};
lastClosedInvoice = null;
confirmMessages.length = 0;
resetCheckoutFields();

state.selectedTable = 1;
addItem("tea");
let mergeSource = getOpenOrder();
mergeSource.payments = { cash: 2, bank: 0, wallet: 0 };
mergeSource.note = "source note";
state.openOrders["2"] = {
  id: "target-order",
  tableId: 2,
  customerId: null,
  customerName: "",
  customerPhone: "",
  items: [{ id: "coffee", name: "ظ‚ظ‡ظˆط©", qty: 1, price: 8, cost: 2 }],
  discount: 1,
  paymentMethod: "bank",
  payments: { cash: 0, bank: 5, wallet: 0 },
  changeReturned: 0,
  note: "target note",
  createdAt: new Date().toISOString()
};
assert.strictEqual(await mergeSelectedTableInto(2), true);
assert.strictEqual(state.selectedTable, 2);
assert.strictEqual(state.openOrders["1"], undefined);
assert.strictEqual(state.openOrders["2"].items.length, 2);
assert.strictEqual(paymentTotal(state.openOrders["2"].payments), 7);
assert(state.openOrders["2"].note.includes("source note"));
assert.strictEqual(state.auditLog[0].action, "table.merge");
confirmMessages.length = 0;
state.openOrders = {};
state.selectedTable = 1;
state.auditLog = [];
resetCheckoutFields();

addMenuItemFromGrid("coffee", "large");
let order = getOpenOrder();
assert.strictEqual(order.items.length, 1);
assert.strictEqual(order.items[0].name, "قهوة - كبير");
assert.strictEqual(order.items[0].price, 12);
addMenuItemFromGrid("coffee");
assert.strictEqual(order.items.length, 1);
assert.strictEqual(order.items[0].qty, 2);

els.paymentAmountInput.value = "24";
await closeInvoice();
assert.strictEqual(state.invoices.length, 1);
assert.strictEqual(state.invoices[0].status, "paid");
assert.strictEqual(state.invoices[0].paid, 24);
assert.strictEqual(confirmMessages.length, 0);

resetCheckoutFields();
addItem("tea");
els.customerNameInput.value = "أبو أحمد";
await closeInvoice();
assert.strictEqual(state.invoices.length, 2);
assert.strictEqual(state.invoices[0].status, "debt");
assert.strictEqual(confirmMessages.length, 1);
assert(confirmMessages[0].includes("مبلغ الدين"));
const customer = state.customers.find((item) => item.name === "أبو أحمد");
assert(customer);
assert.strictEqual(customer.balance, 6);
const debtSoldTeaStats = menuItemProfitStats("tea", {});
assert.strictEqual(debtSoldTeaStats.qty, 1);
assert.strictEqual(debtSoldTeaStats.sales, 6);
assert.strictEqual(reportItemRows({}).some((row) => row.item.id === "tea" && row.stats.qty === 1), true);

selectedCustomerId = customer.id;
settlementDebtMode = false;
applySettlementMode(customer);
startCustomerSettlement(customer.id);
assert.strictEqual(Number(els.settlementAmountInput.value), 6);
els.settlementAmountInput.value = "5";
els.settlementDiscountInput.value = "";
els.settlementMethodInput.value = "cash";
recordSettlement({ preventDefault() {} });

assert.strictEqual(state.invoices.length, 3);
assert.strictEqual(state.invoices[0].type, "payment");
assert.strictEqual(customer.balance, 1);
assert.strictEqual(invoiceFinancialType(state.invoices[0]), "payment");
assert.strictEqual(invoiceFinancialType(state.invoices[1]), "sale-debt");
assert.strictEqual(invoiceFinancialType(state.invoices[2]), "sale-paid");
assert.strictEqual(statusText("credit"), "مدفوعة + رصيد");
const paymentsFilter = { query: "", recordType: "payment", minDate: "", maxDate: "" };
const debtSalesFilter = { query: "", recordType: "sale-debt", minDate: "", maxDate: "" };
const allSalesFilter = { query: "", recordType: "sales", minDate: "", maxDate: "" };
assert.strictEqual(invoiceMatchesFilters(state.invoices[0], paymentsFilter), true);
assert.strictEqual(invoiceMatchesFilters(state.invoices[1], paymentsFilter), false);
assert.strictEqual(invoiceMatchesFilters(state.invoices[1], debtSalesFilter), true);
assert.strictEqual(invoiceMatchesFilters(state.invoices[2], allSalesFilter), true);
assert.strictEqual(invoiceMatchesFilters({
  id: "credit-filter-test",
  number: "CREDIT-FILTER",
  type: "sale",
  status: "credit",
  customerName: "عميل رصيد",
  total: 10,
  paid: 12,
  delta: -2,
  payments: { cash: 12, bank: 0, wallet: 0 },
  createdAt: new Date().toISOString()
}, { query: "", recordType: "sale-credit", minDate: "", maxDate: "" }), true);
assert.strictEqual(invoiceRecordFilterLabel("sale-credit"), "دفع زيادة وأصبح له رصيد");
const invoiceSummary = buildInvoiceFinancialSummary(state.invoices);
assert.strictEqual(invoiceSummary.salesTotal, 30);
assert.strictEqual(invoiceSummary.paidNoDebt, 24);
assert.strictEqual(invoiceSummary.salePaidAtSale, 24);
assert.strictEqual(invoiceSummary.saleDebt, 6);
assert.strictEqual(invoiceSummary.debtSettled, 5);
assert.strictEqual(invoiceSummary.netCollected, 29);
const paidInvoiceId = state.invoices[2].id;
await cancelInvoice(paidInvoiceId);
const cancelledInvoice = state.invoices.find((invoice) => invoice.id === paidInvoiceId);
assert.strictEqual(cancelledInvoice.type, "cancelled");
assert.strictEqual(cancelledInvoice.status, "cancelled");
assert.strictEqual(cancelledInvoice.cancelledReason, "test reason");
assert.strictEqual(cancelledInvoice.cancelledOriginal.total, 24);
const afterCancelSummary = buildInvoiceFinancialSummary(state.invoices);
assert.strictEqual(afterCancelSummary.salesTotal, 6);
assert.strictEqual(afterCancelSummary.paidNoDebt, 0);
assert.strictEqual(afterCancelSummary.saleDebt, 6);
assert.strictEqual(afterCancelSummary.debtSettled, 5);
assert.strictEqual(afterCancelSummary.netCollected, 5);
assert.strictEqual(cashOnHand().methods.cash.current, 5);

const cashBeforeLegacyChange = cashOnHand().methods.cash.current;
const legacyChangeInvoice = {
  id: "legacy-change",
  number: "LEGACY-CHANGE",
  type: "sale",
  status: "paid",
  customerName: "زبون نقدي",
  items: [{ id: "tea", name: "شاي", qty: 1, price: 10, cost: 1 }],
  subtotal: 10,
  total: 10,
  paid: 10,
  received: 20,
  changeReturned: 10,
  delta: 0,
  payments: { cash: 20, bank: 0, wallet: 0 },
  createdAt: new Date().toISOString()
};
state.invoices.unshift(legacyChangeInvoice);
assert.strictEqual(invoicePaymentTotals([legacyChangeInvoice]).cash, 10);
assert.strictEqual(cashOnHand().methods.cash.current - cashBeforeLegacyChange, 10);

const cashBeforeCancelledLegacy = cashOnHand().methods.cash.current;
state.invoices.unshift({
  ...legacyChangeInvoice,
  id: "legacy-cancelled",
  number: "LEGACY-CANCELLED",
  status: "cancelled",
  cancelledAt: new Date().toISOString(),
  payments: { cash: 999, bank: 0, wallet: 0 }
});
assert.strictEqual(invoicePaymentTotals([state.invoices[0]]).cash, 0);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeCancelledLegacy);
assert.strictEqual(reportSaleInvoices({}).some((invoice) => invoice.id === "legacy-cancelled"), false);
assert.strictEqual(reportTopItemRows({}).find((row) => row.name === "شاي").qty, 2);
assert.strictEqual(reportTopItemRows({}).find((row) => row.name === "شاي").sales, 16);
assert.strictEqual(menuItemProfitStats("tea", {}).qty, 2);
assert.deepStrictEqual(monthSalesProfit({}), {
  sales: reportData({}).salesTotal,
  profit: reportData({}).itemProfit,
  count: reportData({}).saleInvoices.length
});

const cashBeforePartialPurchase = cashOnHand().methods.cash.current;
const partialPurchase = {
  id: "partial-purchase",
  supplier: "مورد تجريبي",
  method: "cash",
  amount: 20,
  paidAmount: 6,
  createdAt: new Date().toISOString()
};
state.purchases.push(partialPurchase);
assert.strictEqual(purchasePaymentTotals([partialPurchase]).cash, 6);
assert.strictEqual(purchaseSupplierDebt(partialPurchase), 14);
assert.strictEqual(reportData({}).purchasePaidTotal, 6);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforePartialPurchase - 6);

const boxBeforeSplitPurchase = cashOnHand();
const splitPurchase = {
  id: "split-purchase",
  supplier: "مورد تقسيم",
  method: "cash",
  amount: 30,
  paidAmount: 20,
  payments: { cash: 7, bank: 13, wallet: 0 },
  createdAt: new Date().toISOString()
};
state.purchases.push(splitPurchase);
assert.strictEqual(purchasePaidAmount(splitPurchase), 20);
assert.strictEqual(purchaseSupplierDebt(splitPurchase), 10);
assert.strictEqual(purchasePaymentTotals([splitPurchase]).cash, 7);
assert.strictEqual(purchasePaymentTotals([splitPurchase]).bank, 13);
assert.strictEqual(purchasePaymentTotals([splitPurchase]).wallet, 0);
assert.strictEqual(purchasePaymentCategory(splitPurchase), "mixed");
assert(purchasePaymentText(splitPurchase).includes("تطبيق بنك"));
assert.strictEqual(cashOnHand().methods.cash.current, boxBeforeSplitPurchase.methods.cash.current - 7);
assert.strictEqual(cashOnHand().methods.bank.current, boxBeforeSplitPurchase.methods.bank.current - 13);

// دفع أكثر من قيمة فاتورة المورد يخرج كاملاً من الصندوق ويصبح الفرق رصيداً لنا عنده.
const cashBeforeOverpaidPurchase = cashOnHand().methods.cash.current;
const overpaidPurchase = {
  id: "overpaid-purchase",
  supplier: "مورد دفع زائد",
  method: "cash",
  amount: 20,
  payments: { cash: 30, bank: 0, wallet: 0 },
  createdAt: new Date().toISOString()
};
state.purchases.push(overpaidPurchase);
assert.strictEqual(purchasePaidAmount(overpaidPurchase), 30);
assert.strictEqual(purchaseSupplierDebt(overpaidPurchase), 0);
assert.strictEqual(purchaseSupplierOverpayment(overpaidPurchase), 10);
assert.strictEqual(supplierBalanceForName("مورد دفع زائد").credit, 10);
assert.strictEqual(supplierBalanceForName("مورد دفع زائد").purchaseOverpayments, 10);
assert(purchasePaymentText(overpaidPurchase).includes("رصيد جديد عند المورد"));
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeOverpaidPurchase - 30);
state.purchases = state.purchases.filter((purchase) => purchase.id !== overpaidPurchase.id);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeOverpaidPurchase);

els.purchaseCashPaidInput.value = "30";
els.purchaseBankPaidInput.value = "";
els.purchaseWalletPaidInput.value = "";
const overpaidInputResult = readPurchasePaymentInputs(20, 0, "cash");
assert.strictEqual(overpaidInputResult.error, undefined);
assert.strictEqual(overpaidInputResult.paidAmount, 30);
clearPurchasePaymentInputs();

const cashBeforeDiscountedPurchase = cashOnHand().methods.cash.current;
const discountedPurchase = {
  id: "discounted-purchase",
  supplier: "مورد خصم",
  method: "cash",
  subtotal: 25,
  discount: 5,
  amount: 20,
  paidAmount: 12,
  payments: { cash: 12, bank: 0, wallet: 0 },
  items: [{ id: "discounted-line", item: "سكر", qty: 1, unit: "كيس", stockQty: 1, stockUnit: "كيس", amount: 25 }],
  createdAt: new Date().toISOString()
};
state.purchases.push(discountedPurchase);
assert.strictEqual(purchaseSubtotal(discountedPurchase), 25);
assert.strictEqual(purchaseDiscount(discountedPurchase), 5);
assert.strictEqual(purchaseAmount(discountedPurchase), 20);
assert.strictEqual(purchasePaidAmount(discountedPurchase), 12);
assert.strictEqual(purchaseSupplierDebt(discountedPurchase), 8);
assert.strictEqual(purchasePaymentTotals([discountedPurchase]).cash, 12);
assert.strictEqual(reportData({}).purchaseDiscountTotal, 5);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeDiscountedPurchase - 12);

const cashBeforeSavedDiscountedPurchase = cashOnHand().methods.cash.current;
purchaseDraftItems = [{
  id: "saved-discount-line",
  item: "طحين",
  qty: 2,
  unit: "كيس",
  stockPerUnit: 1,
  stockQty: 2,
  stockUnit: "كيس",
  unitCost: 20,
  amount: 40
}];
els.purchaseSupplierInput.value = "مورد حفظ خصم";
els.purchaseMethodInput.value = "cash";
els.purchaseNoteInput.value = "";
els.purchaseDiscountInput.value = "10";
els.purchaseCashPaidInput.value = "15";
els.purchaseBankPaidInput.value = "";
els.purchaseWalletPaidInput.value = "";
els.purchaseSupplierCreditUsedInput.value = "";
savePurchaseInvoice();
const savedDiscountedPurchase = state.purchases.find((entry) => entry.supplier === "مورد حفظ خصم");
assert(savedDiscountedPurchase);
assert.strictEqual(savedDiscountedPurchase.subtotal, 40);
assert.strictEqual(savedDiscountedPurchase.discount, 10);
assert.strictEqual(savedDiscountedPurchase.amount, 30);
assert.strictEqual(savedDiscountedPurchase.paidAmount, 15);
assert.strictEqual(purchaseSupplierDebt(savedDiscountedPurchase), 15);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSavedDiscountedPurchase - 15);
assert.strictEqual(reportData({}).purchaseDiscountTotal, 15);
assert.strictEqual(els.purchaseDiscountInput.value, "");

// تاريخ فاتورة المشتريات يُحفظ كما اختاره المستخدم، والدين يحتاج اسم مورد.
const purchasesBeforeMissingSupplier = state.purchases.length;
purchaseDraftItems = [{
  id: "dated-debt-line",
  item: "مادة بتاريخ مختار",
  qty: 1,
  unit: "كيس",
  stockPerUnit: 1,
  stockQty: 1,
  stockUnit: "كيس",
  unitCost: 22,
  amount: 22
}];
els.purchaseSupplierInput.value = "";
els.purchaseDateInput.value = "2026-07-21";
els.purchaseCashPaidInput.value = "0";
els.purchaseBankPaidInput.value = "";
els.purchaseWalletPaidInput.value = "";
savePurchaseInvoice();
assert.strictEqual(state.purchases.length, purchasesBeforeMissingSupplier);
assert.strictEqual(purchaseDraftItems.length, 1);
els.purchaseSupplierInput.value = "مورد التاريخ";
savePurchaseInvoice();
const datedDebtPurchase = state.purchases.find((entry) => entry.supplier === "مورد التاريخ");
assert(datedDebtPurchase);
assert.strictEqual(datedDebtPurchase.createdAt.slice(0, 10), "2026-07-21");
assert.strictEqual(purchaseSupplierDebt(datedDebtPurchase), 22);
assert.strictEqual(els.purchaseDateInput.value, todayDateInputValue());

const cashBeforeZeroPaidPurchase = cashOnHand().methods.cash.current;
const zeroPaidPurchase = {
  id: "zero-paid-purchase",
  supplier: "مورد صفر",
  method: "cash",
  amount: 18,
  paidAmount: 0,
  createdAt: new Date().toISOString()
};
state.purchases.push(zeroPaidPurchase);
assert.strictEqual(purchasePaidAmount(zeroPaidPurchase), 0);
assert.strictEqual(purchaseSupplierDebt(zeroPaidPurchase), 18);
assert.strictEqual(purchasePaymentTotals([zeroPaidPurchase]).cash, 0);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeZeroPaidPurchase);

const boxBeforeGeneralExpense = cashOnHand();
els.generalExpenseDateInput.value = "2026-07-23";
els.generalExpenseTitleInput.value = "General expense edit";
els.generalExpenseCategoryInput.value = "rent";
els.generalExpenseAmountInput.value = "9";
els.generalExpenseMethodInput.value = "cash";
els.generalExpenseNoteInput.value = "before edit";
recordGeneralExpense({ preventDefault() {} });
const generalExpense = state.expenses.find((entry) => entry.title === "General expense edit");
assert(generalExpense);
assert.strictEqual(generalExpense.amount, 9);
assert.strictEqual(generalExpense.method, "cash");
assert.strictEqual(generalExpense.category, "rent");
assert.strictEqual(cashOnHand().methods.cash.current, boxBeforeGeneralExpense.methods.cash.current - 9);
startEditGeneralExpense(generalExpense.id);
assert.strictEqual(editingGeneralExpenseId, generalExpense.id);
assert.strictEqual(els.generalExpenseTitleInput.value, "General expense edit");
assert.strictEqual(els.generalExpenseCategoryInput.value, "rent");
els.generalExpenseTitleInput.value = "General expense edited";
els.generalExpenseCategoryInput.value = "maintenance";
els.generalExpenseAmountInput.value = "14";
els.generalExpenseMethodInput.value = "bank";
els.generalExpenseNoteInput.value = "after edit";
recordGeneralExpense({ preventDefault() {} });
const editedGeneralExpense = state.expenses.find((entry) => entry.id === generalExpense.id);
assert.strictEqual(editedGeneralExpense.title, "General expense edited");
assert.strictEqual(editedGeneralExpense.amount, 14);
assert.strictEqual(editedGeneralExpense.method, "bank");
assert.strictEqual(editedGeneralExpense.category, "maintenance");
assert.strictEqual(editedGeneralExpense.note, "after edit");
assert.strictEqual(editingGeneralExpenseId, null);
assert.strictEqual(cashOnHand().methods.cash.current, boxBeforeGeneralExpense.methods.cash.current);
assert.strictEqual(cashOnHand().methods.bank.current, boxBeforeGeneralExpense.methods.bank.current - 14);
assert(state.auditLog.some((entry) => entry.action === "expense.edit" && entry.details.id === generalExpense.id));
resetGeneralExpenseForm();
assert.strictEqual(els.generalExpenseCancelEditButton.hidden, true);
assert.strictEqual(els.generalExpenseCategoryInput.value, "operations");

const cashBeforeSupplierPayment = cashOnHand().methods.cash.current;
state.supplierPayments = state.supplierPayments || [];
state.supplierPayments.push({
  id: "supplier-payment-test",
  supplier: "مورد تجريبي",
  method: "cash",
  amount: 4,
  createdAt: new Date().toISOString()
});
assert.strictEqual(reportData({}).supplierPaymentsTotal, 4);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSupplierPayment - 4);
assert.strictEqual(supplierBalanceForName("مورد تجريبي").debt, 10);
const supplierAccount = supplierAccountForName(partialPurchase.supplier);
assert.strictEqual(supplierAccount.purchaseCount, 1);
assert.strictEqual(supplierAccount.purchasesDebt, 14);
assert.strictEqual(supplierAccount.paidOut, 4);
assert.strictEqual(supplierAccount.debt, 10);
assert.strictEqual(supplierAccountRows(partialPurchase.supplier).length, 2);
selectedSupplierName = partialPurchase.supplier;
renderSupplierDebts();
const supplierDebtListEl = document.querySelector("#supplierDebtList");
assert(supplierDebtListEl.innerHTML.includes("supplier-detail-panel"));
assert(supplierDebtListEl.innerHTML.includes(partialPurchase.supplier));
assert(supplierDebtListEl.innerHTML.includes("data-edit-purchase"));
selectedSupplierName = "";
renderSupplierDebts();
assert(supplierDebtListEl.innerHTML.includes("data-open-supplier"));

const cashBeforeSupplierDirectDebt = cashOnHand().methods.cash.current;
state.supplierTransactions = state.supplierTransactions || [];
state.supplierTransactions.push({
  id: "supplier-direct-debt-test",
  supplier: "Direct Supplier",
  type: "debt_increase",
  method: "cash",
  amount: 30,
  createdAt: new Date().toISOString()
});
assert.strictEqual(reportData({}).supplierDirectDebtsTotal, 30);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSupplierDirectDebt);
assert.strictEqual(supplierBalanceForName("Direct Supplier").debt, 30);
const directSupplierAccount = supplierAccountForName("Direct Supplier");
assert.strictEqual(directSupplierAccount.purchaseCount, 0);
assert.strictEqual(directSupplierAccount.directDebts, 30);
assert.strictEqual(directSupplierAccount.debt, 30);
assert.strictEqual(supplierAccountRows("Direct Supplier").length, 1);
selectedSupplierName = "Direct Supplier";
renderSupplierDebts();
assert(supplierDebtListEl.innerHTML.includes("supplier-detail-panel"));
assert(supplierDebtListEl.innerHTML.includes("supplier-direct-debt-test"));
selectedSupplierName = "";

const cashBeforeDirectSupplierPayment = cashOnHand().methods.cash.current;
state.supplierTransactions.push({
  id: "supplier-direct-debt-payment-test",
  supplier: "Direct Supplier",
  type: "payment_out",
  method: "cash",
  amount: 12,
  createdAt: new Date().toISOString()
});
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeDirectSupplierPayment - 12);
assert.strictEqual(supplierBalanceForName("Direct Supplier").debt, 18);

const cashBeforeSupplierCredit = cashOnHand().methods.cash.current;
state.supplierTransactions.push({
  id: "supplier-credit-test",
  supplier: "مورد رصيد",
  type: "credit_note",
  method: "cash",
  amount: 12,
  createdAt: new Date().toISOString()
});
assert.strictEqual(supplierBalanceForName("مورد رصيد").credit, 12);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSupplierCredit);

const cashBeforeSupplierReceipt = cashOnHand().methods.cash.current;
state.supplierTransactions.push({
  id: "supplier-receipt-test",
  supplier: "مورد رصيد",
  type: "receipt_in",
  method: "cash",
  amount: 7,
  createdAt: new Date().toISOString()
});
assert.strictEqual(reportData({}).supplierReceiptsTotal, 7);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSupplierReceipt + 7);
assert.strictEqual(supplierBalanceForName("مورد رصيد").credit, 5);

const cashBeforeCreditPurchase = cashOnHand().methods.cash.current;
const creditPurchase = {
  id: "credit-purchase",
  supplier: "مورد رصيد",
  method: "cash",
  amount: 10,
  paidAmount: 2,
  supplierCreditUsed: 5,
  createdAt: new Date().toISOString()
};
state.purchases.push(creditPurchase);
assert.strictEqual(purchaseSupplierDebt(creditPurchase), 3);
assert.strictEqual(purchasePaymentTotals([creditPurchase]).cash, 2);
assert.strictEqual(purchasePaymentCategory(creditPurchase), "paid-credit");
assert(purchasePaymentText(creditPurchase).includes("رصيد مورد"));
assert.strictEqual(reportData({}).purchaseCreditUsedTotal, 5);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeCreditPurchase - 2);
assert.strictEqual(supplierBalanceForName("مورد رصيد").debt, 3);

const cashBeforeSupplierCreditEdit = cashOnHand().methods.cash.current;
const supplierCreditTransaction = state.supplierTransactions.find((entry) => entry.id === "supplier-credit-test");
supplierCreditTransaction.amount = 20;
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSupplierCreditEdit);
assert.strictEqual(supplierBalanceForName(creditPurchase.supplier).credit, 5);

const cashBeforeSupplierReceiptEdit = cashOnHand().methods.cash.current;
const supplierReceiptTransaction = state.supplierTransactions.find((entry) => entry.id === "supplier-receipt-test");
supplierReceiptTransaction.amount = 4;
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSupplierReceiptEdit - 3);
assert.strictEqual(supplierBalanceForName(creditPurchase.supplier).credit, 8);

const cashBeforeSupplierPaymentDelete = cashOnHand().methods.cash.current;
state.supplierPayments = state.supplierPayments.filter((entry) => entry.id !== "supplier-payment-test");
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeSupplierPaymentDelete + 4);
assert.strictEqual(supplierBalanceForName(partialPurchase.supplier).debt, 14);

state.workers = state.workers || [];
state.workerTransactions = state.workerTransactions || [];
const workerPaymentInBeforeCash = cashOnHand().methods.cash.current;
const workerPaymentInBeforeReport = reportData({});
const workerPaymentInDay = new Date().toISOString().slice(0, 10);
const workerPaymentInWorker = normalizeWorker({
  id: "worker-payment-in-test",
  name: "عامل دفع",
  salary: 0,
  periodFrom: workerPaymentInDay,
  createdAt: new Date().toISOString()
});
state.workers.push(workerPaymentInWorker);
state.workerTransactions.push({
  id: "worker-payment-in-transaction",
  workerId: workerPaymentInWorker.id,
  workerName: workerPaymentInWorker.name,
  type: WORKER_PAYMENT_IN_TYPE,
  amount: 100,
  method: "cash",
  createdAt: new Date().toISOString()
});
const workerPaymentInAccount = workerAccountForRange(workerPaymentInWorker, { minDate: workerPaymentInDay, maxDate: workerPaymentInDay });
assert.strictEqual(workerPaymentInAccount.paymentIn, 100);
assert.strictEqual(workerPaymentInAccount.due, 100);
assert.strictEqual(cashOnHand().methods.cash.current, workerPaymentInBeforeCash + 100);
const workerPaymentInAfterReport = reportData({});
assert.strictEqual(workerPaymentInAfterReport.workerTransactionSummary.paymentIn - Number(workerPaymentInBeforeReport.workerTransactionSummary.paymentIn || 0), 100);
assert.strictEqual(workerPaymentInAfterReport.workerTransactionInPayments.cash - Number(workerPaymentInBeforeReport.workerTransactionInPayments?.cash || 0), 100);

selectedWorkerId = workerPaymentInWorker.id;
const boxBeforeWorkerTransactionEdit = cashOnHand();
startEditWorkerTransaction("worker-payment-in-transaction");
assert.strictEqual(editingWorkerTransactionId, "worker-payment-in-transaction");
els.workerTransactionTypeInput.value = WORKER_ADVANCE_TYPE;
els.workerTransactionAmountInput.value = "80";
els.workerTransactionMethodInput.value = "bank";
els.workerTransactionNoteInput.value = "edited advance";
recordWorkerTransaction({ preventDefault() {} });
const editedWorkerTransaction = state.workerTransactions.find((entry) => entry.id === "worker-payment-in-transaction");
assert.strictEqual(editedWorkerTransaction.type, WORKER_ADVANCE_TYPE);
assert.strictEqual(editedWorkerTransaction.amount, 80);
assert.strictEqual(editedWorkerTransaction.method, "bank");
assert.strictEqual(editingWorkerTransactionId, null);
assert.strictEqual(cashOnHand().methods.cash.current, boxBeforeWorkerTransactionEdit.methods.cash.current - 100);
assert.strictEqual(cashOnHand().methods.bank.current, boxBeforeWorkerTransactionEdit.methods.bank.current - 80);

state.workerConsumptions = state.workerConsumptions || [];
const stockBeforeWorkerDrink = stockCake().stockQty;
const boxBeforeWorkerDrink = cashOnHand();
workerConsumptionMode = "worker_price";
els.expenseDateInput.value = workerPaymentInDay;
els.expenseNoItemToggle.checked = false;
els.workerItemInput.value = "stock-cake";
els.workerQtyInput.value = "1";
els.expenseAmountInput.value = "5";
els.expenseMethodInput.value = "cash";
els.expenseNoteInput.value = "before edit";
recordExpense({ preventDefault() {} });
const workerDrink = state.workerConsumptions[0];
assert.strictEqual(workerDrink.itemId, "stock-cake");
assert.strictEqual(stockCake().stockQty, stockBeforeWorkerDrink - 1);
assert.strictEqual(cashOnHand().methods.cash.current, boxBeforeWorkerDrink.methods.cash.current + 5);
startEditWorkerConsumption(workerDrink.id);
assert.strictEqual(editingWorkerConsumptionId, workerDrink.id);
els.workerQtyInput.value = "2";
els.expenseAmountInput.value = "6";
els.expenseMethodInput.value = "bank";
els.expenseNoteInput.value = "after edit";
recordExpense({ preventDefault() {} });
const editedWorkerDrink = state.workerConsumptions.find((entry) => entry.id === workerDrink.id);
assert.strictEqual(editedWorkerDrink.qty, 2);
assert.strictEqual(editedWorkerDrink.price, 6);
assert.strictEqual(editedWorkerDrink.total, 12);
assert.strictEqual(editedWorkerDrink.method, "bank");
assert.strictEqual(editingWorkerConsumptionId, null);
assert.strictEqual(stockCake().stockQty, stockBeforeWorkerDrink - 2);
assert.strictEqual(cashOnHand().methods.cash.current, boxBeforeWorkerDrink.methods.cash.current);
assert.strictEqual(cashOnHand().methods.bank.current, boxBeforeWorkerDrink.methods.bank.current + 12);

const cashBeforeOwnerWithdrawal = cashOnHand().methods.cash.current;
state.ownerWithdrawals = state.ownerWithdrawals || [];
state.ownerWithdrawals.push({
  id: "owner-withdrawal-test",
  method: "cash",
  amount: 3,
  createdAt: new Date().toISOString()
});
assert.strictEqual(reportData({}).ownerWithdrawalsTotal, 3);
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforeOwnerWithdrawal - 3);
state.ownerWithdrawals.push({
  id: "period-bound-withdrawal-test",
  method: "cash",
  amount: 17,
  source: "period_close",
  periodFrom: "2024-02-01",
  periodTo: "2024-02-29",
  createdAt: new Date().toISOString()
});
assert.strictEqual(reportData({ minDate: "2024-02-01", maxDate: "2024-02-29" }).ownerWithdrawalsTotal, 17);
state.workerTransactions = state.workerTransactions || [];
state.workerTransactions.push({
  id: "period-close-salary-test",
  workerId: "worker-test",
  workerName: "عامل تجربة",
  type: "salary_payment",
  amount: 11,
  method: "cash",
  note: "تسوية حساب عند إغلاق فترة 2024-02-01 — 2024-02-29",
  source: "period_close",
  periodFrom: "2024-02-01",
  periodTo: "2024-02-29",
  createdAt: new Date().toISOString()
});
state.workerTransactions.push({
  id: "normal-salary-test",
  workerId: "worker-test",
  workerName: "عامل تجربة",
  type: "salary_payment",
  amount: 9,
  method: "cash",
  note: "قبضة عادية",
  createdAt: "2024-02-10T12:00:00.000Z"
});
const deletedPeriodStats = deleteClosePeriodGeneratedEntries({ id: "close-test", from: "2024-02-01", to: "2024-02-29" });
assert.strictEqual(deletedPeriodStats.ownerWithdrawals, 1);
assert.strictEqual(deletedPeriodStats.workerTransactions, 1);
assert(!state.ownerWithdrawals.some((withdrawal) => withdrawal.id === "period-bound-withdrawal-test"));
assert(!state.workerTransactions.some((transaction) => transaction.id === "period-close-salary-test"));
assert(state.workerTransactions.some((transaction) => transaction.id === "normal-salary-test"));
printCustomerDebtList();

rebuildCustomerAccountsFromInvoices(state);
assert.strictEqual(customer.balance, 1);

const customerId = customer.id;
assert.strictEqual(updateCustomerInfo(customerId, "أبو محمد", "0591234567"), true);
assert.strictEqual(customer.id, customerId);
assert.strictEqual(customer.name, "أبو محمد");
assert.strictEqual(customer.phone, "0591234567");
assert.strictEqual(customer.balance, 1);
assert(state.invoices.filter((invoice) => invoice.customerId === customerId).every((invoice) => invoice.customerName === "أبو محمد"));

const duplicate = upsertCustomer("أبو محمد مكرر", { phone: "0597654321" });
state.invoices.unshift({
  id: "duplicate-debt",
  number: "DEBT-TEST",
  type: "debt",
  status: "debt",
  customerId: duplicate.id,
  customerName: duplicate.name,
  items: [],
  total: 9,
  paid: 0,
  delta: 9,
  createdAt: new Date().toISOString()
});
state.invoices.unshift({
  id: "duplicate-named-debt",
  number: "DEBT-NAMED-TEST",
  type: "debt",
  status: "debt",
  customerId: null,
  customerName: duplicate.name,
  items: [],
  total: 3,
  paid: 0,
  delta: 3,
  createdAt: new Date().toISOString()
});
state.customerPrices = [
  { customerId, itemId: "tea", price: 4 },
  { customerId: duplicate.id, itemId: "coffee", price: 10 },
  { customerId: duplicate.id, itemId: "tea", price: 5 }
];
state.openOrders[2] = {
  customerId: duplicate.id,
  customerName: duplicate.name,
  customerPhone: duplicate.phone,
  items: [],
  discount: 0,
  payments: {}
};
assert.strictEqual(mergeCustomers(duplicate.id, customerId), true);
assert(!state.customers.some((item) => item.id === duplicate.id));
assert(state.invoices.filter((invoice) => invoice.id.startsWith("duplicate")).every((invoice) => invoice.customerId === customerId));
assert(state.invoices.filter((invoice) => invoice.id.startsWith("duplicate")).every((invoice) => invoice.customerName === "أبو محمد"));
assert.strictEqual(state.openOrders[2].customerId, customerId);
assert.strictEqual(state.openOrders[2].customerName, "أبو محمد");
assert(!state.customerPrices.some((price) => price.customerId === duplicate.id));
assert(state.customerPrices.some((price) => price.customerId === customerId && price.itemId === "coffee" && price.price === 10));

const priceSource = upsertCustomer("عميل أسعار مصدر", { phone: "" });
const priceTarget = upsertCustomer("عميل أسعار هدف", { phone: "" });
state.customerPrices.push(
  { customerId: priceSource.id, itemId: "tea", price: 3 },
  { customerId: priceSource.id, itemId: "coffee", price: 9 },
  { customerId: priceTarget.id, itemId: "coffee", price: 11 }
);
const priceTransferResult = transferCustomerPrices(priceSource.id, priceTarget.id);
assert.strictEqual(priceTransferResult.ok, true);
assert.strictEqual(priceTransferResult.moved, 1);
assert.strictEqual(priceTransferResult.skipped, 1);
assert(state.customerPrices.some((price) => price.customerId === priceTarget.id && price.itemId === "tea" && price.price === 3));
assert(state.customerPrices.some((price) => price.customerId === priceTarget.id && price.itemId === "coffee" && price.price === 11));
assert(state.customerPrices.some((price) => price.customerId === priceSource.id && price.itemId === "coffee" && price.price === 9));
assert(!state.customerPrices.some((price) => price.customerId === priceSource.id && price.itemId === "tea"));
state.customers = state.customers.filter((item) => item.id !== priceSource.id && item.id !== priceTarget.id);
state.customerPrices = state.customerPrices.filter((price) => price.customerId !== priceSource.id && price.customerId !== priceTarget.id);

const transferFrom = upsertCustomer("عميل نقل قديم", { phone: "0501111111" });
const transferTo = upsertCustomer("عميل نقل جديد", { phone: "0502222222" });
state.invoices.unshift({
  id: "transfer-sale-invoice",
  number: "SALE-TRANSFER-TEST",
  type: "sale",
  status: "debt",
  customerId: transferFrom.id,
  customerName: transferFrom.name,
  tableLabel: "1",
  items: [{ id: "tea", name: "شاي", qty: 1, price: 40, cost: 1, stockUsage: [] }],
  subtotal: 40,
  discount: 0,
  total: 40,
  paid: 10,
  received: 10,
  changeReturned: 0,
  delta: 30,
  payments: { cash: 10, bank: 0, wallet: 0 },
  createdAt: new Date().toISOString()
});
rebuildCustomerAccountsFromInvoices(state);
assert.strictEqual(transferFrom.balance, 30);
assert.strictEqual(transferTo.balance, 0);
startEditInvoice("transfer-sale-invoice", { transfer: true });
els.invoiceTransferCustomerInput.value = transferTo.id;
applyInvoiceTransferCustomer();
assert.strictEqual(els.invoiceEditCustomerInput.value, transferTo.name);
assert.strictEqual(els.invoiceEditCustomerInput.dataset.transferCustomerId, transferTo.id);
assert.strictEqual(selectedInvoiceTransferCustomer(els.invoiceEditCustomerInput.value).id, transferTo.id);
els.invoiceEditItemsList.querySelectorAll = (selector) => selector === "[data-invoice-edit-row]"
  ? [{
    dataset: { invoiceEditRow: "0" },
    querySelector(field) {
      if (field === "[data-invoice-edit-name]") return { value: "شاي" };
      if (field === "[data-invoice-edit-qty]") return { value: "1" };
      if (field === "[data-invoice-edit-price]") return { value: "40" };
      return null;
    }
  }]
  : [];
saveEditedInvoice({ preventDefault() {} });
const movedInvoice = state.invoices.find((invoice) => invoice.id === "transfer-sale-invoice");
assert.strictEqual(movedInvoice.customerId, transferTo.id);
assert.strictEqual(movedInvoice.customerName, transferTo.name);
assert.strictEqual(getCustomer(transferFrom.id).balance, 0);
assert.strictEqual(getCustomer(transferTo.id).balance, 30);
assert(state.auditLog.some((entry) => entry.action === "invoice.transfer" && entry.details.number === "SALE-TRANSFER-TEST"));
state.invoices = state.invoices.filter((invoice) => invoice.id !== "transfer-sale-invoice");
state.customers = state.customers.filter((item) => item.id !== transferFrom.id && item.id !== transferTo.id);
rebuildCustomerAccountsFromInvoices(state);
assert(state.customerPrices.some((price) => price.customerId === customerId && price.itemId === "tea" && price.price === 4));
assert.strictEqual(customer.balance, 13);
const posOrder = getOpenOrder();
posOrder.customerId = customerId;
posOrder.customerName = customer.name;
posOrder.customerPhone = customer.phone;
currentUserRole = "cashier";
renderPosCustomerAccountCard(posOrder, customer);
assert.strictEqual(els.posCustomerAccountCard.hidden, false);
assert(els.posCustomerAccountCard.className.includes("is-private"));
assert(els.posCustomerAccountCard.className.includes("has-old-debt"));
assert(!els.posCustomerAccountCard.innerHTML.includes(balanceText(customer.balance)));
assert(!els.posCustomerAccountCard.innerHTML.includes('data-pos-customer-action="open"'));
assert(!els.posCustomerAccountCard.innerHTML.includes('data-pos-customer-action="settle"'));
assert(!els.posCustomerAccountCard.innerHTML.includes('data-pos-customer-action="payment"'));
const balanceBeforePosPayment = Number(customer.balance || 0);
const totalPaidBeforePosPayment = Number(customer.totalPaid || 0);
const cashBeforePosPayment = cashOnHand().methods.cash.current;
recordPosCustomerPayment(customerId, 3, "cash");
assert.strictEqual(customer.balance, balanceBeforePosPayment - 3);
assert.strictEqual(customer.totalPaid, totalPaidBeforePosPayment + 3);
assert.strictEqual(state.invoices[0].type, "payment");
assert.strictEqual(state.invoices[0].paid, 3);
assert.strictEqual(state.invoices[0].delta, -3);
assert(state.invoices[0].note.includes("صفحة البيع"));
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforePosPayment + 3);
posOrder.items = [{ id: "tea", name: "شاي", qty: 1, price: 6, cost: 1 }];
posOrder.discount = 0;
posOrder.payments = { cash: 0, bank: 0, wallet: 0 };
posOrder.changeReturned = 0;
renderCustomerAccountProjection(posOrder, customer, orderMath(posOrder));
assert(els.customerAccountBox.className.includes("is-private"));
assert(els.customerAccountBox.className.includes("has-old-debt"));
assert(!els.customerAccountBox.innerHTML.includes(balanceText(customer.balance + 6)));
currentUserRole = "manager";
renderPosCustomerAccountCard(posOrder, customer);
assert.strictEqual(els.posCustomerAccountCard.hidden, false);
assert(els.posCustomerAccountCard.className.includes("is-debt"));
assert(els.posCustomerAccountCard.innerHTML.includes(balanceText(customer.balance)));
assert(els.posCustomerAccountCard.innerHTML.includes('data-pos-customer-action="open"'));
assert(els.posCustomerAccountCard.innerHTML.includes('data-pos-customer-action="settle"'));
posOrder.items = [{ id: "tea", name: "شاي", qty: 1, price: 6, cost: 1 }];
posOrder.discount = 0;
posOrder.payments = { cash: 0, bank: 0, wallet: 0 };
posOrder.changeReturned = 0;
renderCustomerAccountProjection(posOrder, customer, orderMath(posOrder));
assert(els.customerAccountBox.className.includes("is-projected-debt"));
assert(els.customerAccountBox.innerHTML.includes(balanceText(customer.balance + 6)));
assert(els.customerAccountBox.innerHTML.includes("بعد الإغلاق"));
assert.strictEqual(normalizeWhatsappPhone("0591234567"), "970591234567");
assert.strictEqual(debtReminderCustomers()[0].id, customerId);
const reminderMessage = debtReminderMessage(customer);
assert(reminderMessage.includes(customer.name));
assert(reminderMessage.includes(money(customer.balance)));
assert(debtReminderUrl(customer).startsWith("https://wa.me/970591234567?text="));

// Partner funding is a cash movement, never profit or distributable profit.
const stateBeforePartnerFundingTests = state;
state = defaultState();
state.menu = [];
state.partners = [normalizePartner({ id: "partner-funding-test", name: "شريك التمويل", sharePercent: 100 })];
state.partnerFundingTransactions = [];
assert.strictEqual(normalizeState({ partners: state.partners }).partnerFundingTransactions.length, 0);
const refundableFunding = normalizePartnerFundingTransaction({
  id: "funding-refundable-test", partnerId: "partner-funding-test", partnerName: "شريك التمويل",
  type: PARTNER_FUNDING_REFUNDABLE, amount: 100, method: "bank", createdAt: "2026-09-20T12:00:00.000Z"
});
const permanentCapital = normalizePartnerFundingTransaction({
  id: "funding-capital-test", partnerId: "partner-funding-test", partnerName: "شريك التمويل",
  type: PARTNER_FUNDING_CAPITAL, amount: 50, method: "wallet", createdAt: "2026-09-21T12:00:00.000Z"
});
const fundingRefund = normalizePartnerFundingTransaction({
  id: "funding-refund-test", partnerId: "partner-funding-test", partnerName: "شريك التمويل",
  type: PARTNER_FUNDING_REFUND, amount: 20, method: "bank", createdAt: "2026-09-22T12:00:00.000Z"
});
state.partnerFundingTransactions = [refundableFunding, permanentCapital, fundingRefund];
const fundingTotals = partnerFundingBalance("partner-funding-test");
assert.strictEqual(fundingTotals.refundableDeposited, 100);
assert.strictEqual(fundingTotals.refunded, 20);
assert.strictEqual(fundingTotals.outstandingRefundable, 80);
assert.strictEqual(fundingTotals.capital, 50);
assert.strictEqual(fundingTotals.physicalCashEffect, 130);
assert.strictEqual(partnerFundingLedgerValidation(state.partnerFundingTransactions, "partner-funding-test").valid, true);
assert.strictEqual(partnerFundingLedgerValidation(state.partnerFundingTransactions.concat(normalizePartnerFundingTransaction({
  partnerId: "partner-funding-test", partnerName: "شريك التمويل", type: PARTNER_FUNDING_REFUND,
  amount: 81, method: "cash", createdAt: "2026-09-23T12:00:00.000Z"
})), "partner-funding-test").valid, false);
const fundingCash = cashOnHand();
assert.strictEqual(fundingCash.methods.bank.current, 80);
assert.strictEqual(fundingCash.methods.wallet.current, 50);
const fundingReport = reportData({ minDate: "2026-09-20", maxDate: "2026-09-30" });
assert.strictEqual(fundingReport.partnerFundingSummary.physicalCashEffect, 130);
assert.strictEqual(fundingReport.profitWithWorkersPayrollAndInventory, 0);
const fundingCashbox = cashboxBreakdown(fundingReport);
assert.strictEqual(fundingCashbox.cashIn, 150);
assert.strictEqual(fundingCashbox.cashOut, 20);
const fundingDistributionPeriod = partnerDistribution({ minDate: "2026-09-20", maxDate: "2026-09-30" }, "cash", "period");
const fundingDistributionOnHand = partnerDistribution({ minDate: "2026-09-20", maxDate: "2026-09-30" }, "cash", "onHand");
assert.strictEqual(fundingDistributionPeriod.distributablePeriodCash, 0);
assert.strictEqual(fundingDistributionOnHand.distributableOnHandCash, 0);
assert.strictEqual(fundingDistributionOnHand.protectedFunding, 130);
assert(buildCashLedgerEntries({ minDate: "2026-09-20", maxDate: "2026-09-30" }).some((entry) => entry.category === "رد تمويل" && entry.direction === "out" && entry.method === "bank"));

// Form actions preserve IDs on edit, reject over-refunds, persist deletes, and protect partner history.
els.partnerFundingTypeInputs = [
  { value: PARTNER_FUNDING_REFUNDABLE, checked: true },
  { value: PARTNER_FUNDING_CAPITAL, checked: false },
  { value: PARTNER_FUNDING_REFUND, checked: false }
];
els.partnerFundingPartnerInput.value = "partner-funding-test";
els.partnerFundingDateInput.value = "2026-09-24";
els.partnerFundingAmountInput.value = "30";
els.partnerFundingMethodInput.value = "cash";
els.partnerFundingNoteInput.value = "اختبار إضافة";
recordPartnerFunding({ preventDefault() {} });
const createdFunding = state.partnerFundingTransactions.find((entry) => entry.note === "اختبار إضافة");
assert(createdFunding);
const createdFundingId = createdFunding.id;
startEditPartnerFunding(createdFundingId);
els.partnerFundingAmountInput.value = "35";
els.partnerFundingNoteInput.value = "اختبار تعديل";
recordPartnerFunding({ preventDefault() {} });
assert.strictEqual(state.partnerFundingTransactions.find((entry) => entry.id === createdFundingId).amount, 35);
assert.strictEqual(state.partnerFundingTransactions.find((entry) => entry.id === createdFundingId).note, "اختبار تعديل");
setPartnerFundingType(PARTNER_FUNDING_REFUND);
els.partnerFundingPartnerInput.value = "partner-funding-test";
els.partnerFundingDateInput.value = "2026-09-25";
els.partnerFundingAmountInput.value = "999";
els.partnerFundingMethodInput.value = "cash";
const beforeRejectedRefundCount = state.partnerFundingTransactions.length;
recordPartnerFunding({ preventDefault() {} });
assert.strictEqual(state.partnerFundingTransactions.length, beforeRejectedRefundCount);
await deletePartner("partner-funding-test");
assert(getPartner("partner-funding-test"));
await deletePartnerFunding(createdFundingId);
assert(!state.partnerFundingTransactions.some((entry) => entry.id === createdFundingId));
state = stateBeforePartnerFundingTests;

// Partner withdrawals keep legacy history, separate profit/personal draws, and never change profit.
const stateBeforePartnerWithdrawalTests = state;
const migratedWithdrawalState = normalizeState({
  partners: [{ id: "partner-legacy-withdrawal", name: "شريك قديم", sharePercent: 100 }],
  ownerWithdrawals: [{ id: "legacy-withdrawal", partnerId: "partner-legacy-withdrawal", amount: 9, method: "cash", createdAt: "2026-09-01T12:00:00.000Z" }]
});
assert.strictEqual(migratedWithdrawalState.ownerWithdrawals[0].kind, OWNER_WITHDRAWAL_PROFIT);
assert.strictEqual(migratedWithdrawalState.ownerWithdrawals[0].partnerName, "شريك قديم");

state = defaultState();
state.menu = [];
state.partners = [normalizePartner({ id: "partner-withdrawal-test", name: "شريك السحب", sharePercent: 100 })];
state.invoices = [{
  id: "partner-profit-sale", number: "PARTNER-SALE", type: "sale", status: "paid",
  customerName: "نقدي", items: [{ id: "test-item", name: "صنف", qty: 1, price: 100, cost: 0 }],
  subtotal: 100, discount: 0, total: 100, paid: 100, delta: 0,
  payments: { cash: 100, bank: 0, wallet: 0 }, createdAt: "2026-09-24T10:00:00.000Z"
}];
state.ownerWithdrawals = [];
state.partnerFundingTransactions = [normalizePartnerFundingTransaction({
  id: "partner-refund-separate", partnerId: "partner-withdrawal-test", partnerName: "شريك السحب",
  type: PARTNER_FUNDING_REFUNDABLE, amount: 20, method: "bank", createdAt: "2026-09-20T12:00:00.000Z"
})];
els.reportDateFromInput.value = "2026-09-01";
els.reportDateToInput.value = "2026-09-30";
els.reportTimeFromInput.value = "";
els.reportTimeToInput.value = "";
els.partnerWithdrawalTypeInputs = [
  { value: OWNER_WITHDRAWAL_PROFIT, checked: true },
  { value: OWNER_WITHDRAWAL_PERSONAL, checked: false }
];
els.partnerWithdrawalPartnerInput.value = "partner-withdrawal-test";
els.partnerWithdrawalDateInput.value = "2026-09-24";
els.partnerWithdrawalAmountInput.value = "40";
els.partnerWithdrawalMethodInput.value = "cash";
els.partnerWithdrawalNoteInput.value = "سحب ربح";
const profitBeforePartnerDraws = reportData(selectedReportRange()).profitWithWorkersPayrollAndInventory;
const cashBeforePartnerDraws = cashOnHand().methods.cash.current;
recordPartnerWithdrawal({ preventDefault() {} });
const profitDraw = state.ownerWithdrawals.find((entry) => entry.note === "سحب ربح");
assert(profitDraw);
assert.strictEqual(profitDraw.kind, OWNER_WITHDRAWAL_PROFIT);
assert.strictEqual(profitDraw.partnerName, "شريك السحب");
assert.strictEqual(cashOnHand().methods.cash.current, cashBeforePartnerDraws - 40);
assert.strictEqual(reportData(selectedReportRange()).profitWithWorkersPayrollAndInventory, profitBeforePartnerDraws);

els.partnerWithdrawalTypeInputs[0].checked = false;
els.partnerWithdrawalTypeInputs[1].checked = true;
els.partnerWithdrawalPartnerInput.value = "partner-withdrawal-test";
els.partnerWithdrawalDateInput.value = "2026-09-24";
els.partnerWithdrawalAmountInput.value = "80";
els.partnerWithdrawalMethodInput.value = "wallet";
els.partnerWithdrawalNoteInput.value = "سحب شخصي زائد";
recordPartnerWithdrawal({ preventDefault() {} });
const personalDraw = state.ownerWithdrawals.find((entry) => entry.note === "سحب شخصي زائد");
assert(personalDraw);
assert.strictEqual(personalDraw.kind, OWNER_WITHDRAWAL_PERSONAL);
let withdrawalDist = partnerDistribution(selectedReportRange(), "cash", "period");
let withdrawalRow = withdrawalDist.rows[0];
assert.strictEqual(withdrawalRow.profitWithdrawals, 40);
assert.strictEqual(withdrawalRow.personalWithdrawals, 80);
assert.strictEqual(withdrawalRow.withdrawn, 120);
assert.strictEqual(withdrawalRow.overdrawn, 20);
assert.strictEqual(withdrawalDist.totalWithdrawn, 120);
assert.strictEqual(withdrawalDist.totalPersonalWithdrawals, 80);
assert.strictEqual(partnerFundingBalance("partner-withdrawal-test").refundableDeposited, 20);

// Funding refunds remain outside the share deductions.
state.partnerFundingTransactions.push(normalizePartnerFundingTransaction({
  id: "partner-refund-out-separate", partnerId: "partner-withdrawal-test", partnerName: "شريك السحب",
  type: PARTNER_FUNDING_REFUND, amount: 5, method: "bank", createdAt: "2026-09-25T12:00:00.000Z"
}));
withdrawalDist = partnerDistribution(selectedReportRange(), "cash", "period");
assert.strictEqual(withdrawalDist.rows[0].withdrawn, 120);
assert.strictEqual(withdrawalDist.totalWithdrawn, 120);

// A normal profit withdrawal over the currently payable amount is rejected.
els.partnerWithdrawalTypeInputs[0].checked = true;
els.partnerWithdrawalTypeInputs[1].checked = false;
els.partnerWithdrawalPartnerInput.value = "partner-withdrawal-test";
els.partnerWithdrawalDateInput.value = "2026-09-26";
els.partnerWithdrawalAmountInput.value = "1";
els.partnerWithdrawalMethodInput.value = "cash";
els.partnerWithdrawalNoteInput.value = "يجب رفضه";
const rejectedProfitDrawCount = state.ownerWithdrawals.length;
recordPartnerWithdrawal({ preventDefault() {} });
assert.strictEqual(state.ownerWithdrawals.length, rejectedProfitDrawCount);

// Editing preserves the record ID; deleting reverses only that direct withdrawal.
startEditPartnerWithdrawal(personalDraw.id);
els.partnerWithdrawalTypeInputs[0].checked = false;
els.partnerWithdrawalTypeInputs[1].checked = true;
els.partnerWithdrawalPartnerInput.value = "partner-withdrawal-test";
els.partnerWithdrawalDateInput.value = "2026-09-24";
els.partnerWithdrawalAmountInput.value = "70";
els.partnerWithdrawalMethodInput.value = "wallet";
els.partnerWithdrawalNoteInput.value = "سحب شخصي معدل";
recordPartnerWithdrawal({ preventDefault() {} });
assert.strictEqual(state.ownerWithdrawals.find((entry) => entry.id === personalDraw.id).amount, 70);

// A linked worker advance is one separate deduction and is never copied into direct withdrawals.
state.workers = [normalizeWorker({ id: "partner-linked-worker", name: "عامل شريك", salary: 0, startDate: "2026-09-01" })];
state.partners[0].workerId = "partner-linked-worker";
state.workerTransactions = [normalizeWorkerTransaction({
  id: "partner-worker-advance", workerId: "partner-linked-worker", workerName: "عامل شريك",
  type: WORKER_ADVANCE_TYPE, amount: 10, method: "cash", createdAt: "2026-09-24T15:00:00.000Z"
})];
withdrawalRow = partnerDistribution(selectedReportRange(), "cash", "period").rows[0];
assert.strictEqual(withdrawalRow.profitWithdrawals, 40);
assert.strictEqual(withdrawalRow.personalWithdrawals, 70);
assert.strictEqual(withdrawalRow.advances, 10);
assert.strictEqual(withdrawalRow.withdrawn, 120);
assert.strictEqual(state.ownerWithdrawals.length, 2);

// The uncovered personal draw carries into a later period without a second cash movement.
state.invoices.push({
  id: "partner-next-period-sale", number: "PARTNER-NEXT", type: "sale", status: "paid",
  customerName: "نقدي", items: [{ id: "test-item-next", name: "صنف لاحق", qty: 1, price: 50, cost: 0 }],
  subtotal: 50, discount: 0, total: 50, paid: 50, delta: 0,
  payments: { cash: 50, bank: 0, wallet: 0 }, createdAt: "2026-10-05T10:00:00.000Z"
});
const nextPeriodDist = partnerDistribution({ minDate: "2026-10-01", maxDate: "2026-10-31" }, "cash", "period");
assert.strictEqual(nextPeriodDist.rows[0].carryInDebt, 20);
assert.strictEqual(nextPeriodDist.rows[0].shareAmount, 50);
assert.strictEqual(nextPeriodDist.rows[0].remaining, 30);
assert.strictEqual(nextPeriodDist.rows[0].boxPayout, 30);
assert.strictEqual(nextPeriodDist.totalWithdrawn, 0);

await deletePartnerWithdrawal(personalDraw.id);
assert(!state.ownerWithdrawals.some((entry) => entry.id === personalDraw.id));

// The close-period button always creates a profit withdrawal tied to a partner.
state.workerTransactions = [];
state.partners[0].workerId = "";
state.ownerWithdrawals = [];
state.partnerFundingTransactions = [];
els.closePeriodFrom.value = "2026-09-01";
els.closePeriodTo.value = "2026-09-24";
els.closeWithdrawPartner.value = "partner-withdrawal-test";
els.closeWithdrawAmount.value = "25";
els.closeWithdrawMethod.value = "cash";
renderPeriodClose = function () {};
renderCloseInfo = function () {};
recordCloseWithdrawal();
const closeProfitDraw = state.ownerWithdrawals[0];
assert(closeProfitDraw);
assert.strictEqual(closeProfitDraw.kind, OWNER_WITHDRAWAL_PROFIT);
assert.strictEqual(closeProfitDraw.source, "period_close");
assert.strictEqual(closeProfitDraw.partnerId, "partner-withdrawal-test");
state = stateBeforePartnerWithdrawalTests;

// Starting report tracking is a saved boundary, never a reset of business records.
const beforeReportingTest = state;
state = normalizeState({ ...state, reportingStart: { localTime: "2026-09-24T00:00", backupFile: "before.json", createdAt: "2026-09-23T21:00:00Z" } });
assert.deepStrictEqual(state.invoices, beforeReportingTest.invoices);
assert.deepStrictEqual(state.customers, beforeReportingTest.customers);
assert.deepStrictEqual(state.purchases, beforeReportingTest.purchases);
const oldRange = reportingPeriodRange("history");
const newRange = reportingPeriodRange("current");
assert.strictEqual(oldRange.maxDate, "2026-09-23T23:59");
const boundaryEntry = { createdAt: new Date("2026-09-24T00:00:00").toISOString() };
const priorEntry = { createdAt: new Date("2026-09-23T23:59:59").toISOString() };
assert(dateMatchesRange(boundaryEntry, newRange));
assert(!dateMatchesRange(boundaryEntry, oldRange));
assert(dateMatchesRange(priorEntry, oldRange));
assert(!dateMatchesRange(priorEntry, newRange));
assert(dateMatchesRange(priorEntry, reportingPeriodRange("all")));
assert.strictEqual(normalizeState(JSON.parse(JSON.stringify(state))).reportingStart.localTime, "2026-09-24T00:00");
assert.strictEqual(normalizeState({ reportingStart: { localTime: "bad" } }).reportingStart, null);
state.reportingStart = null;
document.querySelector("#reportingStartDateInput").value = "2026-09-24T12:30";
const originalServerBackup = saveBackupToLocalServer;
const originalApplyPeriod = applyReportingPeriod;
const originalPayload = backupPayload;
let recordedBackup = null;
backupPayload = () => JSON.stringify(state);
saveBackupToLocalServer = async () => false;
await startReportingPeriod();
assert.strictEqual(state.reportingStart, null);
saveBackupToLocalServer = async (payload) => { recordedBackup = JSON.parse(payload); return true; };
applyReportingPeriod = () => {};
const invoicesBeforeStart = JSON.stringify(state.invoices);
await startReportingPeriod();
assert(state.reportingStart.localTime);
assert.strictEqual(recordedBackup.reportingStart, null);
assert.strictEqual(JSON.stringify(recordedBackup.invoices), invoicesBeforeStart);
assert.strictEqual(JSON.stringify(state.invoices), invoicesBeforeStart);
const fixedStart = JSON.stringify(state.reportingStart);
await startReportingPeriod();
assert.strictEqual(JSON.stringify(state.reportingStart), fixedStart);
document.querySelector("#reportingStartDateInput").value = "invalid";
await startReportingPeriod();
assert.strictEqual(JSON.stringify(state.reportingStart), fixedStart);
document.querySelector("#reportingStartDateInput").value = "2026-09-20T10:00";
saveBackupToLocalServer = async () => false;
await startReportingPeriod();
assert.strictEqual(JSON.stringify(state.reportingStart), fixedStart);
await updateReportingStart(null);
assert.strictEqual(JSON.stringify(state.reportingStart), fixedStart);
saveBackupToLocalServer = async (payload) => { recordedBackup = JSON.parse(payload); return true; };
await startReportingPeriod();
assert.strictEqual(state.reportingStart.localTime, "2026-09-20T10:00");
assert.strictEqual(recordedBackup.reportingStart.localTime, "2026-09-24T12:30");
currentUserRole = "cashier";
await updateReportingStart(null);
assert(state.reportingStart);
currentUserRole = "manager";
await updateReportingStart(null);
assert.strictEqual(state.reportingStart, null);
assert.strictEqual(recordedBackup.reportingStart.localTime, "2026-09-20T10:00");
assert.strictEqual(JSON.stringify(state.invoices), invoicesBeforeStart);
assert.deepStrictEqual(state.customers, beforeReportingTest.customers);
assert.deepStrictEqual(state.purchases, beforeReportingTest.purchases);
saveBackupToLocalServer = originalServerBackup;
applyReportingPeriod = originalApplyPeriod;
backupPayload = originalPayload;
state = beforeReportingTest;

const beforeMeetingTest = state;
state = defaultState();
const meetingDate = "2026-09-24T12:00:00Z";
const meetingRange = { minDate: "2026-09-24", maxDate: "2026-09-24" };
state.partners = [{ id: "meeting-a", name: "شريك <أ>", sharePercent: 50, workerId: "meeting-worker" }, { id: "meeting-b", name: "شريك ب", sharePercent: 50 }];
state.workers = [{ id: "meeting-worker", name: "شريك أ", salary: 0 }];
state.invoices = [{ id: "meeting-sale", type: "sale", total: 100, subtotal: 100, paid: 40, delta: 60, payments: { cash: 40 }, items: [{ id: "coffee", price: 100, qty: 1, cost: 20 }], createdAt: meetingDate }];
state.purchases = [{ id: "meeting-p1", supplier: "مورد", amount: 50, paidAmount: 25, createdAt: meetingDate }, { id: "meeting-p2", supplier: "مورد", amount: 30, paidAmount: 40, createdAt: meetingDate }];
state.expenses = [{ title: "كهرباء", purpose: "operations", amount: 10, method: "cash", createdAt: meetingDate }, { title: "توسعة", purpose: "renovation", amount: 50, method: "cash", createdAt: meetingDate }];
state.partnerFundingTransactions = [
  { partnerId: "meeting-a", type: PARTNER_FUNDING_CAPITAL, amount: 500, method: "cash", createdAt: meetingDate },
  { partnerId: "meeting-a", type: PARTNER_FUNDING_REFUNDABLE, amount: 200, method: "cash", createdAt: meetingDate },
  { partnerId: "meeting-a", type: PARTNER_FUNDING_REFUND, amount: 30, method: "cash", createdAt: meetingDate },
  { partnerId: "meeting-b", type: PARTNER_FUNDING_CAPITAL, amount: 100, method: "cash", createdAt: "2026-09-01T12:00:00Z" }
];
state.ownerWithdrawals = [{ partnerId: "meeting-a", kind: OWNER_WITHDRAWAL_PROFIT, amount: 11, method: "cash", createdAt: meetingDate }, { partnerId: "meeting-a", kind: OWNER_WITHDRAWAL_PERSONAL, amount: 13, method: "cash", createdAt: meetingDate }];
state.workerTransactions = [{ workerId: "meeting-worker", type: WORKER_ADVANCE_TYPE, amount: 7, method: "cash", createdAt: meetingDate }, { workerId: "meeting-worker", type: WORKER_PAYMENT_IN_TYPE, amount: 3, method: "cash", createdAt: meetingDate }];
state.workerConsumptions = [{ workerId: "meeting-worker", type: SALARY_WORKER_CONSUMPTION_TYPE, total: 5, costTotal: 2, qty: 1, createdAt: meetingDate }];
const meetingStateBefore = JSON.stringify(state);
const meetingReport = partnerMeetingData(meetingRange);
assert.strictEqual(meetingReport.data.salesTotal, 100);
assert.strictEqual(meetingReport.data.paidTotal, 40);
assert.strictEqual(meetingReport.data.purchasesTotal, 80);
assert.strictEqual(meetingReport.purchaseDebt, 25);
assert.strictEqual(meetingReport.purchaseOverpayment, 10);
assert.strictEqual(meetingReport.operatingProfit, 68);
assert.strictEqual(meetingReport.partners[0].paidIn, 703);
assert.strictEqual(meetingReport.partners[0].cashTaken, 61);
assert.strictEqual(meetingReport.partners[0].shareDeductions, 36);
assert.strictEqual(meetingReport.partners[0].currentFunding.outstandingRefundable, 170);
assert.strictEqual(meetingReport.partners[1].paidIn, 0);
assert.strictEqual(meetingReport.partners[1].currentFunding.capital, 100);
assert.strictEqual(meetingReport.cash.cashNet, 557);
assert.strictEqual(meetingReport.partners[0].share.totalShareDeductions, meetingReport.partners[0].shareDeductions + meetingReport.partners[0].share.carryInDebt);
const meetingHtml = partnerMeetingHtml(meetingRange);
assert(meetingHtml.includes("شريك &lt;أ&gt;"));
assert(meetingHtml.includes("تجهيزات وتوسعة المشروع"));
assert(meetingHtml.includes("رصيد الحصة بالسالب"));
assert(!meetingHtml.includes("أخذ فوق حصته"));
captureMeetingPreview(meetingHtml);
assert.strictEqual(JSON.stringify(state), meetingStateBefore);
const originalPrint = window.print;
const originalCreateElement = document.createElement;
const originalQuerySelectorAll = document.querySelectorAll;
let printedMeeting = "";
let removedPrintHost = false;
const printedDetail = { open: false };
const meetingPrintHost = originalCreateElement("div");
meetingPrintHost.querySelectorAll = () => [printedDetail];
meetingPrintHost.remove = () => { removedPrintHost = true; };
document.createElement = () => meetingPrintHost;
document.querySelectorAll = (selector) => selector === "#partnerMeetingReport details" ? [{ open: true }] : [];
window.print = () => { printedMeeting = meetingPrintHost.innerHTML; };
els.reportDateFromInput.value = "2026-09-24";
els.reportDateToInput.value = "2026-09-24";
els.reportTimeFromInput.value = "";
els.reportTimeToInput.value = "";
currentUserRole = "cashier";
printPartnerMeeting();
assert.strictEqual(printedMeeting, "");
currentUserRole = "manager";
printPartnerMeeting();
assert(printedMeeting.includes(meetingHtml));
assert(printedDetail.open);
assert(removedPrintHost);
window.print = originalPrint;
document.createElement = originalCreateElement;
document.querySelectorAll = originalQuerySelectorAll;
state.invoices.push({ id: "meeting-payment", type: "payment", amount: 12, paid: 12, total: 0, payments: { cash: 12 }, createdAt: meetingDate });
const collectedMeeting = partnerMeetingData(meetingRange);
assert.strictEqual(collectedMeeting.data.salesTotal, 100);
assert.strictEqual(collectedMeeting.cash.paymentsReceived, 12);
assert.strictEqual(collectedMeeting.operatingProfit, 68);
assert.strictEqual(partnerMeetingData({ minDate: "2026-10-01", maxDate: "2026-10-31" }).data.salesTotal, 0);
state = beforeMeetingTest;

const beforeHandoverTest = state;
state = defaultState();
state.menu = [];
const handoverDate = "2026-09-24T12:00:00Z";
const handoverRange = { minDate: "2026-09-24", maxDate: "2026-09-24" };
state.expenses = [
  { id: "sofa", title: "شراء كنب", category: "renovation", purpose: "renovation", amount: 3000, createdAt: handoverDate },
  { id: "cups", title: "كاسات تقديم", category: "other", purpose: "renovation", amount: 500, createdAt: handoverDate },
  { id: "pay-exp", title: "أجور عامل", category: "workers", purpose: "operations", amount: 100, createdAt: handoverDate },
  { id: "fitter", title: "أجور تركيب", category: "workers", purpose: "renovation", amount: 200, createdAt: handoverDate },
  { id: "rent", title: "إيجار", category: "rent", purpose: "operations", amount: 400, createdAt: handoverDate },
  { id: "power", title: "كهرباء", category: "operations", purpose: "operations", amount: 50, createdAt: handoverDate },
  { id: "review", title: "حركة قديمة تحتاج مراجعة", category: "renovation", purpose: "operations", amount: 100, createdAt: handoverDate },
  { id: "old", title: "تجهيزات خارج الفترة", category: "renovation", purpose: "renovation", amount: 99, createdAt: "2026-08-01T12:00:00Z" }
];
for (let i = 0; i < 40; i++) state.expenses.push({ id: "equipment-" + i, title: "تجهيز تفصيلي " + i, category: "other", purpose: "renovation", amount: 1, createdAt: handoverDate });
state.expenses[0].note = '<script>alert("test")</script>';
state.workers = [normalizeWorker({ id: "employee", name: "عامل", salary: 600, periodFrom: "2026-09-01" }), normalizeWorker({ id: "partner-worker", name: "شريك عامل", salary: 50, periodFrom: "2026-09-01" })];
state.partners = [{ id: "partner", name: "شريك", workerId: "partner-worker", sharePercent: 100 }];
state.workerTransactions = [
  { workerId: "employee", type: WORKER_SALARY_PAYMENT_TYPE, amount: 600, createdAt: handoverDate },
  { workerId: "partner-worker", type: WORKER_SALARY_PAYMENT_TYPE, amount: 50, createdAt: handoverDate },
  { workerId: "employee", type: WORKER_ADVANCE_TYPE, amount: 80, createdAt: handoverDate },
  { workerId: "partner-worker", type: WORKER_ADVANCE_TYPE, amount: 7, createdAt: handoverDate },
  { workerId: "employee", type: WORKER_PAYMENT_IN_TYPE, amount: 30, createdAt: handoverDate },
  { workerId: "partner-worker", type: WORKER_PAYMENT_IN_TYPE, amount: 3, createdAt: handoverDate }
];
state.purchases = [{ id: "purchase", number: "P-01", supplier: "مورد البن", subtotal: 1000, discount: 100, amount: 900, paidAmount: 300, supplierCreditUsed: 50, items: [{item:"بن",qty:10,unit:"كيلو",stockQty:10,stockUnit:"كيلو",amount:1000}], createdAt: handoverDate }];
state.invoices = [{ id: "cancelled", type: "sale", cancelled: true, status: "cancelled", total: 100, paid: 100, createdAt: handoverDate }];
state.customers = [{ id: "c1", name: "عميل", balance: 40 }];
state.partnerFundingTransactions = [{ partnerId: "partner", type: PARTNER_FUNDING_CAPITAL, amount: 500, createdAt: handoverDate }];
state.ownerWithdrawals = [{ id: "partner-draw", partnerId: "partner", kind: "personal", amount: 300, createdAt: handoverDate }];
state.manualPurchaseInventoryItems = [{ id: "stock-before", name: "سكر سابق", stockQty: 5, stockUnit: "كيلو", cost: 4, createdAt: handoverDate }];
state.openOrders = { "1": { items: [{name:"قهوة",qty:2}] } };
const handoverBefore = JSON.stringify(state);
const handover = cafeHandoverData(handoverRange);
assert.strictEqual(handover.equipmentTotal, 3540);
assert.strictEqual(handover.equipment.length, 42);
assert.strictEqual(handover.wagesTotal, 950);
assert.strictEqual(handover.operatingTotal, 550);
assert.strictEqual(handover.advancesTotal, 80);
assert.strictEqual(handover.receiptsTotal, 30);
assert.strictEqual(handover.workersPaidTotal, 980);
assert.strictEqual(handover.partnersTakenTotal, 357);
assert.strictEqual(handover.netSummaryTotal, -6327);
assert.strictEqual(JSON.stringify(handover.expenseBreakdown.map((entry) => [entry.category, entry.amount])), JSON.stringify([["operations", 50], ["rent", 400], ["renovation", 100]]));
assert.strictEqual(handover.review.length, 1);
assert.strictEqual(handover.equipmentTotal + handover.operatingTotal + handover.wages.reduce((total, row) => total + row.amount, 0), handover.data.expensesTotal);
assert.strictEqual(handover.data.purchasesTotal, 900);
assert.strictEqual(handover.meeting.purchaseDebt, 550);
assert.strictEqual(handover.data.salesTotal, 0);
assert.strictEqual(handover.invoices.length, 1);
assert.strictEqual(handover.stock.length, 2);
assert.strictEqual(handover.openOrders.length, 1);
assert.strictEqual(cafeHandoverData({ minDate:"2026-10-01",maxDate:"2026-10-31" }).equipmentTotal, 0);
assert.strictEqual(cafeHandoverData({}).equipmentTotal, 3639);
const handoverHtml = cafeHandoverHtml(handoverRange);
const handoverDoc = cafeHandoverDocument(handoverRange);
for (const label of ["بعنا", "اشترينا بضاعة", "دفعنا تجهيزات", "دفعنا للعمال", "أخذ الشركاء", "مصاريف تشغيل", "تفصيل مصاريف التشغيل", "صافي الحسبة للفترة", "الموجود معنا الآن", "خلال الفترة المختارة", "الرصيد الحالي"]) {
  assert(handoverHtml.includes(label), "Missing simplified handover label: " + label);
}
assert(!/<details[^>]* open[ >]/.test(handoverHtml), "On-screen details should start collapsed");
assert(handoverDoc.includes('class="handover-section" open'), "Full export must retain expanded details");
assert(handoverHtml.includes("تجهيز تفصيلي 39"));
assert(!handoverHtml.includes("تجهيزات خارج الفترة"));
assert(handoverHtml.includes("كاسات تقديم"));
assert(handoverDoc.includes("&lt;script&gt;"));
assert(!handoverDoc.includes("<script>"));
assert(!handoverDoc.includes('<details class="handover-section">'));
assert(handoverDoc.includes('data-label="المادة"'));
assert.strictEqual(JSON.stringify(state), handoverBefore);
captureHandoverPreview(handoverHtml, handoverDoc);
const originalHandoverPrint = window.print;
const originalHandoverCreate = document.createElement;
let handoverPrintCalls = 0;
const handoverHost = originalHandoverCreate("div");
let handoverHostRemoved = false;
handoverHost.remove = () => { handoverHostRemoved = true; };
document.createElement = () => handoverHost;
window.print = () => { handoverPrintCalls++; };
els.reportDateFromInput.value = handoverRange.minDate;
els.reportDateToInput.value = handoverRange.maxDate;
els.reportTimeFromInput.value = "";
els.reportTimeToInput.value = "";
currentUserRole = "cashier";
printCafeHandover();
saveCafeHandover();
assert.strictEqual(handoverPrintCalls, 0);
currentUserRole = "manager";
printCafeHandover();
assert.strictEqual(handoverPrintCalls, 1);
assert(handoverHostRemoved);
assert(handoverHost.innerHTML.includes("تجهيز تفصيلي 39"));
assert(!handoverHost.innerHTML.includes('<details class="handover-section">'));
const originalHandoverUrl = URL.createObjectURL;
const originalHandoverRevoke = URL.revokeObjectURL;
const originalHandoverTimeout = setTimeout;
let savedHandoverBlob;
let savedHandoverClicked = false;
let savedHandoverRemoved = false;
let savedHandoverRevoked = false;
let savedHandoverCleanup;
const handoverAnchor = originalHandoverCreate("a");
handoverAnchor.click = () => { savedHandoverClicked = true; };
handoverAnchor.remove = () => { savedHandoverRemoved = true; };
document.createElement = () => handoverAnchor;
URL.createObjectURL = (blob) => { savedHandoverBlob = blob; return "blob:handover-test"; };
URL.revokeObjectURL = (url) => { savedHandoverRevoked = url === "blob:handover-test"; };
setTimeout = (callback, delay) => { if (delay === 1000) savedHandoverCleanup = callback; return 0; };
saveCafeHandover();
assert(savedHandoverClicked);
assert(handoverAnchor.download.startsWith("cafe-handover-"));
assert(handoverAnchor.download.endsWith(".html"));
assert.strictEqual(savedHandoverBlob.type, "text/html;charset=utf-8");
const savedHandoverText = await savedHandoverBlob.text();
assert(savedHandoverText.includes("تجهيز تفصيلي 39"));
assert(savedHandoverText.includes("كاسات تقديم"));
assert(!savedHandoverText.includes('<details class="handover-section">'));
assert.strictEqual(JSON.stringify(state), handoverBefore);
savedHandoverCleanup();
assert(savedHandoverRemoved && savedHandoverRevoked);
URL.createObjectURL = originalHandoverUrl;
URL.revokeObjectURL = originalHandoverRevoke;
setTimeout = originalHandoverTimeout;
window.print = originalHandoverPrint;
document.createElement = originalHandoverCreate;
state = beforeHandoverTest;

// إرجاع السحب الشخصي يدخل للصندوق ويخفّض صافي سحب الشريك.
const beforePersonalReturnTest = state;
state = defaultState();
state.openingCash = { cash: 1000, bank: 0, wallet: 0 };
state.partners = [normalizePartner({ id: "return-partner", name: "شريك الإرجاع", sharePercent: 50 })];
state.ownerWithdrawals = [
  normalizeOwnerWithdrawal({ id: "personal-draw", partnerId: "return-partner", kind: OWNER_WITHDRAWAL_PERSONAL, amount: 100, method: "cash", createdAt: "2026-10-01T12:00:00.000Z" }),
  normalizeOwnerWithdrawal({ id: "personal-return", partnerId: "return-partner", kind: OWNER_WITHDRAWAL_PERSONAL_RETURN, amount: 40, method: "cash", createdAt: "2026-10-02T12:00:00.000Z" })
];
assert.strictEqual(cashOnHand().methods.cash.current, 940);
assert.strictEqual(ownerWithdrawalTotals(state.ownerWithdrawals).personal, 60);
assert.strictEqual(ownerWithdrawalTotals(state.ownerWithdrawals).personalReturned, 40);

state.ownerWithdrawals = [
  normalizeOwnerWithdrawal({ id: "personal-draw-split-a", partnerId: "return-partner", kind: OWNER_WITHDRAWAL_PERSONAL, amount: 60, method: "cash", createdAt: "2026-10-01T10:00:00.000Z" }),
  normalizeOwnerWithdrawal({ id: "personal-draw-split-b", partnerId: "return-partner", kind: OWNER_WITHDRAWAL_PERSONAL, amount: 40, method: "cash", createdAt: "2026-10-01T12:00:00.000Z" })
];
state.partnerFundingTransactions = [];
const splitReturn = buildPersonalWithdrawalReturnSplit({
  partner: state.partners[0], amount: 130, method: "cash", note: "اختبار التقسيم", createdAt: "2026-10-01T00:00:00.000Z"
});
state.ownerWithdrawals.push(splitReturn.returnEntry);
state.partnerFundingTransactions.push(splitReturn.fundingEntry);
assert.strictEqual(splitReturn.returnedAmount, 100);
assert.strictEqual(splitReturn.excessFunding, 30);
assert.strictEqual(partnerFundingBalance("return-partner").outstandingRefundable, 30);
assert.strictEqual(cashOnHand().methods.cash.current, 1030);

const repairState = {
  ownerWithdrawals: [
    normalizeOwnerWithdrawal({ id: "draw-3311", partnerId: "return-partner", kind: OWNER_WITHDRAWAL_PERSONAL, amount: 3311, method: "cash", createdAt: "2026-10-01T10:00:00.000Z" }),
    normalizeOwnerWithdrawal({ id: "return-1800", partnerId: "return-partner", kind: OWNER_WITHDRAWAL_PERSONAL_RETURN, amount: 1800, method: "cash", createdAt: "2026-10-02T10:00:00.000Z" })
  ],
  partnerFundingTransactions: [normalizePartnerFundingTransaction({ id: "wrong-funding-2000", partnerId: "return-partner", type: PARTNER_FUNDING_REFUNDABLE, amount: 2000, method: "cash", note: "زيادة عن إرجاع سحب شخصي", sourcePersonalReturnId: "return-second", createdAt: "2026-10-03T10:00:00.000Z" })]
};
assert.strictEqual(reconcileGeneratedPersonalReturnFunding(repairState), 1);
assert.strictEqual(ownerWithdrawalTotals(repairState.ownerWithdrawals).personalReturned, 3311);
assert.strictEqual(repairState.partnerFundingTransactions[0].amount, 489);
state = beforePersonalReturnTest;

const health = dataHealthReport(state);
assert.strictEqual(health.ok, true, health.issues.join(", "));
})();
`;

(async () => {
  await vm.runInContext(scenario, context, { filename: "flow-scenario.js" });
  console.log("Business flow scenario passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
