// صيغة السجلات المشتركة بين SQLite وIndexedDB.
const cafeStorageSchema = (() => {
  const lists = {
    invoices: "invoices", customers: "customers", menu: "menu_items", purchases: "purchases",
    expenses: "expenses", workers: "workers", partners: "partners", inventoryCounts: "inventory_counts",
    periodCloses: "period_closes", auditLog: "audit_logs", manualPurchaseInventoryItems: "manual_inventory_items",
    inventoryWaste: "inventory_waste", workerConsumptions: "worker_consumptions", workerTransactions: "worker_transactions",
    workerLeaves: "worker_leaves", customerPrices: "customer_prices", cashAdjustments: "cash_adjustments",
    cashTransfers: "cash_transfers", ownerWithdrawals: "owner_withdrawals", partnerFundingTransactions: "partner_funding_transactions",
    supplierPayments: "supplier_payments", supplierTransactions: "supplier_transactions",
    supplierOpeningBalances: "supplier_opening_balances", combos: "combos"
  };
  const fields = Object.fromEntries(Object.entries(lists).map(([field, table]) => [table, field]));
  const tables = [...Object.keys(fields), "open_orders", "settings"];
  const backupFields = new Set(["workspacesBundle", "exportedAt", "backupNote"]);
  const profileId = "workspace-original";
  const key = ({ table, workspaceId, id }) => JSON.stringify([table, workspaceId, id]);

  function row(table, workspaceId, id, value, position = 0) {
    return { table, workspaceId, id, position, payload: JSON.stringify(value) };
  }

  function listId(field, value, index) {
    if (value?.id != null && value.id !== "") return String(value.id);
    if (field === "customerPrices") return JSON.stringify([value?.customerId, value?.itemId]);
    if (field === "supplierOpeningBalances") return JSON.stringify([value?.supplier, value?.createdAt]);
    return `legacy:${index}`;
  }

  function listRows(field, table, workspaceId, values, previous) {
    const ids = new Set();
    const rows = values.map((value, index) => {
      let id = listId(field, value, index);
      while (ids.has(id)) id += ":duplicate";
      ids.add(id);
      return row(table, workspaceId, id, value);
    });
    let left = -1;
    for (let right = 0; right <= rows.length; right++) {
      const anchor = right < rows.length ? previous.get(key(rows[right])) : null;
      if (!anchor && right < rows.length) continue;
      const start = left < 0 ? (anchor ? anchor.position - (right + 1) * 1024 : 0) : rows[left].position;
      const end = anchor ? anchor.position : start + (right - left) * 1024;
      const step = (end - start) / (right - left);
      if (step < 0.000001) {
        rows.forEach((entry, index) => { entry.position = index * 1024; });
        return rows;
      }
      for (let index = left + 1; index < right; index++) rows[index].position = start + (index - left) * step;
      if (anchor) rows[right].position = end;
      left = right;
    }
    return rows;
  }

  function encode(workspaceId, state, previous = new Map()) {
    const rows = [];
    for (const [field, value] of Object.entries(state)) {
      if (backupFields.has(field) || value === undefined) continue;
      if (Object.hasOwn(lists, field) && Array.isArray(value)) {
        for (const entry of listRows(field, lists[field], workspaceId, value, previous)) rows.push(entry);
      } else if (field === "openOrders") {
        for (const [id, order] of Object.entries(value || {})) rows.push(row("open_orders", workspaceId, id, order));
      } else {
        rows.push(row("settings", workspaceId, field, value));
      }
    }
    return rows;
  }

  function decode(rows) {
    const state = Object.fromEntries(Object.keys(lists).map((field) => [field, []]));
    state.openOrders = {};
    for (const entry of [...rows].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))) {
      const value = JSON.parse(entry.payload);
      if (entry.table === "settings") Object.defineProperty(state, entry.id, { value, enumerable: true, configurable: true, writable: true });
      else if (entry.table === "open_orders") Object.defineProperty(state.openOrders, entry.id, { value, enumerable: true, configurable: true, writable: true });
      else state[fields[entry.table]].push(value);
    }
    return state;
  }

  function migration(state) {
    const bundle = state?.workspacesBundle;
    const bundled = bundle?.registry && bundle?.profiles;
    const registry = bundled ? bundle.registry : {
      version: 1, activeId: profileId,
      profiles: [{ id: profileId, name: "العمل القديم", createdAt: new Date().toISOString(), archived: false }]
    };
    const profiles = bundled ? bundle.profiles : { [profileId]: state };
    return { registry, profiles };
  }

  function isLegacyState(value) {
    return value && typeof value === "object" && !Array.isArray(value) && (
      value.workspacesBundle?.registry || ["invoices", "customers", "menu", "purchases", "expenses", "workers", "partners"]
        .some((field) => Array.isArray(value[field])) || value.openOrders && typeof value.openOrders === "object"
    );
  }

  return { tables, key, encode, decode, migration, isLegacyState };
})();

if (typeof module !== "undefined" && module.exports) module.exports = cafeStorageSchema;
