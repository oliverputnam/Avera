(function () {
  const APP_NAME = "Avera";
  const APP_LOGO_PATH = "./Avera logo.png";
  const STORAGE_KEY = "avera-v4";
  const LEGACY_STORAGE_KEYS = ["zirro-v3", "zirro-v2", "ledger-horizon-v2", "ledger-horizon-v1"];
  const APP_VERSION = 4;
  const NAV_ITEMS = [
    { id: "dashboard", label: "Dashboard", note: "Overview" },
    { id: "invoices", label: "Invoices", note: "Accounts receivable" },
    { id: "bills", label: "Bills", note: "Accounts payable" },
    { id: "contacts", label: "Contacts", note: "Customers and suppliers" },
    { id: "bank", label: "Bank", note: "Reconciliation" },
    { id: "accounts", label: "Accounts", note: "Chart of accounts" },
    { id: "reports", label: "Reports", note: "Financial statements" },
    { id: "settings", label: "Settings", note: "Company and backups" }
  ];
  const ROUTE_META = {
    dashboard: {
      title: "Accounting cockpit",
      subtitle: "Cash, receivables, payables, and reporting in one local-first workspace."
    },
    invoices: {
      title: "Sales invoices",
      subtitle: "Issue invoices, track balances, and capture customer payments."
    },
    bills: {
      title: "Bills and expenses",
      subtitle: "Approve bills, schedule payments, and stay ahead of vendor due dates."
    },
    contacts: {
      title: "Contacts",
      subtitle: "Manage customer and supplier records with live balance exposure."
    },
    bank: {
      title: "Bank reconciliation",
      subtitle: "Record bank activity and match it against open invoices and bills."
    },
    accounts: {
      title: "Chart of accounts",
      subtitle: "Review operating accounts, system balances, and opening positions."
    },
    reports: {
      title: "Reports",
      subtitle: "Read profit and loss, balance sheet, cash flow, and aging snapshots."
    },
    settings: {
      title: "Company settings",
      subtitle: "Update company defaults and move data in or out of the browser."
    }
  };
  const ACCOUNT_TYPES = [
    { value: "asset", label: "Asset" },
    { value: "liability", label: "Liability" },
    { value: "equity", label: "Equity" },
    { value: "revenue", label: "Revenue" },
    { value: "expense", label: "Expense" }
  ];
  const TAX_CODES = {
    GST: {
      rate: 10,
      label: "GST 10%",
      saleLabel: "Taxable sale",
      purchaseLabel: "Taxable purchase",
      saleBas: "taxable",
      purchaseBas: "taxable"
    },
    FRE: {
      rate: 0,
      label: "GST-free",
      saleLabel: "GST-free sale",
      purchaseLabel: "GST-free purchase",
      saleBas: "gstFree",
      purchaseBas: "gstFree"
    },
    INP: {
      rate: 0,
      label: "Input taxed",
      saleLabel: "Input taxed sale",
      purchaseLabel: "Input taxed purchase",
      saleBas: "inputTaxed",
      purchaseBas: "inputTaxed"
    },
    EXP: {
      rate: 0,
      label: "Export sale",
      saleLabel: "Export sale",
      purchaseLabel: "GST-free purchase",
      saleBas: "export",
      purchaseBas: "gstFree"
    }
  };

  let state = loadState();
  let appLogoDataUrlPromise = null;
  let ui = {
    route: getRouteFromHash(),
    modal: null,
    toast: "",
    filters: {
      invoices: { status: "all", search: "" },
      bills: { status: "all", search: "" },
      contacts: { search: "" },
      bank: { status: "all", search: "" },
      reports: { period: "6", basOffset: "0" }
    }
  };
  let toastTimer = null;

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    window.addEventListener("hashchange", handleHashChange);
    document.addEventListener("click", handleClick);
    document.addEventListener("submit", handleSubmit);
    document.addEventListener("input", handleInput);
    document.addEventListener("change", handleChange);
    if (!window.location.hash) {
      window.location.hash = "#dashboard";
      return;
    }
    render();
  }

  function handleHashChange() {
    ui.route = getRouteFromHash();
    render();
  }

  async function handleClick(event) {
    if (event.target.classList.contains("modal")) {
      closeModal();
      return;
    }

    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) {
      return;
    }

    const { action } = actionEl.dataset;

    if (action === "navigate") {
      window.location.hash = `#${actionEl.dataset.route}`;
      return;
    }

    if (action === "open-modal") {
      openModal(actionEl.dataset.modal, {
        id: actionEl.dataset.id || "",
        documentType: actionEl.dataset.documentType || ""
      });
      return;
    }

    if (action === "close-modal") {
      closeModal();
      return;
    }

    if (action === "add-line-item") {
      const form = actionEl.closest("form");
      addLineItemRow(form, actionEl.dataset.context);
      updateDocumentPreview(form);
      return;
    }

    if (action === "remove-line-item") {
      const row = actionEl.closest(".line-item-row");
      const form = actionEl.closest("form");
      if (form.querySelectorAll(".line-item-row").length > 1) {
        row.remove();
        updateDocumentPreview(form);
      } else {
        showToast("At least one line item is required.");
      }
      return;
    }

    if (action === "set-status") {
      updateDocumentStatus(actionEl.dataset.documentType, actionEl.dataset.id, actionEl.dataset.status);
      return;
    }

    if (action === "delete-record") {
      deleteRecord(actionEl.dataset.recordType, actionEl.dataset.id);
      return;
    }

    if (action === "reconcile") {
      reconcileTransaction(actionEl.dataset.txId, actionEl.dataset.targetType, actionEl.dataset.targetId);
      return;
    }

    if (action === "export-data") {
      exportData();
      return;
    }

    if (action === "clear-all-data") {
      if (window.confirm("Clear the current ledger and start from a clean slate? This removes contacts, invoices, bills, and bank transactions.")) {
        state = createEmptyState({ company: state.company });
        saveState();
        closeModal(false);
        showToast("Ledger cleared.");
        render();
      }
      return;
    }

    if (action === "remove-payment") {
      removePayment(actionEl.dataset.documentType, actionEl.dataset.documentId, actionEl.dataset.paymentId);
      return;
    }

    if (action === "download-invoice") {
      try {
        await downloadInvoiceFile(actionEl.dataset.id, actionEl.dataset.format);
      } catch (error) {
        showToast(error.message || "Invoice download failed.");
      }
      return;
    }

    if (action === "download-email-draft") {
      const form = actionEl.closest('form[data-form="invoiceSend"]');
      if (form) {
        try {
          await downloadInvoiceEmailDraft(form);
        } catch (error) {
          showToast(error.message || "Email draft generation failed.");
        }
      }
      return;
    }

    if (action === "open-mail-app") {
      const form = actionEl.closest('form[data-form="invoiceSend"]');
      if (form) {
        try {
          await openInvoiceMailDraft(form);
        } catch (error) {
          showToast(error.message || "Unable to prepare the mail draft.");
        }
      }
      return;
    }

    if (action === "share-invoice") {
      const form = actionEl.closest('form[data-form="invoiceSend"]');
      if (form) {
        try {
          await shareInvoiceFromForm(form);
        } catch (error) {
          showToast(error.message || "Invoice share failed.");
        }
      }
      return;
    }

    if (action === "copy-send-message") {
      const form = actionEl.closest('form[data-form="invoiceSend"]');
      if (form) {
        try {
          await copyInvoiceSendMessage(form);
        } catch (error) {
          showToast(error.message || "Copy failed.");
        }
      }
      return;
    }

    if (action === "clear-brand-logo") {
      state.company = {
        ...state.company,
        invoiceBranding: {
          ...getInvoiceBranding(),
          logoDataUrl: ""
        }
      };
      saveState();
      showToast("Custom invoice logo removed.");
      render();
      return;
    }

    if (action === "clear-company-logo") {
      state.company = {
        ...state.company,
        logoDataUrl: ""
      };
      saveState();
      showToast("Company logo removed.");
      render();
    }
  }

  function handleSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.form) {
      return;
    }

    event.preventDefault();

    switch (form.dataset.form) {
      case "contact":
        saveContact(form);
        break;
      case "account":
        saveAccount(form);
        break;
      case "invoice":
        saveInvoice(form);
        break;
      case "bill":
        saveBill(form);
        break;
      case "payment":
        savePayment(form);
        break;
      case "bankTransaction":
        saveBankTransaction(form);
        break;
      case "settings":
        saveSettings(form);
        break;
      default:
        break;
    }
  }

  function handleInput(event) {
    const field = event.target;
    if (!(field instanceof HTMLElement)) {
      return;
    }

    if (field.matches("[data-filter-group][data-filter-key]")) {
      const group = field.dataset.filterGroup;
      const key = field.dataset.filterKey;
      ui.filters[group][key] = field.value;
      const selector = `[data-filter-group="${group}"][data-filter-key="${key}"]`;
      render({ selector, caret: field.value.length });
      return;
    }

    const form = field.closest('form[data-form="invoice"], form[data-form="bill"]');
    if (form) {
      updateDocumentPreview(form);
    }
  }

  function handleChange(event) {
    const field = event.target;
    if (!(field instanceof HTMLElement)) {
      return;
    }

    if (field.matches("#import-file")) {
      importData(field.files && field.files[0]);
      return;
    }

    if (field.matches("#settings-logo-upload")) {
      importBrandLogo(field.files && field.files[0]);
      return;
    }

    if (field.matches("#settings-company-logo-upload")) {
      importCompanyLogo(field.files && field.files[0]);
    }
  }

  function render(restoreFocus) {
    const app = document.getElementById("app");
    if (!app) {
      return;
    }

    const routeMeta = ROUTE_META[ui.route] || ROUTE_META.dashboard;
    document.title = `${APP_NAME} · ${routeMeta.title}`;
    app.innerHTML = `
      <div class="app-shell">
        ${renderSidebar()}
        <div class="workspace">
          <header class="topbar">
            <div class="topbar__copy">
              <span class="eyebrow">${escapeHtml(state.company.name)}</span>
              <h1>${escapeHtml(routeMeta.title)}</h1>
              <p>${escapeHtml(routeMeta.subtitle)}</p>
            </div>
            <div class="topbar__actions">
              ${renderTopbarActions()}
            </div>
          </header>
          <main class="page">
            ${renderView()}
          </main>
        </div>
      </div>
      ${renderModal()}
      ${ui.toast ? `<div class="toast">${escapeHtml(ui.toast)}</div>` : ""}
    `;

    const modalForm = document.querySelector('form[data-form="invoice"], form[data-form="bill"]');
    if (modalForm) {
      updateDocumentPreview(modalForm);
    }

    if (restoreFocus && restoreFocus.selector) {
      window.requestAnimationFrame(() => {
        const el = document.querySelector(restoreFocus.selector);
        if (el && typeof el.focus === "function") {
          el.focus();
          if (typeof el.setSelectionRange === "function" && Number.isFinite(restoreFocus.caret)) {
            el.setSelectionRange(restoreFocus.caret, restoreFocus.caret);
          }
        }
      });
    }
  }

  function renderSidebar() {
    const overdueInvoices = state.invoices.filter((invoice) => getInvoiceStatus(invoice) === "overdue").length;
    const unreconciled = state.bankTransactions.filter((tx) => tx.status !== "reconciled").length;
    const receivables = getOpenReceivables();
    return `
      <aside class="sidebar">
        <div class="sidebar__brand">
          <div class="app-brand-mark">
            <img class="brand-logo" src="${APP_LOGO_PATH}" alt="${APP_NAME} logo">
          </div>
          <div class="company-badge">
            <div class="company-badge__logo ${state.company.logoDataUrl ? "has-image" : "is-placeholder"}">
              ${state.company.logoDataUrl
                ? `<img src="${state.company.logoDataUrl}" alt="${escapeAttribute(state.company.name)} logo">`
                : `<span>${escapeHtml(getCompanyInitials(state.company.name))}</span>`}
            </div>
            <div class="company-badge__copy">
              <strong>${escapeHtml(state.company.name)}</strong>
            </div>
          </div>
        </div>
        <nav class="sidebar__nav">
          ${NAV_ITEMS.map((item) => `
            <button
              class="nav-link ${ui.route === item.id ? "is-active" : ""}"
              data-action="navigate"
              data-route="${item.id}"
              type="button"
            >
              <span>${escapeHtml(item.label)}</span>
              <small>${escapeHtml(item.note)}</small>
            </button>
          `).join("")}
        </nav>
        <div class="sidebar__panel">
          <small class="eyebrow">Action queue</small>
          <strong>${formatCurrency(overdueInvoices ? receivables : getTotalCash())}</strong>
          <p>${overdueInvoices} overdue invoice${overdueInvoices === 1 ? "" : "s"} and ${unreconciled} unreconciled bank transaction${unreconciled === 1 ? "" : "s"} need attention.</p>
        </div>
        <div class="sidebar__panel">
          <small class="eyebrow">What is included</small>
          <ul>
            <li>Invoices and bills</li>
            <li>Bank reconciliation</li>
            <li>Chart of accounts</li>
            <li>GST, BAS, and tax invoices</li>
          </ul>
        </div>
      </aside>
    `;
  }

  function renderTopbarActions() {
    const actions = [
      { label: "New invoice", modal: "invoice" },
      { label: "New bill", modal: "bill" },
      { label: "New contact", modal: "contact" }
    ];

    if (ui.route === "bank") {
      actions.unshift({ label: "New bank transaction", modal: "bankTransaction" });
    }

    if (ui.route === "accounts") {
      actions.unshift({ label: "New account", modal: "account" });
    }

    return actions.map((item, index) => `
      <button
        class="${index === 0 ? "button" : "button-ghost"}"
        data-action="open-modal"
        data-modal="${item.modal}"
        type="button"
      >
        ${escapeHtml(item.label)}
      </button>
    `).join("");
  }

  function renderView() {
    switch (ui.route) {
      case "invoices":
        return renderInvoicesView();
      case "bills":
        return renderBillsView();
      case "contacts":
        return renderContactsView();
      case "bank":
        return renderBankView();
      case "accounts":
        return renderAccountsView();
      case "reports":
        return renderReportsView();
      case "settings":
        return renderSettingsView();
      case "dashboard":
      default:
        return renderDashboardView();
    }
  }

  function renderDashboardView() {
    if (!hasLedgerActivity()) {
      return `
        <section class="hero hero--empty">
          <div class="hero__grid">
            <div class="stack">
              <small class="eyebrow">Clean ledger</small>
              <h2>Fresh company file, ready for first entry.</h2>
              <p>The previous demo ledger is gone. Start by setting opening balances, adding contacts, then posting invoices, bills, and bank activity.</p>
              <div class="stack-actions">
                <button class="button" data-action="open-modal" data-modal="contact" type="button">Add first contact</button>
                <button class="button-soft" data-action="open-modal" data-modal="invoice" type="button">Create first invoice</button>
                <button class="button-ghost" data-action="navigate" data-route="accounts" type="button">Set opening balances</button>
              </div>
            </div>
            <div class="steps-grid">
              ${[
                ["1", "Define your ledger", "Review the chart of accounts and adjust opening balances."],
                ["2", "Add contacts", "Capture customers and suppliers before posting source documents."],
                ["3", "Post source docs", "Issue invoices, enter bills, then record payments and bank activity."],
                ["4", "Reconcile and report", "Match bank movement and review the live statements."],
              ].map(([step, title, body]) => `
                <div class="step-card">
                  <span class="step-card__index">${step}</span>
                  <strong>${title}</strong>
                  <p>${body}</p>
                </div>
              `).join("")}
            </div>
          </div>
        </section>

        <section class="three-column">
          <div class="panel panel--spotlight">
            <span class="eyebrow">Company defaults</span>
            <h3>${escapeHtml(state.company.name)}</h3>
            <p>${escapeHtml(state.company.currency)} · ${escapeHtml(state.company.locale)} · ${state.company.gstRegistered ? "GST registered" : "GST not registered"}</p>
          </div>
          <div class="panel panel--spotlight">
            <span class="eyebrow">Accounts</span>
            <h3>${state.accounts.length} base accounts</h3>
            <p>Includes bank, receivables, payables, equity, and operating categories.</p>
          </div>
          <div class="panel panel--spotlight">
            <span class="eyebrow">Status</span>
            <h3>No postings yet</h3>
            <p>Reports will populate automatically once invoices, bills, and bank transactions are entered.</p>
          </div>
        </section>
      `;
    }

    const netIncome = getNetIncome();
    const allSuggestions = getReconciliationSuggestions();
    const suggestions = allSuggestions.slice(0, 5);
    const activity = getRecentActivity().slice(0, 6);
    const profitLossSeries = getProfitLossSeries(6);
    const cashflowSeries = getCashflowSeries(6);
    const bankBalances = getBankAccounts().map((account) => ({
      account,
      balance: getAccountBalance(account)
    }));
    const actionItems = getActionQueue();

    return `
        <section class="hero">
        <div class="hero__grid">
          <div class="stack">
            <small class="eyebrow">Avera operating center</small>
            <h2>${escapeHtml(state.company.name)}</h2>
            <p>Run billing, supplier payments, reconciliation, and reporting without leaving the browser. All data stays local unless you export it.</p>
            <div class="stack-actions">
              <button class="button" data-action="open-modal" data-modal="invoice" type="button">Issue invoice</button>
              <button class="button-soft" data-action="open-modal" data-modal="bankTransaction" type="button">Capture bank activity</button>
              <button class="button-ghost" data-action="navigate" data-route="reports" type="button">View reports</button>
            </div>
          </div>
          <div class="stats-grid">
            <div class="stat-card">
              <span class="eyebrow">Cash</span>
              <strong>${formatCurrency(getTotalCash())}</strong>
              <span class="subtle">Across ${getBankAccounts().length} bank account${getBankAccounts().length === 1 ? "" : "s"}</span>
            </div>
            <div class="stat-card">
              <span class="eyebrow">Receivables</span>
              <strong>${formatCurrency(getOpenReceivables())}</strong>
              <span class="subtle">${state.invoices.filter((invoice) => isPostedInvoice(invoice) && getDocumentBalance(invoice) > 0).length} open invoices</span>
            </div>
            <div class="stat-card">
              <span class="eyebrow">Net income</span>
              <strong class="${netIncome >= 0 ? "text-positive" : "text-negative"}">${formatCurrency(netIncome)}</strong>
              <span class="subtle">Accrual basis, all recorded periods</span>
            </div>
          </div>
        </div>
      </section>

      <section class="metrics-grid">
        <div class="metric-card">
          <span class="eyebrow">Payables</span>
          <span class="metric-value">${formatCurrency(getOpenPayables())}</span>
          <p>${state.bills.filter((bill) => isPostedBill(bill) && getDocumentBalance(bill) > 0).length} open bills awaiting payment.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Unreconciled</span>
          <span class="metric-value">${state.bankTransactions.filter((tx) => tx.status !== "reconciled").length}</span>
          <p>${allSuggestions.length} have direct suggestions ready to match.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Overdue</span>
          <span class="metric-value">${state.invoices.filter((invoice) => getInvoiceStatus(invoice) === "overdue").length}</span>
          <p>Customer invoices past due today.</p>
        </div>
      </section>

      <section class="two-column">
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Profit pulse</h2>
              <p>Revenue versus expenses by month.</p>
            </div>
          </div>
          ${renderBarChart(profitLossSeries, "Revenue", "Expenses", "revenue", "expense")}
        </div>
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Action queue</h2>
              <p>What needs attention next.</p>
            </div>
          </div>
          <div class="activity-list">
            ${actionItems.length ? actionItems.map((item) => `
              <div class="activity-card">
                <strong>${escapeHtml(item.title)}</strong>
                <span class="subtle">${escapeHtml(item.body)}</span>
              </div>
            `).join("") : renderInlineEmpty("Everything critical is up to date.")}
          </div>
        </div>
      </section>

      <section class="two-column">
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Cash flow</h2>
              <p>Bank inflows and outflows by month.</p>
            </div>
          </div>
          ${renderBarChart(cashflowSeries, "Inflows", "Outflows", "inflow", "outflow")}
        </div>
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Bank balances</h2>
              <p>Live balances from opening amounts and transaction activity.</p>
            </div>
          </div>
          <div class="balance-list">
            ${bankBalances.map(({ account, balance }) => `
              <div class="balance-card">
                <strong>${escapeHtml(account.name)}</strong>
                <span class="subtle">${escapeHtml(account.code)}</span>
                <div class="bank-balance">
                  <span>${formatCurrency(balance)}</span>
                  <span class="badge ${balance >= 0 ? "badge--healthy" : "badge--attention"}">${balance >= 0 ? "Healthy" : "Overdrawn"}</span>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </section>

      <section class="two-column">
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Reconciliation suggestions</h2>
              <p>Direct matches between bank activity and open documents.</p>
            </div>
          </div>
          <div class="suggestion-list">
            ${suggestions.length ? suggestions.map((item) => `
              <div class="suggestion-card">
                <strong>${escapeHtml(item.tx.description || getContactName(item.tx.contactId) || "Unlabelled transaction")}</strong>
                <span class="subtle">${formatDate(item.tx.date)} · ${formatCurrency(item.tx.amount)} · ${escapeHtml(getAccountName(item.tx.accountId))}</span>
                <div class="list-row">
                  <span>Suggested match: ${escapeHtml(item.document.number)} (${escapeHtml(getContactName(item.document.contactId))})</span>
                  <button
                    class="button-soft"
                    type="button"
                    data-action="reconcile"
                    data-tx-id="${item.tx.id}"
                    data-target-type="${item.type}"
                    data-target-id="${item.document.id}"
                  >
                    Reconcile
                  </button>
                </div>
              </div>
            `).join("") : renderInlineEmpty("No exact matches are available right now.")}
          </div>
        </div>
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Recent activity</h2>
              <p>Invoices, bills, and bank movement ordered by date.</p>
            </div>
          </div>
          <div class="timeline">
            ${activity.map((item) => `
              <div class="report-row">
                <div class="list-row">
                  <div>
                    <strong>${escapeHtml(item.title)}</strong>
                    <div class="subtle">${escapeHtml(item.body)}</div>
                  </div>
                  <span class="subtle">${formatDate(item.date)}</span>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function renderInvoicesView() {
    const filter = ui.filters.invoices;
    const invoices = state.invoices
      .slice()
      .sort(sortByDateDesc)
      .filter((invoice) => {
        const status = getInvoiceStatus(invoice);
        const haystack = [
          invoice.number,
          getContactName(invoice.contactId),
          invoice.reference || "",
          invoice.note || ""
        ].join(" ").toLowerCase();
        return (filter.status === "all" || filter.status === status) &&
          haystack.includes(filter.search.trim().toLowerCase());
      });

    const summary = {
      draft: state.invoices.filter((invoice) => getInvoiceStatus(invoice) === "draft").length,
      sent: state.invoices.filter((invoice) => getInvoiceStatus(invoice) === "sent").length,
      overdue: state.invoices.filter((invoice) => getInvoiceStatus(invoice) === "overdue").length,
      paid: state.invoices.filter((invoice) => getInvoiceStatus(invoice) === "paid").length
    };

    return `
      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Invoice pipeline</h2>
            <p>Track draft, sent, overdue, and paid documents with branded PDF, HTML, Word, and email-ready output.</p>
          </div>
          <div class="controls">
            <button class="button-ghost" data-action="navigate" data-route="settings" type="button">Invoice studio</button>
            <button class="button" data-action="open-modal" data-modal="invoice" type="button">New invoice</button>
          </div>
        </div>
        <div class="metrics-grid">
          <div class="metric-card">
            <span class="eyebrow">Draft</span>
            <span class="metric-value">${summary.draft}</span>
            <p>Prepared but not issued.</p>
          </div>
          <div class="metric-card">
            <span class="eyebrow">Sent</span>
            <span class="metric-value">${summary.sent}</span>
            <p>Issued and awaiting payment.</p>
          </div>
          <div class="metric-card">
            <span class="eyebrow">Overdue</span>
            <span class="metric-value">${summary.overdue}</span>
            <p>Past the due date with an open balance.</p>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Invoices</h2>
            <p>${formatCurrency(getOpenReceivables())} outstanding across the ledger.</p>
          </div>
          <div class="controls">
            <input
              class="input"
              type="search"
              placeholder="Search number, contact, reference"
              value="${escapeAttribute(filter.search)}"
              data-filter-group="invoices"
              data-filter-key="search"
            >
            <select class="select" data-filter-group="invoices" data-filter-key="status">
              ${renderOptions([
                { value: "all", label: "All statuses" },
                { value: "draft", label: "Draft" },
                { value: "sent", label: "Sent" },
                { value: "overdue", label: "Overdue" },
                { value: "paid", label: "Paid" }
              ], filter.status)}
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Contact</th>
                <th class="hide-mobile">Due</th>
                <th>Status</th>
                <th>Total</th>
                <th>Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${invoices.length ? invoices.map((invoice) => {
                const status = getInvoiceStatus(invoice);
                const balance = getDocumentBalance(invoice);
                return `
                  <tr>
                    <td>
                      <strong>${escapeHtml(invoice.number)}</strong>
                      <div class="text-muted">${escapeHtml(invoice.reference || `${invoice.items.length} line item${invoice.items.length === 1 ? "" : "s"}`)}</div>
                    </td>
                    <td>${escapeHtml(getContactName(invoice.contactId))}</td>
                    <td class="hide-mobile">
                      <div>${formatDate(invoice.dueDate)}</div>
                      <div class="text-muted">${formatDate(invoice.date)}</div>
                    </td>
                    <td>${renderStatusBadge(status)}</td>
                    <td>${formatCurrency(getDocumentTotal(invoice))}</td>
                    <td>${formatCurrency(balance)}</td>
                    <td>
                      <div class="stack-tight">
                        <button
                          class="button-soft"
                          type="button"
                          data-action="open-modal"
                          data-modal="invoicePreview"
                          data-id="${invoice.id}"
                        >
                          Preview
                        </button>
                        <button
                          class="button-soft"
                          type="button"
                          data-action="open-modal"
                          data-modal="invoiceSend"
                          data-id="${invoice.id}"
                        >
                          ${status === "draft" ? "Send" : "Send again"}
                        </button>
                        <button
                          class="button-soft"
                          type="button"
                          data-action="open-modal"
                          data-modal="invoice"
                          data-id="${invoice.id}"
                        >
                          Edit
                        </button>
                        ${balance > 0 ? `
                          <button
                            class="button-ghost"
                            type="button"
                            data-action="open-modal"
                            data-modal="payment"
                            data-document-type="invoice"
                            data-id="${invoice.id}"
                          >
                            Record payment
                          </button>
                        ` : ""}
                        <button
                          class="button-ghost"
                          type="button"
                          data-action="download-invoice"
                          data-format="pdf"
                          data-id="${invoice.id}"
                        >
                          PDF
                        </button>
                        ${invoice.payments.length ? `
                          <button
                            class="button-ghost"
                            type="button"
                            data-action="open-modal"
                            data-modal="paymentHistory"
                            data-document-type="invoice"
                            data-id="${invoice.id}"
                          >
                            Payments
                          </button>
                        ` : ""}
                        <button
                          class="button-danger"
                          type="button"
                          data-action="delete-record"
                          data-record-type="invoice"
                          data-id="${invoice.id}"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join("") : `
                <tr>
                  <td colspan="7">${renderInlineEmpty("No invoices match the current filter.")}</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderBillsView() {
    const filter = ui.filters.bills;
    const bills = state.bills
      .slice()
      .sort(sortByDateDesc)
      .filter((bill) => {
        const status = getBillStatus(bill);
        const haystack = [
          bill.number,
          getContactName(bill.contactId),
          bill.reference || "",
          bill.note || ""
        ].join(" ").toLowerCase();
        return (filter.status === "all" || filter.status === status) &&
          haystack.includes(filter.search.trim().toLowerCase());
      });

    return `
      <section class="metrics-grid">
        <div class="metric-card">
          <span class="eyebrow">Open payables</span>
          <span class="metric-value">${formatCurrency(getOpenPayables())}</span>
          <p>Across ${state.bills.filter((bill) => isPostedBill(bill) && getDocumentBalance(bill) > 0).length} bills.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Overdue bills</span>
          <span class="metric-value">${state.bills.filter((bill) => getBillStatus(bill) === "overdue").length}</span>
          <p>Supplier commitments that missed their due date.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Paid bills</span>
          <span class="metric-value">${state.bills.filter((bill) => getBillStatus(bill) === "paid").length}</span>
          <p>Settled vendor documents in the current dataset.</p>
        </div>
      </section>

      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Bills</h2>
            <p>Capture vendor invoices and post payments.</p>
          </div>
          <div class="controls">
            <input
              class="input"
              type="search"
              placeholder="Search number, supplier, reference"
              value="${escapeAttribute(filter.search)}"
              data-filter-group="bills"
              data-filter-key="search"
            >
            <select class="select" data-filter-group="bills" data-filter-key="status">
              ${renderOptions([
                { value: "all", label: "All statuses" },
                { value: "draft", label: "Draft" },
                { value: "approved", label: "Approved" },
                { value: "overdue", label: "Overdue" },
                { value: "paid", label: "Paid" }
              ], filter.status)}
            </select>
            <button class="button" data-action="open-modal" data-modal="bill" type="button">New bill</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bill</th>
                <th>Supplier</th>
                <th class="hide-mobile">Due</th>
                <th>Status</th>
                <th>Total</th>
                <th>Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${bills.length ? bills.map((bill) => {
                const status = getBillStatus(bill);
                const balance = getDocumentBalance(bill);
                return `
                  <tr>
                    <td>
                      <strong>${escapeHtml(bill.number)}</strong>
                      <div class="text-muted">${escapeHtml(bill.reference || `${bill.items.length} line item${bill.items.length === 1 ? "" : "s"}`)}</div>
                    </td>
                    <td>${escapeHtml(getContactName(bill.contactId))}</td>
                    <td class="hide-mobile">
                      <div>${formatDate(bill.dueDate)}</div>
                      <div class="text-muted">${formatDate(bill.date)}</div>
                    </td>
                    <td>${renderStatusBadge(status)}</td>
                    <td>${formatCurrency(getDocumentTotal(bill))}</td>
                    <td>${formatCurrency(balance)}</td>
                    <td>
                      <div class="stack-tight">
                        ${status === "draft" ? `
                          <button
                            class="button-soft"
                            type="button"
                            data-action="set-status"
                            data-document-type="bill"
                            data-id="${bill.id}"
                            data-status="approved"
                          >
                            Approve
                          </button>
                        ` : ""}
                        <button
                          class="button-soft"
                          type="button"
                          data-action="open-modal"
                          data-modal="bill"
                          data-id="${bill.id}"
                        >
                          Edit
                        </button>
                        ${balance > 0 ? `
                          <button
                            class="button-ghost"
                            type="button"
                            data-action="open-modal"
                            data-modal="payment"
                            data-document-type="bill"
                            data-id="${bill.id}"
                          >
                            Record payment
                          </button>
                        ` : ""}
                        ${bill.payments.length ? `
                          <button
                            class="button-ghost"
                            type="button"
                            data-action="open-modal"
                            data-modal="paymentHistory"
                            data-document-type="bill"
                            data-id="${bill.id}"
                          >
                            Payments
                          </button>
                        ` : ""}
                        <button
                          class="button-danger"
                          type="button"
                          data-action="delete-record"
                          data-record-type="bill"
                          data-id="${bill.id}"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join("") : `
                <tr>
                  <td colspan="7">${renderInlineEmpty("No bills match the current filter.")}</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderContactsView() {
    const search = ui.filters.contacts.search.trim().toLowerCase();
    const contacts = state.contacts
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter((contact) => {
        const haystack = [
          contact.name,
          contact.email || "",
          contact.phone || "",
          contact.city || "",
          contact.region || "",
          contact.postcode || "",
          contact.address1 || "",
          contact.address2 || "",
          contact.abn || "",
          contact.notes || ""
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(search);
      });

    return `
      <section class="metrics-grid">
        <div class="metric-card">
          <span class="eyebrow">Customers</span>
          <span class="metric-value">${state.contacts.filter((contact) => contact.type !== "supplier").length}</span>
          <p>Contacts who can receive invoices.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Suppliers</span>
          <span class="metric-value">${state.contacts.filter((contact) => contact.type !== "customer").length}</span>
          <p>Contacts who can receive bills or expenses.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Net exposure</span>
          <span class="metric-value">${formatCurrency(getOpenReceivables() - getOpenPayables())}</span>
          <p>Open receivables less open payables.</p>
        </div>
      </section>

      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Directory</h2>
            <p>Each contact shows live customer and supplier exposure.</p>
          </div>
          <div class="controls">
            <input
              class="input"
              type="search"
              placeholder="Search contacts"
              value="${escapeAttribute(ui.filters.contacts.search)}"
              data-filter-group="contacts"
              data-filter-key="search"
            >
            <button class="button" type="button" data-action="open-modal" data-modal="contact">New contact</button>
          </div>
        </div>
        <div class="three-column">
          ${contacts.length ? contacts.map((contact) => {
            const customerBalance = getContactInvoiceBalance(contact.id);
            const supplierBalance = getContactBillBalance(contact.id);
            return `
              <article class="contact-card">
                <div class="contact-card__header">
                  <div>
                    <h3>${escapeHtml(contact.name)}</h3>
                    <p>${escapeHtml(contact.email || "No email on file")}</p>
                  </div>
                  <span class="badge ${contact.type === "both" ? "badge--approved" : "badge--draft"}">${escapeHtml(contact.type)}</span>
                </div>
                <div class="tag-list">
                  ${contact.phone ? `<span class="pill">${escapeHtml(contact.phone)}</span>` : ""}
                  ${contact.city ? `<span class="pill">${escapeHtml(contact.city)}</span>` : ""}
                  ${contact.region ? `<span class="pill">${escapeHtml(contact.region)}</span>` : ""}
                  ${contact.abn ? `<span class="pill">ABN ${escapeHtml(contact.abn)}</span>` : ""}
                </div>
                <div class="detail-grid">
                  <div>
                    <span class="eyebrow">Receivable</span>
                    <strong>${formatCurrency(customerBalance)}</strong>
                  </div>
                  <div>
                    <span class="eyebrow">Payable</span>
                    <strong>${formatCurrency(supplierBalance)}</strong>
                  </div>
                </div>
                <p>${escapeHtml(formatContactAddress(contact) || "No street address recorded.")}</p>
                <p>${escapeHtml(contact.notes || "No notes recorded for this contact.")}</p>
                <div class="control-row">
                  <button
                    class="button-soft"
                    type="button"
                    data-action="open-modal"
                    data-modal="contact"
                    data-id="${contact.id}"
                  >
                    Edit
                  </button>
                  <button
                    class="button-danger"
                    type="button"
                    data-action="delete-record"
                    data-record-type="contact"
                    data-id="${contact.id}"
                  >
                    Delete
                  </button>
                </div>
              </article>
            `;
          }).join("") : renderInlineEmpty("No contacts match the current search.")}
        </div>
      </section>
    `;
  }

  function renderBankView() {
    const filter = ui.filters.bank;
    const suggestionMap = new Map(getReconciliationSuggestions().map((item) => [item.tx.id, item]));
    const transactions = state.bankTransactions
      .slice()
      .sort(sortByDateDesc)
      .filter((tx) => {
        const haystack = [tx.description || "", getContactName(tx.contactId), getAccountName(tx.accountId)]
          .join(" ")
          .toLowerCase();
        const status = tx.status === "reconciled" ? "reconciled" : "unreconciled";
        return (filter.status === "all" || filter.status === status) &&
          haystack.includes(filter.search.trim().toLowerCase());
      });

    const unreconciled = state.bankTransactions.filter((tx) => tx.status !== "reconciled").length;

    return `
      <section class="two-column">
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Bank accounts</h2>
              <p>Opening balances plus posted transaction movement.</p>
            </div>
          </div>
          <div class="balance-list">
            ${getBankAccounts().map((account) => `
              <div class="balance-card">
                <strong>${escapeHtml(account.name)}</strong>
                <span class="subtle">${escapeHtml(account.code)}</span>
                <div class="bank-balance">
                  <span>${formatCurrency(getAccountBalance(account))}</span>
                  <span class="badge badge--active">Live</span>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Reconciliation queue</h2>
              <p>${unreconciled} transaction${unreconciled === 1 ? "" : "s"} remain unreconciled.</p>
            </div>
            <button class="button" type="button" data-action="open-modal" data-modal="bankTransaction">New transaction</button>
          </div>
          <div class="suggestion-list">
            ${getReconciliationSuggestions().length ? getReconciliationSuggestions().map((item) => `
              <div class="suggestion-card">
                <strong>${escapeHtml(item.tx.description || "Bank transaction")}</strong>
                <span class="subtle">${formatDate(item.tx.date)} · ${formatCurrency(item.tx.amount)}</span>
                <div class="list-row">
                  <span>Match ${escapeHtml(item.document.number)} for ${escapeHtml(getContactName(item.document.contactId))}</span>
                  <button
                    class="button-soft"
                    type="button"
                    data-action="reconcile"
                    data-tx-id="${item.tx.id}"
                    data-target-type="${item.type}"
                    data-target-id="${item.document.id}"
                  >
                    Reconcile
                  </button>
                </div>
              </div>
            `).join("") : renderInlineEmpty("No exact suggestions are available.")}
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Transactions</h2>
            <p>Capture incoming and outgoing money movement.</p>
          </div>
          <div class="controls">
            <input
              class="input"
              type="search"
              placeholder="Search description, contact, account"
              value="${escapeAttribute(filter.search)}"
              data-filter-group="bank"
              data-filter-key="search"
            >
            <select class="select" data-filter-group="bank" data-filter-key="status">
              ${renderOptions([
                { value: "all", label: "All statuses" },
                { value: "unreconciled", label: "Unreconciled" },
                { value: "reconciled", label: "Reconciled" }
              ], filter.status)}
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th class="hide-mobile">Bank account</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${transactions.length ? transactions.map((tx) => {
                const suggestion = suggestionMap.get(tx.id);
                return `
                  <tr>
                    <td>${formatDate(tx.date)}</td>
                    <td>
                      <strong>${escapeHtml(tx.description || "Unlabelled")}</strong>
                      <div class="text-muted">${escapeHtml(getContactName(tx.contactId) || getAccountName(tx.categoryAccountId) || "No contact or category")}</div>
                    </td>
                    <td class="hide-mobile">${escapeHtml(getAccountName(tx.accountId))}</td>
                    <td class="${tx.type === "money_in" ? "text-positive" : "text-negative"}">
                      ${tx.type === "money_in" ? "+" : "-"}${formatCurrency(tx.amount)}
                    </td>
                    <td>${renderStatusBadge(tx.status === "reconciled" ? "reconciled" : "unreconciled")}</td>
                    <td>
                      <div class="stack-tight">
                        ${suggestion ? `
                          <button
                            class="button-soft"
                            type="button"
                            data-action="reconcile"
                            data-tx-id="${tx.id}"
                            data-target-type="${suggestion.type}"
                            data-target-id="${suggestion.document.id}"
                          >
                            Match ${escapeHtml(suggestion.document.number)}
                          </button>
                        ` : ""}
                        ${!tx.linkedType ? `
                          <button
                            class="button-ghost"
                            type="button"
                            data-action="open-modal"
                            data-modal="bankTransaction"
                            data-id="${tx.id}"
                          >
                            Edit
                          </button>
                        ` : ""}
                        <button
                          class="button-danger"
                          type="button"
                          data-action="delete-record"
                          data-record-type="bankTransaction"
                          data-id="${tx.id}"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join("") : `
                <tr>
                  <td colspan="6">${renderInlineEmpty("No bank transactions match the current filter.")}</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderAccountsView() {
    const accounts = state.accounts.slice().sort((a, b) => String(a.code).localeCompare(String(b.code)));
    const revenueAccounts = state.accounts.filter((account) => account.type === "revenue").length;
    const expenseAccounts = state.accounts.filter((account) => account.type === "expense").length;

    return `
      <section class="metrics-grid">
        <div class="metric-card">
          <span class="eyebrow">Accounts</span>
          <span class="metric-value">${accounts.length}</span>
          <p>Total ledger accounts in the chart.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Revenue accounts</span>
          <span class="metric-value">${revenueAccounts}</span>
          <p>Accounts mapped to invoice line items.</p>
        </div>
        <div class="metric-card">
          <span class="eyebrow">Expense accounts</span>
          <span class="metric-value">${expenseAccounts}</span>
          <p>Accounts mapped to bills and spending.</p>
        </div>
      </section>

      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Chart of accounts</h2>
            <p>Balances are derived from opening values plus live transactions and document activity.</p>
          </div>
          <button class="button" type="button" data-action="open-modal" data-modal="account">New account</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Account</th>
                <th>Type</th>
                <th class="hide-mobile">Notes</th>
                <th>Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${accounts.map((account) => `
                <tr>
                  <td class="mono">${escapeHtml(account.code)}</td>
                  <td>
                    <strong>${escapeHtml(account.name)}</strong>
                    <div class="text-muted">${account.isBank ? "Bank account" : account.role ? escapeHtml(account.role) : "Standard ledger account"}</div>
                  </td>
                  <td>${escapeHtml(account.type)}</td>
                  <td class="hide-mobile">${escapeHtml(account.description || "No description")}</td>
                  <td>${formatCurrency(getAccountBalance(account))}</td>
                  <td>
                    <div class="stack-tight">
                      <button
                        class="button-soft"
                        type="button"
                        data-action="open-modal"
                        data-modal="account"
                        data-id="${account.id}"
                      >
                        Edit
                      </button>
                      ${account.role ? "" : `
                        <button
                          class="button-danger"
                          type="button"
                          data-action="delete-record"
                          data-record-type="account"
                          data-id="${account.id}"
                        >
                          Delete
                        </button>
                      `}
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderReportsView() {
    const monthCount = Number(ui.filters.reports.period) || 6;
    const basOffset = Number(ui.filters.reports.basOffset) || 0;
    const profitLossSeries = getProfitLossSeries(monthCount);
    const cashflowSeries = getCashflowSeries(monthCount);
    const revenue = getRevenueTotal();
    const expenses = getExpenseTotal();
    const balanceSheet = getBalanceSheet();
    const receivableAging = getAgingBuckets(state.invoices, "invoice");
    const payableAging = getAgingBuckets(state.bills, "bill");
    const basSummary = getBasSummary(basOffset);
    const basPeriodOptions = getBasPeriodOptions(4);

    return `
      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Financial statement snapshot</h2>
            <p>Accrual P&amp;L and balance sheet based on local ledger data.</p>
          </div>
          <div class="controls">
            <select class="select" data-filter-group="reports" data-filter-key="period">
              ${renderOptions([
                { value: "3", label: "Last 3 months" },
                { value: "6", label: "Last 6 months" },
                { value: "12", label: "Last 12 months" }
              ], String(monthCount))}
            </select>
            <select class="select" data-filter-group="reports" data-filter-key="basOffset">
              ${renderOptions(basPeriodOptions, String(basOffset))}
            </select>
          </div>
        </div>
        <div class="metrics-grid">
          <div class="metric-card">
            <span class="eyebrow">Revenue</span>
            <span class="metric-value">${formatCurrency(revenue)}</span>
            <p>Invoice net value excluding tax.</p>
          </div>
          <div class="metric-card">
            <span class="eyebrow">Expenses</span>
            <span class="metric-value">${formatCurrency(expenses)}</span>
            <p>Bills plus categorized cash expenses.</p>
          </div>
          <div class="metric-card">
            <span class="eyebrow">Net income</span>
            <span class="metric-value ${getNetIncome() >= 0 ? "text-positive" : "text-negative"}">${formatCurrency(getNetIncome())}</span>
            <p>Revenue less expenses.</p>
          </div>
        </div>
      </section>

      <section class="two-column">
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Profit and loss</h2>
              <p>Monthly accrual trend.</p>
            </div>
          </div>
          ${renderBarChart(profitLossSeries, "Revenue", "Expenses", "revenue", "expense")}
        </div>
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Cash flow</h2>
              <p>Monthly bank movement.</p>
            </div>
          </div>
          ${renderBarChart(cashflowSeries, "Inflows", "Outflows", "inflow", "outflow")}
        </div>
      </section>

      <section class="two-column">
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Balance sheet</h2>
              <p>Key asset, liability, and equity balances.</p>
            </div>
          </div>
          <div class="stack">
            ${[
              ["Cash", balanceSheet.cash],
              ["Receivables", balanceSheet.receivables],
              ["Other assets", balanceSheet.otherAssets],
              ["Payables", balanceSheet.payables],
              ["Other liabilities", balanceSheet.otherLiabilities],
              ["Equity", balanceSheet.equity]
            ].map(([label, value]) => `
              <div class="summary-row">
                <span>${escapeHtml(label)}</span>
                <strong>${formatCurrency(value)}</strong>
              </div>
            `).join("")}
            <div class="summary-row">
              <span>Total assets</span>
              <strong>${formatCurrency(balanceSheet.cash + balanceSheet.receivables + balanceSheet.otherAssets)}</strong>
            </div>
            <div class="summary-row">
              <span>Total liabilities and equity</span>
              <strong>${formatCurrency(balanceSheet.payables + balanceSheet.otherLiabilities + balanceSheet.equity)}</strong>
            </div>
          </div>
        </div>
        <div class="panel">
          <div class="panel__header">
            <div>
              <h2>Accounts receivable aging</h2>
              <p>Open customer invoices by overdue bucket.</p>
            </div>
          </div>
          ${renderAgingGrid(receivableAging)}
        </div>
      </section>

      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>Accounts payable aging</h2>
            <p>Open supplier bills by overdue bucket.</p>
          </div>
        </div>
        ${renderAgingGrid(payableAging)}
      </section>

      <section class="panel">
        <div class="panel__header">
          <div>
            <h2>GST and BAS</h2>
            <p>${escapeHtml(basSummary.period.label)} · ${escapeHtml(state.company.gstAccountingMethod || "accrual")} basis · due ${formatDate(basSummary.period.dueDate)}</p>
          </div>
          <span class="badge ${state.company.gstRegistered ? "badge--approved" : "badge--draft"}">${state.company.gstRegistered ? "GST registered" : "Not registered"}</span>
        </div>
        <div class="metrics-grid">
          <div class="metric-card">
            <span class="eyebrow">G1 total sales</span>
            <span class="metric-value">${formatCurrency(basSummary.g1)}</span>
            <p>Gross sales for the BAS period.</p>
          </div>
          <div class="metric-card">
            <span class="eyebrow">1A GST on sales</span>
            <span class="metric-value">${formatCurrency(basSummary.gstOnSales)}</span>
            <p>GST collected on taxable sales.</p>
          </div>
          <div class="metric-card">
            <span class="eyebrow">1B GST on purchases</span>
            <span class="metric-value">${formatCurrency(basSummary.gstOnPurchases)}</span>
            <p>Input tax credits supported by the current records.</p>
          </div>
        </div>
        <div class="two-column">
          <div class="stack">
            ${[
              ["G2 Export sales", basSummary.g2],
              ["G3 GST-free sales", basSummary.g3],
              ["G4 Input taxed sales", basSummary.g4],
              ["G10 Capital purchases", basSummary.g10],
              ["G11 Non-capital purchases", basSummary.g11]
            ].map(([label, value]) => `
              <div class="summary-row">
                <span>${escapeHtml(label)}</span>
                <strong>${formatCurrency(value)}</strong>
              </div>
            `).join("")}
          </div>
          <div class="stack">
            <div class="report-row">
              <strong>Net GST payable</strong>
              <div>${formatCurrency(roundMoney(basSummary.gstOnSales - basSummary.gstOnPurchases))}</div>
            </div>
            <div class="report-row">
              <strong>Excluded GST credits</strong>
              <div>${formatCurrency(basSummary.excludedCredits)}</div>
            </div>
            <div class="report-row">
              <strong>Missing tax invoices</strong>
              <div>${basSummary.missingTaxInvoices}</div>
            </div>
            <p class="hint">${escapeHtml(basSummary.period.dueNote)}</p>
          </div>
        </div>
      </section>
    `;
  }

  function renderSettingsView() {
    const branding = getInvoiceBranding();
    const previewDocument = getInvoicePreviewDocument();
    const brandLogoSrc = getBrandLogoPreviewSrc();
    return `
      <form data-form="settings" class="settings-layout">
        <section class="panel settings-panel">
          <div class="panel__header">
            <div>
              <h2>Company identity</h2>
              <p>Australian business identity, customer-facing contact details, and GST registration.</p>
            </div>
          </div>
          <div class="stack">
            <div class="field">
              <label for="settings-name">Company name</label>
              <input class="input" id="settings-name" name="name" required value="${escapeAttribute(state.company.name)}">
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="settings-email">Email</label>
                <input class="input" id="settings-email" name="email" type="email" value="${escapeAttribute(state.company.email || "")}">
              </div>
              <div class="field">
                <label for="settings-phone">Phone</label>
                <input class="input" id="settings-phone" name="phone" value="${escapeAttribute(state.company.phone || "")}">
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="settings-website">Website</label>
                <input class="input" id="settings-website" name="website" value="${escapeAttribute(state.company.website || "")}">
              </div>
              <div class="field">
                <label for="settings-country">Country</label>
                <input class="input" id="settings-country" name="country" value="${escapeAttribute(state.company.country || "Australia")}">
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="settings-address1">Address line 1</label>
                <input class="input" id="settings-address1" name="address1" value="${escapeAttribute(state.company.address1 || "")}">
              </div>
              <div class="field">
                <label for="settings-address2">Address line 2</label>
                <input class="input" id="settings-address2" name="address2" value="${escapeAttribute(state.company.address2 || "")}">
              </div>
            </div>
            <div class="brand-upload">
              <div class="brand-upload__preview brand-upload__preview--company ${state.company.logoDataUrl ? "has-image" : "is-placeholder"}">
                ${state.company.logoDataUrl
                  ? `<img src="${state.company.logoDataUrl}" alt="${escapeAttribute(state.company.name)} company logo">`
                  : `<span>${escapeHtml(getCompanyInitials(state.company.name))}</span>`}
              </div>
              <div class="stack-tight">
                <label class="button-ghost" for="settings-company-logo-upload">Upload company logo</label>
                <input id="settings-company-logo-upload" type="file" accept="image/*" hidden>
                <button class="button-ghost" type="button" data-action="clear-company-logo">Use placeholder</button>
              </div>
            </div>
            <div class="field-grid field-grid--three">
              <div class="field">
                <label for="settings-city">City</label>
                <input class="input" id="settings-city" name="city" value="${escapeAttribute(state.company.city || "")}">
              </div>
              <div class="field">
                <label for="settings-region">State or region</label>
                <input class="input" id="settings-region" name="region" value="${escapeAttribute(state.company.region || "")}">
              </div>
              <div class="field">
                <label for="settings-postcode">Postcode</label>
                <input class="input" id="settings-postcode" name="postcode" value="${escapeAttribute(state.company.postcode || "")}">
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="settings-currency">Currency</label>
                <input class="input" id="settings-currency" name="currency" maxlength="3" required value="${escapeAttribute(state.company.currency)}">
              </div>
              <div class="field">
                <label for="settings-locale">Locale</label>
                <input class="input" id="settings-locale" name="locale" required value="${escapeAttribute(state.company.locale)}">
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="settings-abn">ABN</label>
                <input class="input" id="settings-abn" name="abn" placeholder="12 345 678 901" value="${escapeAttribute(state.company.abn || "")}">
              </div>
              <div class="field">
                <label for="settings-gst-rate">GST rate</label>
                <input class="input" id="settings-gst-rate" value="10%" readonly>
              </div>
            </div>
            <label class="checkbox">
              <input type="checkbox" name="gstRegistered" ${state.company.gstRegistered ? "checked" : ""}>
              <span>Business is registered for GST</span>
            </label>
            <div class="field-grid">
              <div class="field">
                <label for="settings-gst-method">GST accounting method</label>
                <select class="select" id="settings-gst-method" name="gstAccountingMethod">
                  ${renderOptions([
                    { value: "accrual", label: "Non-cash / accrual basis" },
                    { value: "cash", label: "Cash basis" }
                  ], state.company.gstAccountingMethod || "accrual")}
                </select>
              </div>
              <div class="field">
                <label for="settings-bas-frequency">BAS frequency</label>
                <select class="select" id="settings-bas-frequency" name="basFrequency">
                  ${renderOptions([
                    { value: "monthly", label: "Monthly" },
                    { value: "quarterly", label: "Quarterly" },
                    { value: "annual", label: "Annual" }
                  ], state.company.basFrequency || "quarterly")}
                </select>
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="settings-bas-lodgement">BAS lodgement</label>
                <select class="select" id="settings-bas-lodgement" name="basLodgement">
                  ${renderOptions([
                    { value: "online", label: "Online" },
                    { value: "paper", label: "Paper" }
                  ], state.company.basLodgement || "online")}
                </select>
              </div>
              <div class="field">
                <label for="settings-sales-tax-code">Default sales tax code</label>
                <select class="select" id="settings-sales-tax-code" name="defaultSalesTaxCode">
                  ${renderTaxCodeOptions("invoice", state.company.defaultSalesTaxCode || "GST")}
                </select>
              </div>
            </div>
            <div class="field">
              <label for="settings-purchase-tax-code">Default purchase tax code</label>
              <select class="select" id="settings-purchase-tax-code" name="defaultPurchaseTaxCode">
                ${renderTaxCodeOptions("bill", state.company.defaultPurchaseTaxCode || "GST")}
              </select>
            </div>
          </div>
        </section>

        <section class="panel settings-panel">
          <div class="panel__header">
            <div>
              <h2>Invoice studio</h2>
              <p>Control document layout, colors, logo, payment instructions, and outgoing email copy.</p>
            </div>
          </div>
          <div class="stack">
            <div class="field-grid">
              <div class="field">
                <label for="settings-invoice-layout">Template layout</label>
                <select class="select" id="settings-invoice-layout" name="invoiceLayout">
                  ${renderOptions([
                    { value: "aurora", label: "Aurora" },
                    { value: "ledger", label: "Ledger" },
                    { value: "mono", label: "Mono" }
                  ], branding.layout)}
                </select>
              </div>
              <div class="field">
                <label for="settings-font-preset">Typography</label>
                <select class="select" id="settings-font-preset" name="invoiceFontPreset">
                  ${renderOptions([
                    { value: "modern", label: "Modern sans" },
                    { value: "classic", label: "Classic serif" },
                    { value: "technical", label: "Technical mono" }
                  ], branding.fontPreset)}
                </select>
              </div>
            </div>
            <div class="field-grid field-grid--four">
              <div class="field">
                <label for="settings-primary-color">Primary color</label>
                <input class="input input--color" id="settings-primary-color" name="invoicePrimaryColor" type="color" value="${escapeAttribute(branding.primaryColor)}">
              </div>
              <div class="field">
                <label for="settings-accent-color">Accent color</label>
                <input class="input input--color" id="settings-accent-color" name="invoiceAccentColor" type="color" value="${escapeAttribute(branding.accentColor)}">
              </div>
              <div class="field">
                <label for="settings-surface-color">Surface color</label>
                <input class="input input--color" id="settings-surface-color" name="invoiceSurfaceColor" type="color" value="${escapeAttribute(branding.surfaceColor)}">
              </div>
              <div class="field">
                <label for="settings-text-color">Text color</label>
                <input class="input input--color" id="settings-text-color" name="invoiceTextColor" type="color" value="${escapeAttribute(branding.textColor)}">
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="settings-brand-tagline">Brand strapline</label>
                <input class="input" id="settings-brand-tagline" name="invoiceBrandTagline" value="${escapeAttribute(branding.brandTagline)}">
              </div>
              <div class="field">
                <label for="settings-thankyou">Closing line</label>
                <input class="input" id="settings-thankyou" name="invoiceClosingLine" value="${escapeAttribute(branding.closingLine)}">
              </div>
            </div>
            <label class="checkbox">
              <input type="checkbox" name="invoiceShowLogo" ${branding.showLogo ? "checked" : ""}>
              <span>Show logo on invoices and email-ready exports</span>
            </label>
            <div class="brand-upload">
              <div class="brand-upload__preview">
                ${brandLogoSrc ? `<img src="${brandLogoSrc}" alt="Invoice brand logo preview">` : `<span>No logo preview</span>`}
              </div>
              <div class="stack-tight">
                <label class="button-ghost" for="settings-logo-upload">Upload custom invoice logo</label>
                <input id="settings-logo-upload" type="file" accept="image/*" hidden>
                <button class="button-ghost" type="button" data-action="clear-brand-logo">Use Avera app logo</button>
              </div>
            </div>
            <div class="field">
              <label for="settings-invoice-intro">Invoice intro</label>
              <textarea class="textarea" id="settings-invoice-intro" name="invoiceIntro">${escapeHtml(branding.invoiceIntro)}</textarea>
            </div>
            <div class="field">
              <label for="settings-payment-instructions">Payment instructions</label>
              <textarea class="textarea" id="settings-payment-instructions" name="paymentInstructions">${escapeHtml(branding.paymentInstructions)}</textarea>
            </div>
            <div class="field">
              <label for="settings-invoice-terms">Terms and reminders</label>
              <textarea class="textarea" id="settings-invoice-terms" name="invoiceTerms">${escapeHtml(branding.terms)}</textarea>
            </div>
            <div class="field">
              <label for="settings-footer-note">Footer note</label>
              <textarea class="textarea" id="settings-footer-note" name="invoiceFooterNote">${escapeHtml(branding.footerNote)}</textarea>
            </div>
            <div class="field">
              <label for="settings-email-subject">Email subject template</label>
              <input class="input" id="settings-email-subject" name="invoiceEmailSubject" value="${escapeAttribute(branding.emailSubject)}">
            </div>
            <div class="field">
              <label for="settings-email-body">Email body template</label>
              <textarea class="textarea" id="settings-email-body" name="invoiceEmailBody">${escapeHtml(branding.emailBody)}</textarea>
            </div>
            <p class="hint">ATO guidance allows digital tax invoices such as PDFs. If you are not GST-registered, your exported document should not be labelled as a tax invoice.</p>
            <button class="button" type="submit">Save settings</button>
          </div>
        </section>

        <section class="panel settings-panel panel--flush settings-preview-panel">
          <div class="panel__header settings-preview-panel__header">
            <div>
              <h2>Invoice preview</h2>
              <p>Saved branding applied to a live document preview.</p>
            </div>
            <div class="controls">
              <button class="button-ghost" type="button" data-action="open-modal" data-modal="invoicePreview" data-id="${previewDocument.id}">Open full preview</button>
            </div>
          </div>
          <div class="settings-preview">
            ${renderInvoiceDocument(previewDocument, { compact: true })}
          </div>
        </section>

        <section class="panel settings-panel">
          <div class="panel__header">
            <div>
              <h2>Backups and diagnostics</h2>
              <p>Export or import the entire ledger as JSON.</p>
            </div>
          </div>
          <div class="stack">
            <div class="report-row">
              <strong>Current dataset</strong>
              <div class="subtle">${state.contacts.length} contacts · ${state.invoices.length} invoices · ${state.bills.length} bills · ${state.bankTransactions.length} bank transactions</div>
            </div>
            <div class="control-row">
              <button class="button" type="button" data-action="export-data">Export JSON backup</button>
              <label class="button-ghost" for="import-file">Import JSON backup</label>
              <input id="import-file" type="file" accept="application/json" hidden>
            </div>
            <button class="button-danger" type="button" data-action="clear-all-data">Clear all ledger data</button>
            <p class="hint">This app is fully local. Email drafts, invoice exports, GST logic, and BAS summaries stay in-browser unless you explicitly download them.</p>
          </div>
        </section>
      </form>
    `;
  }

  function renderModal() {
    if (!ui.modal) {
      return "";
    }

    switch (ui.modal.type) {
      case "contact":
        return renderContactModal();
      case "account":
        return renderAccountModal();
      case "invoice":
        return renderInvoiceModal();
      case "invoicePreview":
        return renderInvoicePreviewModal();
      case "invoiceSend":
        return renderInvoiceSendModal();
      case "bill":
        return renderBillModal();
      case "payment":
        return renderPaymentModal();
      case "paymentHistory":
        return renderPaymentHistoryModal();
      case "bankTransaction":
        return renderBankTransactionModal();
      default:
        return "";
    }
  }

  function renderContactModal() {
    const contact = state.contacts.find((item) => item.id === ui.modal.id) || {
      id: "",
      name: "",
      email: "",
      phone: "",
      address1: "",
      address2: "",
      city: "",
      region: "",
      postcode: "",
      country: "Australia",
      abn: "",
      type: "customer",
      notes: ""
    };
    return wrapModal(`
      <form data-form="contact">
        <input type="hidden" name="id" value="${escapeAttribute(contact.id)}">
        <div class="modal__header">
          <div>
            <h2>${contact.id ? "Edit contact" : "New contact"}</h2>
            <p class="subtle">Customers and suppliers can both live in one directory.</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body">
          <div class="field">
            <label for="contact-name">Name</label>
            <input class="input" id="contact-name" name="name" required value="${escapeAttribute(contact.name)}">
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="contact-email">Email</label>
              <input class="input" id="contact-email" name="email" type="email" value="${escapeAttribute(contact.email)}">
            </div>
            <div class="field">
              <label for="contact-phone">Phone</label>
              <input class="input" id="contact-phone" name="phone" value="${escapeAttribute(contact.phone)}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="contact-city">City</label>
              <input class="input" id="contact-city" name="city" value="${escapeAttribute(contact.city)}">
            </div>
            <div class="field">
              <label for="contact-region">State or region</label>
              <input class="input" id="contact-region" name="region" value="${escapeAttribute(contact.region || "")}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="contact-postcode">Postcode</label>
              <input class="input" id="contact-postcode" name="postcode" value="${escapeAttribute(contact.postcode || "")}">
            </div>
            <div class="field">
              <label for="contact-country">Country</label>
              <input class="input" id="contact-country" name="country" value="${escapeAttribute(contact.country || "Australia")}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="contact-address1">Address line 1</label>
              <input class="input" id="contact-address1" name="address1" value="${escapeAttribute(contact.address1 || "")}">
            </div>
            <div class="field">
              <label for="contact-address2">Address line 2</label>
              <input class="input" id="contact-address2" name="address2" value="${escapeAttribute(contact.address2 || "")}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="contact-abn">ABN</label>
              <input class="input" id="contact-abn" name="abn" placeholder="Optional" value="${escapeAttribute(contact.abn || "")}">
            </div>
            <div class="field">
              <label for="contact-type">Type</label>
              <select class="select" id="contact-type" name="type">
                ${renderOptions([
                  { value: "customer", label: "Customer" },
                  { value: "supplier", label: "Supplier" },
                  { value: "both", label: "Both" }
                ], contact.type)}
              </select>
            </div>
          </div>
          <div class="field">
            <label for="contact-notes">Notes</label>
            <textarea class="textarea" id="contact-notes" name="notes">${escapeHtml(contact.notes)}</textarea>
          </div>
        </div>
        <div class="modal__footer">
          <span class="subtle">Linked invoices and bills keep their references if the contact name changes.</span>
          <button class="button" type="submit">${contact.id ? "Save changes" : "Create contact"}</button>
        </div>
      </form>
    `);
  }

  function renderAccountModal() {
    const account = state.accounts.find((item) => item.id === ui.modal.id) || {
      id: "",
      code: "",
      name: "",
      type: "expense",
      description: "",
      openingBalance: 0,
      isBank: false,
      role: ""
    };
    const isSystem = Boolean(account.role);
    return wrapModal(`
      <form data-form="account">
        <input type="hidden" name="id" value="${escapeAttribute(account.id)}">
        <div class="modal__header">
          <div>
            <h2>${account.id ? "Edit account" : "New account"}</h2>
            <p class="subtle">System accounts use roles for receivables, payables, and opening equity.</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body">
          <div class="field-grid">
            <div class="field">
              <label for="account-code">Code</label>
              <input class="input" id="account-code" name="code" required value="${escapeAttribute(account.code)}" ${isSystem ? "readonly" : ""}>
            </div>
            <div class="field">
              <label for="account-name">Name</label>
              <input class="input" id="account-name" name="name" required value="${escapeAttribute(account.name)}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="account-type">Type</label>
              <select class="select" id="account-type" name="type" ${isSystem ? "disabled" : ""}>
                ${renderOptions(ACCOUNT_TYPES, account.type)}
              </select>
            </div>
            <div class="field">
              <label for="account-opening">Opening balance</label>
              <input class="input" id="account-opening" name="openingBalance" type="number" step="0.01" value="${escapeAttribute(String(account.openingBalance))}">
            </div>
          </div>
          <label class="checkbox">
            <input type="checkbox" name="isBank" ${account.isBank ? "checked" : ""} ${isSystem ? "disabled" : ""}>
            <span>Treat this account as a bank account</span>
          </label>
          <div class="field">
            <label for="account-description">Description</label>
            <textarea class="textarea" id="account-description" name="description">${escapeHtml(account.description || "")}</textarea>
          </div>
        </div>
        <div class="modal__footer">
          <span class="subtle">${isSystem ? "System roles stay fixed, but you can rename and adjust opening balances." : "You can map revenue and expense line items to this account."}</span>
          <button class="button" type="submit">${account.id ? "Save account" : "Create account"}</button>
        </div>
      </form>
    `);
  }

  function renderInvoiceModal() {
    const invoice = state.invoices.find((item) => item.id === ui.modal.id) || {
      id: "",
      number: nextDocumentNumber("INV", state.invoices),
      contactId: "",
      date: todayISO(),
      dueDate: addDaysISO(todayISO(), 14),
      status: "draft",
      reference: "",
      note: "",
      items: [createLineItem("invoice")],
      payments: [],
      communications: []
    };
    const lines = invoice.items.length ? invoice.items : [createLineItem("invoice")];
    return wrapModal(`
      <form data-form="invoice">
        <input type="hidden" name="id" value="${escapeAttribute(invoice.id)}">
        <div class="modal__header">
          <div>
            <h2>${invoice.id ? "Edit invoice" : "New invoice"}</h2>
            <p class="subtle">Create or update a multi-line sales invoice with customer due dates and tax.</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body">
          <div class="field-grid field-grid--four">
            <div class="field">
              <label for="invoice-number">Invoice number</label>
              <input class="input" id="invoice-number" name="number" required value="${escapeAttribute(invoice.number)}">
            </div>
            <div class="field">
              <label for="invoice-contact">Contact</label>
              <select class="select" id="invoice-contact" name="contactId" required>
                <option value="">Select a contact</option>
                ${renderContactOptions("customer", invoice.contactId)}
              </select>
              ${state.contacts.some((contact) => contact.type === "customer" || contact.type === "both") ? "" : `<span class="hint">Create a customer contact first if this list is empty.</span>`}
            </div>
            <div class="field">
              <label for="invoice-date">Issue date</label>
              <input class="input" id="invoice-date" name="date" type="date" value="${escapeAttribute(invoice.date)}">
            </div>
            <div class="field">
              <label for="invoice-due">Due date</label>
              <input class="input" id="invoice-due" name="dueDate" type="date" value="${escapeAttribute(invoice.dueDate)}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="invoice-reference">Reference</label>
              <input class="input" id="invoice-reference" name="reference" placeholder="PO number or short memo" value="${escapeAttribute(invoice.reference)}">
            </div>
            <div class="field">
              <label for="invoice-status">Status</label>
              <select class="select" id="invoice-status" name="status">
                ${renderOptions([
                  { value: "draft", label: "Draft" },
                  { value: "sent", label: "Sent" }
                ], invoice.status)}
              </select>
            </div>
          </div>
          <div class="stack">
            <div class="split-header">
              <div>
                <h3>Line items</h3>
                <p class="subtle">Revenue accounts determine reporting classifications.</p>
              </div>
              <button class="button-soft" type="button" data-action="add-line-item" data-context="invoice">Add line item</button>
            </div>
            <div class="line-items" data-line-context="invoice">
              ${renderLineItemRows(lines, "invoice")}
            </div>
            <div class="document-total" data-total-preview>
              ${renderDocumentTotals(lines)}
            </div>
          </div>
          <div class="field">
            <label for="invoice-note">Notes</label>
            <textarea class="textarea" id="invoice-note" name="note" placeholder="Internal note or payment reminder">${escapeHtml(invoice.note)}</textarea>
          </div>
        </div>
        <div class="modal__footer">
          <span class="subtle">${invoice.payments.length ? `${invoice.payments.length} payment${invoice.payments.length === 1 ? "" : "s"} already posted.` : state.company.gstRegistered ? `Set an ABN and invoice styling in Settings so exports meet Australian tax invoice requirements.` : "Payments can be recorded later from the invoice list or bank reconciliation."}</span>
          <button class="button" type="submit">${invoice.id ? "Save invoice" : "Create invoice"}</button>
        </div>
      </form>
    `);
  }

  function renderInvoicePreviewModal() {
    const invoice = getInvoiceById(ui.modal.id) || getInvoicePreviewDocument();
    const history = (invoice.communications || []).slice().sort(sortByDateDesc).slice(0, 4);
    return wrapModal(`
      <div class="modal__header">
        <div>
          <h2>${escapeHtml(getInvoiceHeading(invoice))} preview</h2>
          <p class="subtle">${escapeHtml(invoice.number)} · ${escapeHtml(getContactName(invoice.contactId) || "Preview customer")} · ${formatCurrency(getDocumentTotal(invoice))}</p>
        </div>
        <div class="controls">
          <button class="button-ghost" type="button" data-action="open-modal" data-modal="invoiceSend" data-id="${invoice.id}">Send invoice</button>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
      </div>
      <div class="modal__body invoice-preview-layout">
        <aside class="invoice-preview-sidebar">
          <div class="stack">
            <div class="metric-card">
              <span class="eyebrow">Exports</span>
              <p>Download this document as PDF, HTML, Word, or plain text.</p>
              <div class="stack-tight">
                ${getInvoiceExportFormats().map((format) => `
                  <button
                    class="button-ghost"
                    type="button"
                    data-action="download-invoice"
                    data-format="${format.value}"
                    data-id="${invoice.id}"
                  >
                    Download ${escapeHtml(format.label)}
                  </button>
                `).join("")}
              </div>
            </div>
            <div class="metric-card">
              <span class="eyebrow">Status</span>
              <strong>${escapeHtml(getInvoiceStatus(invoice))}</strong>
              <p>${formatCurrency(getDocumentBalance(invoice))} outstanding · ${invoice.communications?.length || 0} delivery event${(invoice.communications?.length || 0) === 1 ? "" : "s"} logged.</p>
            </div>
            <div class="metric-card">
              <span class="eyebrow">Recent delivery</span>
              ${history.length ? `
                <div class="stack-tight">
                  ${history.map((entry) => `
                    <div class="delivery-log">
                      <strong>${escapeHtml(entry.channel)}</strong>
                      <span>${formatDate(entry.date)}</span>
                      <p>${escapeHtml(entry.to || "No recipient recorded")}</p>
                    </div>
                  `).join("")}
                </div>
              ` : `<p>No send or export history logged yet.</p>`}
            </div>
          </div>
        </aside>
        <div class="invoice-preview-stage">
          ${renderInvoiceDocument(invoice)}
        </div>
      </div>
    `, "modal__card--wide");
  }

  function renderInvoiceSendModal() {
    const invoice = getInvoiceById(ui.modal.id) || getInvoicePreviewDocument();
    const contact = state.contacts.find((item) => item.id === invoice.contactId) || {};
    const emailDraft = {
      ...getInvoiceEmailDraft(invoice, {
        to: contact.email || "",
        cc: "",
        format: "pdf"
      }),
      ...(ui.modal && ui.modal.draft ? ui.modal.draft : {})
    };
    return wrapModal(`
      <form data-form="invoiceSend">
        <input type="hidden" name="invoiceId" value="${escapeAttribute(invoice.id)}">
        <div class="modal__header">
          <div>
            <h2>Send invoice</h2>
            <p class="subtle">${escapeHtml(invoice.number)} · ${escapeHtml(getContactName(invoice.contactId) || "Preview customer")}</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body invoice-send-layout">
          <div class="stack">
            <div class="field-grid">
              <div class="field">
                <label for="send-to">To</label>
                <input class="input" id="send-to" name="to" type="email" value="${escapeAttribute(emailDraft.to)}">
              </div>
              <div class="field">
                <label for="send-cc">CC</label>
                <input class="input" id="send-cc" name="cc" type="email" value="${escapeAttribute(emailDraft.cc)}">
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="send-format">Attachment format</label>
                <select class="select" id="send-format" name="format">
                  ${renderOptions(getInvoiceExportFormats().filter((format) => format.value !== "txt"), emailDraft.format)}
                </select>
              </div>
              <div class="field">
                <label for="send-subject">Subject</label>
                <input class="input" id="send-subject" name="subject" value="${escapeAttribute(emailDraft.subject)}">
              </div>
            </div>
            <div class="field">
              <label for="send-message">Message</label>
              <textarea class="textarea" id="send-message" name="message">${escapeHtml(emailDraft.message)}</textarea>
            </div>
            <div class="control-row">
              <button class="button" type="button" data-action="download-email-draft">Download email draft</button>
              <button class="button-soft" type="button" data-action="open-mail-app">Open mail app</button>
              <button class="button-ghost" type="button" data-action="share-invoice">Share file</button>
              <button class="button-ghost" type="button" data-action="copy-send-message">Copy message</button>
            </div>
            <p class="hint">Download email draft creates a MIME .eml file with the invoice attached. Open mail app downloads the attachment separately and opens your default mail client. Share file uses the browser share sheet when supported.</p>
          </div>
          <aside class="metric-card">
            <span class="eyebrow">Attachment preview</span>
            <strong>${escapeHtml(invoice.number)}</strong>
            <p>${formatCurrency(getDocumentBalance(invoice))} outstanding, due ${formatDate(invoice.dueDate)}.</p>
            <div class="summary-row">
              <span>Document type</span>
              <strong>${escapeHtml(getInvoiceHeading(invoice))}</strong>
            </div>
            <div class="summary-row">
              <span>Recipient</span>
              <strong>${escapeHtml(emailDraft.to || "No email on file")}</strong>
            </div>
            <div class="summary-row">
              <span>Attachment</span>
              <strong>${escapeHtml(emailDraft.format.toUpperCase())}</strong>
            </div>
          </aside>
        </div>
      </form>
    `, "modal__card--wide");
  }

  function renderBillModal() {
    const bill = state.bills.find((item) => item.id === ui.modal.id) || {
      id: "",
      number: nextDocumentNumber("BILL", state.bills),
      contactId: "",
      date: todayISO(),
      dueDate: addDaysISO(todayISO(), 7),
      status: "draft",
      reference: "",
      note: "",
      items: [createLineItem("bill")],
      payments: [],
      taxInvoiceReceived: true
    };
    const lines = bill.items.length ? bill.items : [createLineItem("bill")];
    return wrapModal(`
      <form data-form="bill">
        <input type="hidden" name="id" value="${escapeAttribute(bill.id)}">
        <div class="modal__header">
          <div>
            <h2>${bill.id ? "Edit bill" : "New bill"}</h2>
            <p class="subtle">Capture or update supplier invoices and classify them to expense accounts.</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body">
          <div class="field-grid field-grid--four">
            <div class="field">
              <label for="bill-number">Bill number</label>
              <input class="input" id="bill-number" name="number" required value="${escapeAttribute(bill.number)}">
            </div>
            <div class="field">
              <label for="bill-contact">Supplier</label>
              <select class="select" id="bill-contact" name="contactId" required>
                <option value="">Select a supplier</option>
                ${renderContactOptions("supplier", bill.contactId)}
              </select>
              ${state.contacts.some((contact) => contact.type === "supplier" || contact.type === "both") ? "" : `<span class="hint">Create a supplier contact first if this list is empty.</span>`}
            </div>
            <div class="field">
              <label for="bill-date">Bill date</label>
              <input class="input" id="bill-date" name="date" type="date" value="${escapeAttribute(bill.date)}">
            </div>
            <div class="field">
              <label for="bill-due">Due date</label>
              <input class="input" id="bill-due" name="dueDate" type="date" value="${escapeAttribute(bill.dueDate)}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="bill-reference">Reference</label>
              <input class="input" id="bill-reference" name="reference" placeholder="Supplier invoice reference" value="${escapeAttribute(bill.reference)}">
            </div>
            <div class="field">
              <label for="bill-status">Status</label>
              <select class="select" id="bill-status" name="status">
                ${renderOptions([
                  { value: "draft", label: "Draft" },
                  { value: "approved", label: "Approved" }
                ], bill.status)}
              </select>
            </div>
          </div>
          <div class="stack">
            <div class="split-header">
              <div>
                <h3>Line items</h3>
                <p class="subtle">Expense accounts drive the P&amp;L.</p>
              </div>
              <button class="button-soft" type="button" data-action="add-line-item" data-context="bill">Add line item</button>
            </div>
            <div class="line-items" data-line-context="bill">
              ${renderLineItemRows(lines, "bill")}
            </div>
            <div class="document-total" data-total-preview>
              ${renderDocumentTotals(lines)}
            </div>
          </div>
          <div class="field">
            <label for="bill-note">Notes</label>
            <textarea class="textarea" id="bill-note" name="note" placeholder="Approval note or supplier comment">${escapeHtml(bill.note)}</textarea>
          </div>
          <label class="checkbox">
            <input type="checkbox" name="taxInvoiceReceived" ${bill.taxInvoiceReceived !== false ? "checked" : ""}>
            <span>Valid supplier tax invoice on file</span>
          </label>
        </div>
        <div class="modal__footer">
          <span class="subtle">${bill.payments.length ? `${bill.payments.length} payment${bill.payments.length === 1 ? "" : "s"} already posted.` : "Bills can be paid directly or reconciled from imported bank transactions. Claim credits only when you hold the supplier tax invoice."}</span>
          <button class="button" type="submit">${bill.id ? "Save bill" : "Create bill"}</button>
        </div>
      </form>
    `);
  }

  function renderPaymentModal() {
    const collection = ui.modal.documentType === "invoice" ? state.invoices : state.bills;
    const document = collection.find((item) => item.id === ui.modal.id);
    const outstanding = document ? getDocumentBalance(document) : 0;
    return wrapModal(`
      <form data-form="payment">
        <input type="hidden" name="documentType" value="${escapeAttribute(ui.modal.documentType)}">
        <input type="hidden" name="documentId" value="${escapeAttribute(ui.modal.id)}">
        <div class="modal__header">
          <div>
            <h2>Record payment</h2>
            <p class="subtle">${document ? `${escapeHtml(document.number)} · ${escapeHtml(getContactName(document.contactId))}` : "Selected document"}</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body">
          <div class="report-row">
            <strong>Outstanding balance</strong>
            <div>${formatCurrency(outstanding)}</div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="payment-date">Payment date</label>
              <input class="input" id="payment-date" name="date" type="date" value="${escapeAttribute(todayISO())}">
            </div>
            <div class="field">
              <label for="payment-amount">Amount</label>
              <input class="input" id="payment-amount" name="amount" type="number" min="0.01" step="0.01" max="${escapeAttribute(String(outstanding))}" value="${escapeAttribute(String(roundMoney(outstanding)))}">
            </div>
          </div>
          <div class="field">
            <label for="payment-bank-account">Bank account</label>
            <select class="select" id="payment-bank-account" name="bankAccountId" required>
              ${getBankAccounts().map((account) => `
                <option value="${escapeAttribute(account.id)}">${escapeHtml(account.code)} · ${escapeHtml(account.name)}</option>
              `).join("")}
            </select>
          </div>
        </div>
        <div class="modal__footer">
          <span class="subtle">Recording a payment also posts a reconciled bank transaction.</span>
          <button class="button" type="submit">Save payment</button>
        </div>
      </form>
    `);
  }

  function renderPaymentHistoryModal() {
    const collection = ui.modal.documentType === "invoice" ? state.invoices : state.bills;
    const document = collection.find((item) => item.id === ui.modal.id);
    const payments = (document && document.payments) || [];
    return wrapModal(`
      <div>
        <div class="modal__header">
          <div>
            <h2>Payment history</h2>
            <p class="subtle">${document ? `${escapeHtml(document.number)} · ${escapeHtml(getContactName(document.contactId))}` : "Selected document"}</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body">
          ${payments.length ? payments.map((payment) => {
            const tx = state.bankTransactions.find((item) => item.id === payment.bankTransactionId);
            return `
              <div class="report-row">
                <div class="split-header">
                  <div>
                    <strong>${formatCurrency(payment.amount)}</strong>
                    <div class="subtle">${formatDate(payment.date)}${tx ? ` · ${escapeHtml(getAccountName(tx.accountId))}` : ""}</div>
                  </div>
                  <button
                    class="button-danger"
                    type="button"
                    data-action="remove-payment"
                    data-document-type="${escapeAttribute(ui.modal.documentType)}"
                    data-document-id="${escapeAttribute(ui.modal.id)}"
                    data-payment-id="${escapeAttribute(payment.id)}"
                  >
                    Remove
                  </button>
                </div>
              </div>
            `;
          }).join("") : renderInlineEmpty("No payments have been posted for this document.")}
        </div>
        <div class="modal__footer">
          <span class="subtle">Removing a payment also removes the linked bank transaction created by that payment entry.</span>
          <button class="button-ghost" type="button" data-action="close-modal">Done</button>
        </div>
      </div>
    `);
  }

  function renderBankTransactionModal() {
    const tx = state.bankTransactions.find((item) => item.id === ui.modal.id) || {
      id: "",
      date: todayISO(),
      accountId: getBankAccounts()[0]?.id || "",
      type: "money_in",
      contactId: "",
      description: "",
      amount: "",
      status: "unreconciled",
      categoryAccountId: "",
      taxCode: "GST",
      taxInvoiceReceived: true,
      linkedType: "",
      linkedId: "",
      note: ""
    };
    return wrapModal(`
      <form data-form="bankTransaction">
        <input type="hidden" name="id" value="${escapeAttribute(tx.id)}">
        <div class="modal__header">
          <div>
            <h2>${tx.id ? "Edit bank transaction" : "New bank transaction"}</h2>
            <p class="subtle">${tx.id ? "Update uncategorized or categorized bank activity." : "Capture incoming or outgoing money before reconciliation."}</p>
          </div>
          <button class="button-ghost" type="button" data-action="close-modal">Close</button>
        </div>
        <div class="modal__body">
          <div class="field-grid field-grid--four">
            <div class="field">
              <label for="tx-date">Date</label>
              <input class="input" id="tx-date" name="date" type="date" value="${escapeAttribute(tx.date)}">
            </div>
            <div class="field">
              <label for="tx-account">Bank account</label>
              <select class="select" id="tx-account" name="accountId" required>
                ${getBankAccounts().map((account) => `
                  <option value="${escapeAttribute(account.id)}" ${account.id === tx.accountId ? "selected" : ""}>${escapeHtml(account.code)} · ${escapeHtml(account.name)}</option>
                `).join("")}
              </select>
            </div>
            <div class="field">
              <label for="tx-type">Type</label>
              <select class="select" id="tx-type" name="type">
                ${renderOptions([
                  { value: "money_in", label: "Money in" },
                  { value: "money_out", label: "Money out" }
                ], tx.type)}
              </select>
            </div>
            <div class="field">
              <label for="tx-amount">Amount</label>
              <input class="input" id="tx-amount" name="amount" type="number" min="0.01" step="0.01" required value="${escapeAttribute(String(tx.amount || ""))}">
            </div>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="tx-description">Description</label>
              <input class="input" id="tx-description" name="description" placeholder="Bank memo or description" value="${escapeAttribute(tx.description)}">
            </div>
            <div class="field">
              <label for="tx-contact">Contact</label>
              <select class="select" id="tx-contact" name="contactId">
                <option value="">No linked contact</option>
                ${state.contacts.slice().sort((a, b) => a.name.localeCompare(b.name)).map((contact) => `
                  <option value="${escapeAttribute(contact.id)}" ${contact.id === tx.contactId ? "selected" : ""}>${escapeHtml(contact.name)}</option>
                `).join("")}
              </select>
            </div>
          </div>
          <div class="field">
            <label for="tx-category">Category account</label>
            <select class="select" id="tx-category" name="categoryAccountId">
              <option value="">Leave uncategorized for reconciliation</option>
              ${state.accounts
                .filter((account) => !account.isBank)
                .sort((a, b) => String(a.code).localeCompare(String(b.code)))
                .map((account) => `
                  <option value="${escapeAttribute(account.id)}" ${account.id === tx.categoryAccountId ? "selected" : ""}>${escapeHtml(account.code)} · ${escapeHtml(account.name)}</option>
                `).join("")}
            </select>
          </div>
          <div class="field-grid">
            <div class="field">
              <label for="tx-tax-code">GST code</label>
              <select class="select" id="tx-tax-code" name="taxCode">
                ${renderTaxCodeOptions(tx.type === "money_in" ? "invoice" : "bill", tx.taxCode || (tx.type === "money_in" ? state.company.defaultSalesTaxCode : state.company.defaultPurchaseTaxCode))}
              </select>
            </div>
            <label class="checkbox">
              <input type="checkbox" name="taxInvoiceReceived" ${tx.taxInvoiceReceived !== false ? "checked" : ""}>
              <span>Tax invoice on file</span>
            </label>
          </div>
          <div class="field">
            <label for="tx-note">Note</label>
            <textarea class="textarea" id="tx-note" name="note" placeholder="Optional note">${escapeHtml(tx.note)}</textarea>
          </div>
        </div>
        <div class="modal__footer">
          <span class="subtle">${tx.linkedType ? "Linked payment transactions should be changed from the originating document." : "Leave the category blank if you expect to reconcile this against an invoice or bill."}</span>
          <button class="button" type="submit">${tx.id ? "Save transaction" : "Create transaction"}</button>
        </div>
      </form>
    `);
  }

  function saveContact(form) {
    const data = new FormData(form);
    const record = {
      id: data.get("id") || makeId("contact"),
      name: String(data.get("name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      phone: String(data.get("phone") || "").trim(),
      address1: String(data.get("address1") || "").trim(),
      address2: String(data.get("address2") || "").trim(),
      city: String(data.get("city") || "").trim(),
      region: String(data.get("region") || "").trim(),
      postcode: String(data.get("postcode") || "").trim(),
      country: String(data.get("country") || "").trim(),
      abn: String(data.get("abn") || "").trim(),
      type: String(data.get("type") || "customer"),
      notes: String(data.get("notes") || "").trim()
    };

    if (!record.name) {
      showToast("Contact name is required.");
      return;
    }

    upsertRecord("contacts", record);
    saveState();
    closeModal(false);
    showToast(record.id === data.get("id") ? "Contact updated." : "Contact created.");
    render();
  }

  function saveAccount(form) {
    const data = new FormData(form);
    const existing = state.accounts.find((account) => account.id === data.get("id"));
    const record = {
      id: data.get("id") || makeId("account"),
      code: String(data.get("code") || "").trim(),
      name: String(data.get("name") || "").trim(),
      type: existing && existing.role ? existing.type : String(data.get("type") || "expense"),
      description: String(data.get("description") || "").trim(),
      openingBalance: roundMoney(Number(data.get("openingBalance") || 0)),
      isBank: existing && existing.role ? existing.isBank : Boolean(data.get("isBank")),
      role: existing ? existing.role || "" : ""
    };

    if (!record.code || !record.name) {
      showToast("Account code and name are required.");
      return;
    }

    const duplicate = state.accounts.find((account) => account.code === record.code && account.id !== record.id);
    if (duplicate) {
      showToast("Account code must be unique.");
      return;
    }

    upsertRecord("accounts", record);
    saveState();
    closeModal(false);
    showToast(existing ? "Account updated." : "Account created.");
    render();
  }

  function saveInvoice(form) {
    const data = new FormData(form);
    const existing = state.invoices.find((invoice) => invoice.id === data.get("id"));
    const items = collectLineItems(form);
    if (items === null) {
      showToast("Each line item needs a description, quantity, rate, and account.");
      return;
    }
    const number = String(data.get("number") || "").trim();
    if (state.invoices.some((invoice) => invoice.number === number && invoice.id !== data.get("id"))) {
      showToast("Invoice numbers must be unique.");
      return;
    }
    const record = {
      id: data.get("id") || makeId("invoice"),
      number,
      contactId: String(data.get("contactId") || ""),
      date: String(data.get("date") || todayISO()),
      dueDate: String(data.get("dueDate") || todayISO()),
      status: String(data.get("status") || "draft"),
      reference: String(data.get("reference") || "").trim(),
      note: String(data.get("note") || "").trim(),
      items,
      taxInvoiceReceived: Boolean(data.get("taxInvoiceReceived")),
      payments: existing ? existing.payments || [] : [],
      communications: existing ? existing.communications || [] : []
    };

    if (!record.number || !record.contactId || !record.items.length) {
      showToast("Invoice number, contact, and at least one line item are required.");
      return;
    }

    if (getDocumentPaid(record) > getDocumentTotal(record) + 0.001) {
      showToast("Invoice total cannot be lower than payments already recorded.");
      return;
    }

    upsertRecord("invoices", record);
    saveState();
    closeModal(false);
    showToast(existing ? "Invoice updated." : "Invoice created.");
    render();
  }

  function saveBill(form) {
    const data = new FormData(form);
    const existing = state.bills.find((bill) => bill.id === data.get("id"));
    const items = collectLineItems(form);
    if (items === null) {
      showToast("Each line item needs a description, quantity, rate, and account.");
      return;
    }
    const number = String(data.get("number") || "").trim();
    if (state.bills.some((bill) => bill.number === number && bill.id !== data.get("id"))) {
      showToast("Bill numbers must be unique.");
      return;
    }
    const record = {
      id: data.get("id") || makeId("bill"),
      number,
      contactId: String(data.get("contactId") || ""),
      date: String(data.get("date") || todayISO()),
      dueDate: String(data.get("dueDate") || todayISO()),
      status: String(data.get("status") || "draft"),
      reference: String(data.get("reference") || "").trim(),
      note: String(data.get("note") || "").trim(),
      items,
      taxInvoiceReceived: Boolean(data.get("taxInvoiceReceived")),
      payments: existing ? existing.payments || [] : []
    };

    if (!record.number || !record.contactId || !record.items.length) {
      showToast("Bill number, supplier, and at least one line item are required.");
      return;
    }

    if (getDocumentPaid(record) > getDocumentTotal(record) + 0.001) {
      showToast("Bill total cannot be lower than payments already recorded.");
      return;
    }

    upsertRecord("bills", record);
    saveState();
    closeModal(false);
    showToast(existing ? "Bill updated." : "Bill created.");
    render();
  }

  function savePayment(form) {
    const data = new FormData(form);
    const documentType = String(data.get("documentType") || "");
    const documentId = String(data.get("documentId") || "");
    const collection = documentType === "invoice" ? state.invoices : state.bills;
    const document = collection.find((item) => item.id === documentId);

    if (!document) {
      showToast("Document not found.");
      return;
    }

    const amount = roundMoney(Number(data.get("amount") || 0));
    const outstanding = getDocumentBalance(document);
    if (amount <= 0 || amount > outstanding + 0.001) {
      showToast("Payment amount must be positive and no more than the outstanding balance.");
      return;
    }

    const bankTransaction = {
      id: makeId("tx"),
      date: String(data.get("date") || todayISO()),
      accountId: String(data.get("bankAccountId") || getBankAccounts()[0]?.id || ""),
      type: documentType === "invoice" ? "money_in" : "money_out",
      contactId: document.contactId,
      description: `${documentType === "invoice" ? "Customer payment" : "Supplier payment"} · ${document.number}`,
      amount,
      status: "reconciled",
      categoryAccountId: "",
      linkedType: documentType,
      linkedId: document.id,
      note: ""
    };

    document.payments.push({
      id: makeId("payment"),
      date: bankTransaction.date,
      amount,
      bankTransactionId: bankTransaction.id
    });

    if (documentType === "invoice" && document.status === "draft") {
      document.status = "sent";
    }
    if (documentType === "bill" && document.status === "draft") {
      document.status = "approved";
    }

    state.bankTransactions.push(bankTransaction);
    saveState();
    closeModal(false);
    showToast("Payment recorded.");
    render();
  }

  function saveBankTransaction(form) {
    const data = new FormData(form);
    const existing = state.bankTransactions.find((tx) => tx.id === data.get("id"));
    if (existing && existing.linkedType) {
      showToast("Linked payment transactions must be changed from the source invoice or bill.");
      return;
    }
    const record = {
      id: data.get("id") || makeId("tx"),
      date: String(data.get("date") || todayISO()),
      accountId: String(data.get("accountId") || ""),
      type: String(data.get("type") || "money_in"),
      contactId: String(data.get("contactId") || ""),
      description: String(data.get("description") || "").trim(),
      amount: roundMoney(Number(data.get("amount") || 0)),
      status: existing ? existing.status : "unreconciled",
      categoryAccountId: String(data.get("categoryAccountId") || ""),
      taxCode: normalizeTaxCode(String(data.get("taxCode") || ""), 0, String(data.get("type") || "money_in") === "money_out" ? "purchase" : "sale"),
      taxInvoiceReceived: Boolean(data.get("taxInvoiceReceived")),
      linkedType: existing ? existing.linkedType || "" : "",
      linkedId: existing ? existing.linkedId || "" : "",
      note: String(data.get("note") || "").trim()
    };

    if (!record.accountId || !record.amount) {
      showToast("Bank account and amount are required.");
      return;
    }

    if (record.categoryAccountId) {
      record.status = "reconciled";
    } else if (!record.linkedType) {
      record.status = "unreconciled";
    }

    upsertRecord("bankTransactions", record);
    saveState();
    closeModal(false);
    showToast(existing ? "Bank transaction updated." : "Bank transaction saved.");
    render();
  }

  function saveSettings(form) {
    const data = new FormData(form);
    const gstRegistered = Boolean(data.get("gstRegistered"));
    const invoiceBranding = {
      ...getInvoiceBranding(),
      layout: String(data.get("invoiceLayout") || getInvoiceBranding().layout),
      fontPreset: String(data.get("invoiceFontPreset") || getInvoiceBranding().fontPreset),
      primaryColor: normalizeColor(String(data.get("invoicePrimaryColor") || ""), getInvoiceBranding().primaryColor),
      accentColor: normalizeColor(String(data.get("invoiceAccentColor") || ""), getInvoiceBranding().accentColor),
      surfaceColor: normalizeColor(String(data.get("invoiceSurfaceColor") || ""), getInvoiceBranding().surfaceColor),
      textColor: normalizeColor(String(data.get("invoiceTextColor") || ""), getInvoiceBranding().textColor),
      brandTagline: String(data.get("invoiceBrandTagline") || "").trim(),
      closingLine: String(data.get("invoiceClosingLine") || "").trim(),
      showLogo: Boolean(data.get("invoiceShowLogo")),
      invoiceIntro: String(data.get("invoiceIntro") || "").trim(),
      paymentInstructions: String(data.get("paymentInstructions") || "").trim(),
      terms: String(data.get("invoiceTerms") || "").trim(),
      footerNote: String(data.get("invoiceFooterNote") || "").trim(),
      emailSubject: String(data.get("invoiceEmailSubject") || "").trim(),
      emailBody: String(data.get("invoiceEmailBody") || "").trim()
    };
    state.company = {
      ...state.company,
      name: String(data.get("name") || state.company.name).trim(),
      logoDataUrl: state.company.logoDataUrl || "",
      email: String(data.get("email") || state.company.email || "").trim(),
      phone: String(data.get("phone") || state.company.phone || "").trim(),
      website: String(data.get("website") || state.company.website || "").trim(),
      address1: String(data.get("address1") || state.company.address1 || "").trim(),
      address2: String(data.get("address2") || state.company.address2 || "").trim(),
      city: String(data.get("city") || state.company.city || "").trim(),
      region: String(data.get("region") || state.company.region || "").trim(),
      postcode: String(data.get("postcode") || state.company.postcode || "").trim(),
      country: String(data.get("country") || state.company.country || "Australia").trim(),
      currency: String(data.get("currency") || state.company.currency).trim().toUpperCase(),
      locale: String(data.get("locale") || state.company.locale).trim(),
      abn: String(data.get("abn") || state.company.abn || "").trim(),
      gstRegistered,
      gstAccountingMethod: String(data.get("gstAccountingMethod") || state.company.gstAccountingMethod || "accrual"),
      basFrequency: String(data.get("basFrequency") || state.company.basFrequency || "quarterly"),
      basLodgement: String(data.get("basLodgement") || state.company.basLodgement || "online"),
      defaultTaxRate: 10,
      defaultSalesTaxCode: gstRegistered
        ? String(data.get("defaultSalesTaxCode") || state.company.defaultSalesTaxCode || "GST")
        : "FRE",
      defaultPurchaseTaxCode: gstRegistered
        ? String(data.get("defaultPurchaseTaxCode") || state.company.defaultPurchaseTaxCode || "GST")
        : "FRE",
      invoiceBranding
    };
    saveState();
    showToast("Company settings updated.");
    render();
  }

  function updateDocumentStatus(documentType, id, status) {
    const collection = documentType === "invoice" ? state.invoices : state.bills;
    const document = collection.find((item) => item.id === id);
    if (!document) {
      return;
    }
    document.status = status;
    saveState();
    showToast(`${documentType === "invoice" ? "Invoice" : "Bill"} updated.`);
    render();
  }

  function reconcileTransaction(txId, targetType, targetId) {
    const tx = state.bankTransactions.find((item) => item.id === txId);
    const collection = targetType === "invoice" ? state.invoices : state.bills;
    const document = collection.find((item) => item.id === targetId);

    if (!tx || !document || tx.status === "reconciled") {
      return;
    }

    const outstanding = getDocumentBalance(document);
    if (Math.abs(outstanding - tx.amount) > 0.01) {
      showToast("This suggestion is no longer an exact match.");
      return;
    }

    document.payments.push({
      id: makeId("payment"),
      date: tx.date,
      amount: tx.amount,
      bankTransactionId: tx.id
    });
    if (targetType === "invoice" && document.status === "draft") {
      document.status = "sent";
    }
    if (targetType === "bill" && document.status === "draft") {
      document.status = "approved";
    }
    tx.status = "reconciled";
    tx.linkedType = targetType;
    tx.linkedId = targetId;
    tx.categoryAccountId = "";

    saveState();
    showToast("Transaction reconciled.");
    render();
  }

  function removePayment(documentType, documentId, paymentId) {
    const collection = documentType === "invoice" ? state.invoices : state.bills;
    const document = collection.find((item) => item.id === documentId);
    if (!document) {
      return;
    }
    const payment = (document.payments || []).find((item) => item.id === paymentId);
    if (!payment) {
      return;
    }
    if (!window.confirm("Remove this payment and its linked bank transaction?")) {
      return;
    }
    document.payments = (document.payments || []).filter((item) => item.id !== paymentId);
    state.bankTransactions = state.bankTransactions.filter((tx) => tx.id !== payment.bankTransactionId);
    saveState();
    showToast("Payment removed.");
    render();
  }

  function deleteRecord(recordType, id) {
    if (!window.confirm("Delete this record?")) {
      return;
    }

    switch (recordType) {
      case "invoice":
        state.invoices = state.invoices.filter((item) => item.id !== id);
        state.bankTransactions = state.bankTransactions.filter((item) => item.linkedId !== id);
        break;
      case "bill":
        state.bills = state.bills.filter((item) => item.id !== id);
        state.bankTransactions = state.bankTransactions.filter((item) => item.linkedId !== id);
        break;
      case "contact":
        if (state.invoices.some((item) => item.contactId === id) || state.bills.some((item) => item.contactId === id)) {
          showToast("This contact is linked to invoices or bills and cannot be deleted.");
          return;
        }
        state.contacts = state.contacts.filter((item) => item.id !== id);
        break;
      case "bankTransaction":
        if (state.invoices.some((item) => (item.payments || []).some((payment) => payment.bankTransactionId === id)) ||
            state.bills.some((item) => (item.payments || []).some((payment) => payment.bankTransactionId === id))) {
          showToast("Remove the linked payment first by deleting the invoice or bill.");
          return;
        }
        state.bankTransactions = state.bankTransactions.filter((item) => item.id !== id);
        break;
      case "account":
        if (state.accounts.some((account) => account.id === id && account.role)) {
          showToast("System accounts cannot be deleted.");
          return;
        }
        if (state.bankTransactions.some((tx) => tx.accountId === id || tx.categoryAccountId === id)) {
          showToast("This account is used by bank transactions and cannot be deleted.");
          return;
        }
        if (state.invoices.some((invoice) => invoice.items.some((item) => item.accountId === id)) ||
            state.bills.some((bill) => bill.items.some((item) => item.accountId === id))) {
          showToast("This account is used by document line items and cannot be deleted.");
          return;
        }
        state.accounts = state.accounts.filter((item) => item.id !== id);
        break;
      default:
        return;
    }

    saveState();
    showToast("Record deleted.");
    render();
  }

  function exportData() {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${sanitizeFilename(APP_NAME)}-backup-${todayISO()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Backup exported.");
  }

  function importData(file) {
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        state = normalizeState(parsed);
        saveState();
        showToast("Backup imported.");
        render();
      } catch (error) {
        showToast("Import failed. Please choose a valid JSON backup.");
      }
    };
    reader.readAsText(file);
  }

  function openModal(type, payload) {
    ui.modal = { type, ...(payload || {}) };
    render();
  }

  function closeModal(shouldRender = true) {
    ui.modal = null;
    if (shouldRender) {
      render();
    }
  }

  function showToast(message) {
    ui.toast = message;
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      ui.toast = "";
      render();
    }, 2400);
  }

  function addLineItemRow(form, context) {
    const container = form.querySelector(`[data-line-context="${context}"]`);
    if (!container) {
      return;
    }
    const wrapper = document.createElement("div");
    wrapper.innerHTML = renderLineItemRows([createLineItem(context)], context);
    const newRow = wrapper.firstElementChild;
    if (newRow) {
      container.appendChild(newRow);
    }
  }

  function updateDocumentPreview(form) {
    const preview = form.querySelector("[data-total-preview]");
    if (!preview) {
      return;
    }
    const items = collectLineItems(form, { allowEmpty: true });
    preview.innerHTML = renderDocumentTotals(items);
  }

  function collectLineItems(form, options) {
    const allowEmpty = Boolean(options && options.allowEmpty);
    const items = [];
    let invalidRow = false;
    form.querySelectorAll(".line-item-row").forEach((row) => {
      const description = String(row.querySelector('[data-field="description"]').value || "").trim();
      const quantity = Number(row.querySelector('[data-field="quantity"]').value || 0);
      const rate = Number(row.querySelector('[data-field="rate"]').value || 0);
      const taxCode = String(row.querySelector('[data-field="taxCode"]').value || "");
      const accountId = String(row.querySelector('[data-field="accountId"]').value || "");
      const isBlank = !description && quantity === 0 && rate === 0 && !accountId;
      if (!allowEmpty && (!description || !accountId || quantity <= 0 || rate < 0)) {
        invalidRow = true;
        return;
      }
      if (allowEmpty && isBlank) {
        return;
      }
      items.push({
        id: makeId("line"),
        description,
        quantity: quantity || 0,
        rate: roundMoney(rate || 0),
        taxRate: getTaxRateForCode(taxCode),
        taxCode: normalizeTaxCode(taxCode, 0, form.dataset.form === "invoice" ? "sale" : "purchase"),
        accountId
      });
    });
    if (!allowEmpty && invalidRow) {
      return null;
    }
    return items;
  }

  function wrapModal(content, cardClass) {
    return `<div class="modal"><div class="modal__card ${cardClass || ""}">${content}</div></div>`;
  }

  function renderLineItemRows(lines, context) {
    const accounts = context === "invoice"
      ? state.accounts.filter((account) => account.type === "revenue")
      : state.accounts.filter((account) => account.type === "expense" || account.type === "asset");

    return lines.map((line) => `
      <div class="line-item-row">
        <input data-field="description" placeholder="Description" value="${escapeAttribute(line.description)}">
        <input data-field="quantity" type="number" min="0" step="0.01" placeholder="Qty" value="${escapeAttribute(String(line.quantity))}">
        <input data-field="rate" type="number" min="0" step="0.01" placeholder="Rate" value="${escapeAttribute(String(line.rate))}">
        <select data-field="taxCode">
          ${renderTaxCodeOptions(context, line.taxCode || normalizeTaxCode("", line.taxRate, context === "invoice" ? "sale" : "purchase"))}
        </select>
        <select data-field="accountId">
          <option value="">Account</option>
          ${accounts.map((account) => `
            <option value="${escapeAttribute(account.id)}" ${account.id === line.accountId ? "selected" : ""}>
              ${escapeHtml(account.code)} · ${escapeHtml(account.name)}
            </option>
          `).join("")}
        </select>
        <button class="button-danger" type="button" data-action="remove-line-item">Remove</button>
      </div>
    `).join("");
  }

  function renderDocumentTotals(lines) {
    const subtotal = roundMoney(lines.reduce((sum, item) => sum + getLineNet(item), 0));
    const tax = roundMoney(lines.reduce((sum, item) => sum + getLineTax(item), 0));
    const total = subtotal + tax;
    return `
      <div class="summary-row">
        <span>Subtotal</span>
        <span>${formatCurrency(subtotal)}</span>
      </div>
      <div class="summary-row">
        <span>Tax</span>
        <span>${formatCurrency(tax)}</span>
      </div>
      <div class="summary-row">
        <strong>Total</strong>
        <strong>${formatCurrency(total)}</strong>
      </div>
    `;
  }

  function renderBarChart(series, positiveLabel, negativeLabel, positiveClass, negativeClass) {
    const maxValue = Math.max(1, ...series.flatMap((item) => [item.positive, item.negative]));
    return `
      <div class="bar-chart">
        ${series.map((item) => `
          <div class="bar-chart__row">
            <div class="bar-chart__meta">
              <span>${escapeHtml(item.label)}</span>
              <span>${escapeHtml(positiveLabel)} ${formatCurrency(item.positive)} · ${escapeHtml(negativeLabel)} ${formatCurrency(item.negative)}</span>
            </div>
            <div class="bar-track">
              <div class="bar bar--${positiveClass}" style="width: ${item.positive > 0 ? Math.max(4, (item.positive / maxValue) * 100) : 0}%"></div>
            </div>
            <div class="bar-track">
              <div class="bar bar--${negativeClass}" style="width: ${item.negative > 0 ? Math.max(4, (item.negative / maxValue) * 100) : 0}%"></div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function renderAgingGrid(aging) {
    return `
      <div class="aging-grid">
        <div class="aging-card">
          <span class="eyebrow">Current</span>
          <strong>${formatCurrency(aging.current)}</strong>
        </div>
        <div class="aging-card">
          <span class="eyebrow">1-30 days</span>
          <strong>${formatCurrency(aging.d30)}</strong>
        </div>
        <div class="aging-card">
          <span class="eyebrow">31-60 days</span>
          <strong>${formatCurrency(aging.d60)}</strong>
        </div>
        <div class="aging-card">
          <span class="eyebrow">61+ days</span>
          <strong>${formatCurrency(aging.d90)}</strong>
        </div>
      </div>
    `;
  }

  function renderStatusBadge(status) {
    const normalized = {
      draft: "badge--draft",
      sent: "badge--sent",
      approved: "badge--approved",
      overdue: "badge--overdue",
      paid: "badge--paid",
      unreconciled: "badge--unreconciled",
      reconciled: "badge--reconciled"
    }[status] || "badge--draft";

    return `<span class="badge ${normalized}">${escapeHtml(status)}</span>`;
  }

  function renderInlineEmpty(message) {
    return `<div class="empty-state"><p>${escapeHtml(message)}</p></div>`;
  }

  function renderContactOptions(kind, selectedId) {
    return state.contacts
      .filter((contact) => kind === "customer"
        ? contact.type === "customer" || contact.type === "both"
        : contact.type === "supplier" || contact.type === "both")
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((contact) => `
        <option value="${escapeAttribute(contact.id)}" ${contact.id === selectedId ? "selected" : ""}>
          ${escapeHtml(contact.name)}
        </option>
      `)
      .join("");
  }

  function renderTaxCodeOptions(context, selectedCode) {
    const options = context === "invoice"
      ? [
          { value: "GST", label: TAX_CODES.GST.saleLabel },
          { value: "FRE", label: TAX_CODES.FRE.saleLabel },
          { value: "INP", label: TAX_CODES.INP.saleLabel },
          { value: "EXP", label: TAX_CODES.EXP.saleLabel }
        ]
      : [
          { value: "GST", label: TAX_CODES.GST.purchaseLabel },
          { value: "FRE", label: TAX_CODES.FRE.purchaseLabel },
          { value: "INP", label: TAX_CODES.INP.purchaseLabel }
        ];
    return renderOptions(options, selectedCode);
  }

  function renderOptions(options, selectedValue) {
    return options.map((option) => `
      <option value="${escapeAttribute(option.value)}" ${option.value === selectedValue ? "selected" : ""}>
        ${escapeHtml(option.label)}
      </option>
    `).join("");
  }

  function getDefaultInvoiceBranding() {
    return {
      layout: "aurora",
      fontPreset: "modern",
      primaryColor: "#0b2545",
      accentColor: "#16a1e2",
      surfaceColor: "#eef6ff",
      textColor: "#10283c",
      brandTagline: "Australian accounting and invoicing",
      closingLine: "Thanks for your business.",
      showLogo: true,
      logoDataUrl: "",
      invoiceIntro: "Thanks for your business. Please find your invoice below.",
      paymentInstructions: "Please pay by bank transfer using the invoice number as the payment reference.",
      terms: "Payment is due within the stated terms unless otherwise agreed in writing.",
      footerNote: "Questions about this invoice? Reply and we will help promptly.",
      emailSubject: "{{company_name}} invoice {{invoice_number}}",
      emailBody: "Hi {{contact_name}},\n\nPlease find invoice {{invoice_number}} for {{invoice_total}}, due {{due_date}}.\n\n{{payment_instructions}}\n\n{{closing_line}}\n{{company_name}}"
    };
  }

  function getInvoiceBranding() {
    const defaults = getDefaultInvoiceBranding();
    const current = state.company && state.company.invoiceBranding && typeof state.company.invoiceBranding === "object"
      ? state.company.invoiceBranding
      : {};
    return {
      ...defaults,
      ...current,
      primaryColor: normalizeColor(current.primaryColor, defaults.primaryColor),
      accentColor: normalizeColor(current.accentColor, defaults.accentColor),
      surfaceColor: normalizeColor(current.surfaceColor, defaults.surfaceColor),
      textColor: normalizeColor(current.textColor, defaults.textColor),
      emailSubject: current.emailSubject || defaults.emailSubject,
      emailBody: current.emailBody || defaults.emailBody
    };
  }

  function getBrandLogoPreviewSrc() {
    return getInvoiceBranding().logoDataUrl || state.company.logoDataUrl || APP_LOGO_PATH;
  }

  function getCompanyInitials(name) {
    const words = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) {
      return "CO";
    }
    return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  }

  function getInvoiceById(id) {
    return state.invoices.find((invoice) => invoice.id === id);
  }

  function getInvoicePreviewDocument() {
    if (state.invoices.length) {
      return state.invoices.slice().sort(sortByDateDesc)[0];
    }
    return {
      id: "invoice-preview-sample",
      number: nextDocumentNumber("INV", state.invoices),
      contactId: state.contacts.find((contact) => contact.type !== "supplier")?.id || "",
      date: todayISO(),
      dueDate: addDaysISO(todayISO(), 14),
      status: "sent",
      reference: "Project milestone",
      note: "Thank you for the opportunity to support your business.",
      items: [
        {
          id: makeId("line"),
          description: "Monthly advisory retainer",
          quantity: 1,
          rate: 1200,
          taxRate: getTaxRateForCode(state.company.defaultSalesTaxCode || "GST"),
          taxCode: state.company.gstRegistered ? (state.company.defaultSalesTaxCode || "GST") : "FRE",
          accountId: state.accounts.find((account) => account.type === "revenue")?.id || ""
        },
        {
          id: makeId("line"),
          description: "Cash-flow reporting pack",
          quantity: 1,
          rate: 380,
          taxRate: getTaxRateForCode(state.company.defaultSalesTaxCode || "GST"),
          taxCode: state.company.gstRegistered ? (state.company.defaultSalesTaxCode || "GST") : "FRE",
          accountId: state.accounts.find((account) => account.type === "revenue")?.id || ""
        }
      ],
      payments: [],
      communications: []
    };
  }

  function getInvoiceExportFormats() {
    return [
      { value: "pdf", label: "PDF" },
      { value: "html", label: "HTML" },
      { value: "doc", label: "Word" },
      { value: "txt", label: "Plain text" }
    ];
  }

  function getInvoiceHeading(invoice) {
    return state.company.gstRegistered && getDocumentTax(invoice) > 0.009 ? "Tax Invoice" : "Invoice";
  }

  function getAddressLines(record) {
    const lines = [];
    if (record.address1) {
      lines.push(record.address1);
    }
    if (record.address2) {
      lines.push(record.address2);
    }
    const locality = [record.city, record.region, record.postcode].filter(Boolean).join(" ");
    if (locality) {
      lines.push(locality);
    }
    if (record.country) {
      lines.push(record.country);
    }
    return lines;
  }

  function formatContactAddress(record) {
    return getAddressLines(record || {}).join(", ");
  }

  function getInvoiceViewModel(invoice) {
    const contact = state.contacts.find((item) => item.id === invoice.contactId) || {};
    const branding = getInvoiceBranding();
    const subtotal = getDocumentSubtotal(invoice);
    const tax = getDocumentTax(invoice);
    const total = getDocumentTotal(invoice);
    const paid = getDocumentPaid(invoice);
    const balance = getDocumentBalance(invoice);
    const items = (invoice.items || []).map((item) => ({
      ...item,
      quantity: Number(item.quantity || 0),
      rate: roundMoney(Number(item.rate || 0)),
      accountName: getAccountName(item.accountId),
      taxLabel: getTaxCode(item.taxCode || "FRE").label,
      net: getLineNet(item),
      tax: getLineTax(item),
      gross: getLineGross(item)
    }));
    return {
      invoice,
      contact,
      branding,
      heading: getInvoiceHeading(invoice),
      status: getInvoiceStatus(invoice),
      subtotal,
      tax,
      total,
      paid,
      balance,
      items,
      companyAddressLines: getAddressLines(state.company),
      contactAddressLines: getAddressLines(contact),
      companyEmail: state.company.email || "",
      companyPhone: state.company.phone || "",
      companyWebsite: state.company.website || ""
    };
  }

  function getInvoiceTemplateTokens(invoice) {
    const view = getInvoiceViewModel(invoice);
    return {
      company_name: state.company.name || APP_NAME,
      contact_name: view.contact.name || "there",
      invoice_number: invoice.number,
      invoice_total: formatCurrency(view.total),
      amount_due: formatCurrency(view.balance),
      due_date: formatDate(invoice.dueDate),
      issue_date: formatDate(invoice.date),
      payment_instructions: view.branding.paymentInstructions,
      closing_line: view.branding.closingLine,
      company_email: state.company.email || "",
      company_phone: state.company.phone || "",
      abn: state.company.abn || ""
    };
  }

  function interpolateTemplate(template, tokens) {
    return String(template || "").replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key) => {
      const normalizedKey = String(key || "").toLowerCase();
      return tokens[normalizedKey] != null ? String(tokens[normalizedKey]) : "";
    });
  }

  function getInvoiceEmailDraft(invoice, overrides) {
    const contact = state.contacts.find((item) => item.id === invoice.contactId) || {};
    const branding = getInvoiceBranding();
    const tokens = getInvoiceTemplateTokens(invoice);
    return {
      invoiceId: invoice.id,
      to: overrides && typeof overrides.to === "string" ? overrides.to : (contact.email || ""),
      cc: overrides && typeof overrides.cc === "string" ? overrides.cc : "",
      format: overrides && typeof overrides.format === "string" ? overrides.format : "pdf",
      subject: interpolateTemplate(branding.emailSubject, tokens),
      message: interpolateTemplate(branding.emailBody, tokens)
    };
  }

  function normalizeColor(value, fallback) {
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value || "").trim())
      ? String(value).trim()
      : fallback;
  }

  function getRouteFromHash() {
    const route = window.location.hash.replace("#", "");
    return NAV_ITEMS.some((item) => item.id === route) ? route : "dashboard";
  }

  function buildInvoiceStyleVars(branding) {
    return [
      `--invoice-primary:${branding.primaryColor}`,
      `--invoice-accent:${branding.accentColor}`,
      `--invoice-surface:${branding.surfaceColor}`,
      `--invoice-text:${branding.textColor}`
    ].join(";");
  }

  function renderInvoiceDocument(invoice, options) {
    const view = getInvoiceViewModel(invoice);
    const logoSrc = options && Object.prototype.hasOwnProperty.call(options, "logoSrc")
      ? options.logoSrc
      : getBrandLogoPreviewSrc();
    const compactClass = options && options.compact ? " invoice-paper--compact" : "";
    const branding = view.branding;
    const showRecipientAbn = getDocumentTotal(invoice) >= 1000 && view.contact.abn;
    return `
      <article
        class="invoice-paper invoice-paper--${escapeAttribute(branding.layout)} invoice-paper--font-${escapeAttribute(branding.fontPreset)}${compactClass}"
        style="${escapeAttribute(buildInvoiceStyleVars(branding))}"
      >
        <header class="invoice-paper__hero">
          <div class="invoice-paper__brand">
            ${branding.showLogo && logoSrc ? `
              <div class="invoice-paper__logo">
                <img src="${logoSrc}" alt="${APP_NAME} logo">
              </div>
            ` : ""}
            <div class="stack-tight">
              <span class="invoice-paper__kicker">${escapeHtml(branding.brandTagline)}</span>
              <h3>${escapeHtml(state.company.name || APP_NAME)}</h3>
              ${state.company.abn ? `<p>ABN ${escapeHtml(state.company.abn)}</p>` : ""}
            </div>
          </div>
          <div class="invoice-paper__title">
            <span class="invoice-paper__label">${escapeHtml(view.heading)}</span>
            <strong>${escapeHtml(invoice.number)}</strong>
            <span class="invoice-paper__status">${escapeHtml(view.status)}</span>
          </div>
        </header>
        <section class="invoice-paper__summary">
          <div class="invoice-paper__meta">
            <div class="invoice-paper__meta-group">
              <span>Issue date</span>
              <strong>${formatDate(invoice.date)}</strong>
            </div>
            <div class="invoice-paper__meta-group">
              <span>Due date</span>
              <strong>${formatDate(invoice.dueDate)}</strong>
            </div>
            <div class="invoice-paper__meta-group">
              <span>Reference</span>
              <strong>${escapeHtml(invoice.reference || "None")}</strong>
            </div>
          </div>
          <div class="invoice-paper__addresses">
            <div class="invoice-paper__card">
              <span class="invoice-paper__section-label">From</span>
              <strong>${escapeHtml(state.company.name || APP_NAME)}</strong>
              ${view.companyAddressLines.length ? `<p>${view.companyAddressLines.map(escapeHtml).join("<br>")}</p>` : ""}
              ${view.companyEmail ? `<p>${escapeHtml(view.companyEmail)}</p>` : ""}
              ${view.companyPhone ? `<p>${escapeHtml(view.companyPhone)}</p>` : ""}
              ${view.companyWebsite ? `<p>${escapeHtml(view.companyWebsite)}</p>` : ""}
            </div>
            <div class="invoice-paper__card">
              <span class="invoice-paper__section-label">Bill to</span>
              <strong>${escapeHtml(view.contact.name || "Customer")}</strong>
              ${view.contactAddressLines.length ? `<p>${view.contactAddressLines.map(escapeHtml).join("<br>")}</p>` : ""}
              ${view.contact.email ? `<p>${escapeHtml(view.contact.email)}</p>` : ""}
              ${view.contact.phone ? `<p>${escapeHtml(view.contact.phone)}</p>` : ""}
              ${showRecipientAbn ? `<p>ABN ${escapeHtml(view.contact.abn)}</p>` : ""}
            </div>
          </div>
          <div class="invoice-paper__intro">
            <p>${escapeHtml(branding.invoiceIntro)}</p>
            ${invoice.note ? `<p>${escapeHtml(invoice.note)}</p>` : ""}
          </div>
        </section>
        <section class="invoice-paper__table-wrap">
          <table class="invoice-paper__table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Qty</th>
                <th>Rate</th>
                <th>Tax code</th>
                <th>Tax</th>
                <th>Line total</th>
              </tr>
            </thead>
            <tbody>
              ${view.items.map((item) => `
                <tr>
                  <td>
                    <strong>${escapeHtml(item.description)}</strong>
                    <div>${escapeHtml(item.accountName || "")}</div>
                  </td>
                  <td>${escapeHtml(String(item.quantity))}</td>
                  <td>${formatCurrency(item.rate)}</td>
                  <td>${escapeHtml(item.taxLabel)}</td>
                  <td>${formatCurrency(item.tax)}</td>
                  <td>${formatCurrency(item.gross)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </section>
        <section class="invoice-paper__footer-grid">
          <div class="invoice-paper__notes">
            <div class="invoice-paper__card">
              <span class="invoice-paper__section-label">Payment instructions</span>
              <p>${escapeHtml(branding.paymentInstructions)}</p>
            </div>
            <div class="invoice-paper__card">
              <span class="invoice-paper__section-label">Terms</span>
              <p>${escapeHtml(branding.terms)}</p>
            </div>
            <div class="invoice-paper__card">
              <span class="invoice-paper__section-label">${state.company.gstRegistered && view.tax > 0.009 ? "GST note" : "Invoice note"}</span>
              <p>${escapeHtml(state.company.gstRegistered && view.tax > 0.009
                ? "This document is issued as an Australian tax invoice. GST amounts are shown in the totals."
                : "This document is issued as an invoice. If no GST is shown, it should not be treated as a tax invoice.")}</p>
            </div>
          </div>
          <div class="invoice-paper__totals">
            <div class="invoice-paper__total-row">
              <span>Subtotal</span>
              <strong>${formatCurrency(view.subtotal)}</strong>
            </div>
            <div class="invoice-paper__total-row">
              <span>${state.company.gstRegistered ? "GST" : "Tax"}</span>
              <strong>${formatCurrency(view.tax)}</strong>
            </div>
            <div class="invoice-paper__total-row">
              <span>Total</span>
              <strong>${formatCurrency(view.total)}</strong>
            </div>
            <div class="invoice-paper__total-row">
              <span>Paid</span>
              <strong>${formatCurrency(view.paid)}</strong>
            </div>
            <div class="invoice-paper__total-row invoice-paper__total-row--balance">
              <span>Balance due</span>
              <strong>${formatCurrency(view.balance)}</strong>
            </div>
            <p class="invoice-paper__closing">${escapeHtml(branding.closingLine)}</p>
          </div>
        </section>
        <footer class="invoice-paper__footer">
          <p>${escapeHtml(branding.footerNote)}</p>
        </footer>
      </article>
    `;
  }

  function getInvoiceDocumentCss() {
    return `
      :root {
        color-scheme: light;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        padding: 32px;
        background: #edf3f7;
        color: #10283c;
        font-family: "Avenir Next", "Segoe UI", sans-serif;
      }
      .invoice-paper {
        max-width: 960px;
        margin: 0 auto;
        overflow: hidden;
        border-radius: 28px;
        background: #fff;
        color: var(--invoice-text);
        box-shadow: 0 26px 80px rgba(16, 40, 60, 0.16);
      }
      .invoice-paper--font-classic {
        font-family: "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif;
      }
      .invoice-paper--font-technical {
        font-family: "SFMono-Regular", "Menlo", "Consolas", monospace;
      }
      .invoice-paper__hero {
        display: flex;
        justify-content: space-between;
        gap: 24px;
        padding: 32px;
        background: linear-gradient(135deg, var(--invoice-primary), var(--invoice-accent));
        color: #fff;
      }
      .invoice-paper__brand {
        display: flex;
        gap: 18px;
        align-items: center;
      }
      .invoice-paper__logo {
        width: 112px;
        min-width: 112px;
        padding: 10px;
        border-radius: 20px;
        background: rgba(6, 18, 28, 0.35);
      }
      .invoice-paper__logo img {
        display: block;
        width: 100%;
        height: auto;
      }
      .invoice-paper__title {
        text-align: right;
      }
      .invoice-paper__label,
      .invoice-paper__kicker,
      .invoice-paper__section-label {
        display: block;
        margin-bottom: 8px;
        text-transform: uppercase;
        letter-spacing: 0.18em;
        font-size: 11px;
        opacity: 0.82;
      }
      .invoice-paper__title strong {
        display: block;
        font-size: 34px;
        line-height: 1.05;
      }
      .invoice-paper__status {
        display: inline-block;
        margin-top: 12px;
        padding: 8px 12px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.16);
      }
      .invoice-paper__summary,
      .invoice-paper__table-wrap,
      .invoice-paper__footer-grid,
      .invoice-paper__footer {
        padding: 28px 32px;
      }
      .invoice-paper__meta,
      .invoice-paper__addresses,
      .invoice-paper__footer-grid {
        display: grid;
        gap: 18px;
      }
      .invoice-paper__meta {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .invoice-paper__addresses,
      .invoice-paper__footer-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .invoice-paper__meta-group,
      .invoice-paper__card,
      .invoice-paper__totals {
        padding: 18px;
        border-radius: 18px;
        background: var(--invoice-surface);
      }
      .invoice-paper__meta-group span,
      .invoice-paper__card p,
      .invoice-paper__card div,
      .invoice-paper__table td div,
      .invoice-paper__closing,
      .invoice-paper__footer p {
        color: rgba(16, 40, 60, 0.72);
      }
      .invoice-paper__table {
        width: 100%;
        border-collapse: collapse;
      }
      .invoice-paper__table th,
      .invoice-paper__table td {
        padding: 14px 12px;
        text-align: left;
        border-bottom: 1px solid rgba(16, 40, 60, 0.1);
      }
      .invoice-paper__table thead {
        background: rgba(16, 40, 60, 0.04);
      }
      .invoice-paper__total-row {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 0;
        border-bottom: 1px solid rgba(16, 40, 60, 0.1);
      }
      .invoice-paper__total-row--balance {
        font-size: 1.1rem;
      }
      .invoice-paper__footer {
        border-top: 1px solid rgba(16, 40, 60, 0.08);
      }
      @media print {
        body {
          background: #fff;
          padding: 0;
        }
        .invoice-paper {
          box-shadow: none;
        }
      }
      @page {
        margin: 18mm;
      }
    `;
  }

  function sanitizeFilename(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "document";
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function buildInvoicePlainText(invoice) {
    const view = getInvoiceViewModel(invoice);
    return [
      `${view.heading} ${invoice.number}`,
      `${state.company.name || APP_NAME}`,
      state.company.abn ? `ABN ${state.company.abn}` : "",
      formatContactAddress(state.company),
      "",
      `Bill to: ${view.contact.name || "Customer"}`,
      formatContactAddress(view.contact),
      view.contact.email || "",
      "",
      `Issue date: ${formatDate(invoice.date)}`,
      `Due date: ${formatDate(invoice.dueDate)}`,
      `Reference: ${invoice.reference || "None"}`,
      "",
      ...view.items.map((item) => `${item.description} | Qty ${item.quantity} | Rate ${formatCurrency(item.rate)} | Tax ${item.taxLabel} | Line total ${formatCurrency(item.gross)}`),
      "",
      `Subtotal: ${formatCurrency(view.subtotal)}`,
      `${state.company.gstRegistered ? "GST" : "Tax"}: ${formatCurrency(view.tax)}`,
      `Total: ${formatCurrency(view.total)}`,
      `Paid: ${formatCurrency(view.paid)}`,
      `Balance due: ${formatCurrency(view.balance)}`,
      "",
      `Payment instructions: ${view.branding.paymentInstructions}`,
      `Terms: ${view.branding.terms}`,
      "",
      view.branding.footerNote
    ].filter(Boolean).join("\n");
  }

  async function buildInvoiceHtmlDocument(invoice) {
    const embeddedLogo = await getEmbeddedBrandLogoDataUrl();
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(invoice.number)} · ${escapeHtml(state.company.name || APP_NAME)}</title>
  <style>${getInvoiceDocumentCss()}</style>
</head>
<body>
  ${renderInvoiceDocument(invoice, { logoSrc: embeddedLogo || getBrandLogoPreviewSrc() })}
</body>
</html>`;
  }

  async function createInvoiceAttachment(invoice, format) {
    const baseName = sanitizeFilename(`${state.company.name || APP_NAME}-${invoice.number}`);
    if (format === "html") {
      return {
        blob: new Blob([await buildInvoiceHtmlDocument(invoice)], { type: "text/html;charset=utf-8" }),
        fileName: `${baseName}.html`,
        mimeType: "text/html"
      };
    }
    if (format === "doc") {
      return {
        blob: new Blob([await buildInvoiceHtmlDocument(invoice)], { type: "application/msword" }),
        fileName: `${baseName}.doc`,
        mimeType: "application/msword"
      };
    }
    if (format === "txt") {
      return {
        blob: new Blob([buildInvoicePlainText(invoice)], { type: "text/plain;charset=utf-8" }),
        fileName: `${baseName}.txt`,
        mimeType: "text/plain"
      };
    }
    return {
      blob: await buildInvoicePdfBlob(invoice),
      fileName: `${baseName}.pdf`,
      mimeType: "application/pdf"
    };
  }

  async function downloadInvoiceFile(invoiceId, format) {
    const invoice = getInvoiceById(invoiceId) || getInvoicePreviewDocument();
    const attachment = await createInvoiceAttachment(invoice, format || "pdf");
    downloadBlob(attachment.blob, attachment.fileName);
    showToast(`${attachment.fileName} downloaded.`);
  }

  async function buildInvoicePdfBlob(invoice) {
    const jsPdfNamespace = window.jspdf || {};
    const JsPdfClass = jsPdfNamespace.jsPDF;
    if (!JsPdfClass) {
      throw new Error("PDF engine unavailable.");
    }

    const view = getInvoiceViewModel(invoice);
    const branding = view.branding;
    const doc = new JsPdfClass({ unit: "pt", format: "a4" });
    if (typeof doc.autoTable !== "function") {
      throw new Error("PDF table engine unavailable.");
    }

    const pageWidth = doc.internal.pageSize.getWidth();
    const primary = hexToRgb(branding.primaryColor);
    const accent = hexToRgb(branding.accentColor);
    const surface = hexToRgb(branding.surfaceColor);
    const text = hexToRgb(branding.textColor);
    const logoDataUrl = await getEmbeddedBrandLogoDataUrl();

    doc.setFillColor(primary.r, primary.g, primary.b);
    doc.rect(0, 0, pageWidth, 132, "F");

    if (branding.showLogo && logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, "PNG", 40, 28, 124, 56);
      } catch (error) {
        // Keep PDF generation resilient if the image cannot be embedded.
      }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.text(branding.brandTagline.toUpperCase(), 40, 108);
    doc.setFontSize(30);
    doc.text(view.heading, 360, 48, { align: "right" });
    doc.setFontSize(20);
    doc.text(invoice.number, 555, 76, { align: "right" });
    doc.setFontSize(11);
    doc.text(`Status: ${view.status}`, 555, 102, { align: "right" });

    doc.setTextColor(text.r, text.g, text.b);
    doc.setFontSize(11);
    doc.text(state.company.name || APP_NAME, 40, 170);
    let cursorY = 188;
    getAddressLines(state.company).forEach((line) => {
      doc.text(line, 40, cursorY);
      cursorY += 15;
    });
    if (state.company.abn) {
      doc.text(`ABN ${state.company.abn}`, 40, cursorY);
      cursorY += 15;
    }
    if (state.company.email) {
      doc.text(state.company.email, 40, cursorY);
      cursorY += 15;
    }
    if (state.company.phone) {
      doc.text(state.company.phone, 40, cursorY);
      cursorY += 15;
    }
    if (state.company.website) {
      doc.text(state.company.website, 40, cursorY);
    }

    doc.setFontSize(10);
    doc.setTextColor(accent.r, accent.g, accent.b);
    doc.text("BILL TO", 320, 170);
    doc.setTextColor(text.r, text.g, text.b);
    doc.setFontSize(11);
    doc.text(view.contact.name || "Customer", 320, 188);
    cursorY = 206;
    getAddressLines(view.contact).forEach((line) => {
      doc.text(line, 320, cursorY);
      cursorY += 15;
    });
    if (view.contact.email) {
      doc.text(view.contact.email, 320, cursorY);
      cursorY += 15;
    }
    if (view.contact.phone) {
      doc.text(view.contact.phone, 320, cursorY);
      cursorY += 15;
    }
    if (view.contact.abn && getDocumentTotal(invoice) >= 1000) {
      doc.text(`ABN ${view.contact.abn}`, 320, cursorY);
    }

    doc.setFontSize(10);
    doc.text(`Issue date: ${formatDate(invoice.date)}`, 40, 276);
    doc.text(`Due date: ${formatDate(invoice.dueDate)}`, 180, 276);
    doc.text(`Reference: ${invoice.reference || "None"}`, 320, 276);

    doc.autoTable({
      startY: 300,
      head: [["Description", "Qty", "Rate", "Tax code", "Tax", "Line total"]],
      body: view.items.map((item) => [
        item.description,
        String(item.quantity),
        formatCurrency(item.rate),
        item.taxLabel,
        formatCurrency(item.tax),
        formatCurrency(item.gross)
      ]),
      margin: { left: 40, right: 40 },
      styles: {
        fontSize: 9,
        cellPadding: 8,
        textColor: [text.r, text.g, text.b],
        lineColor: [221, 231, 238]
      },
      headStyles: {
        fillColor: [accent.r, accent.g, accent.b],
        textColor: [255, 255, 255]
      },
      alternateRowStyles: {
        fillColor: [surface.r, surface.g, surface.b]
      }
    });

    const tableY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 24 : 420;
    doc.setFillColor(surface.r, surface.g, surface.b);
    doc.roundedRect(340, tableY, 215, 136, 14, 14, "F");
    doc.setFontSize(11);
    doc.text("Subtotal", 360, tableY + 28);
    doc.text(formatCurrency(view.subtotal), 535, tableY + 28, { align: "right" });
    doc.text(state.company.gstRegistered ? "GST" : "Tax", 360, tableY + 52);
    doc.text(formatCurrency(view.tax), 535, tableY + 52, { align: "right" });
    doc.text("Paid", 360, tableY + 76);
    doc.text(formatCurrency(view.paid), 535, tableY + 76, { align: "right" });
    doc.setFontSize(13);
    doc.text("Balance due", 360, tableY + 108);
    doc.text(formatCurrency(view.balance), 535, tableY + 108, { align: "right" });

    const notes = [
      `Payment instructions: ${branding.paymentInstructions}`,
      `Terms: ${branding.terms}`,
      state.company.gstRegistered && view.tax > 0.009
        ? "This document is issued as an Australian tax invoice."
        : "This document is issued as an invoice and should not be treated as a tax invoice when no GST is shown.",
      branding.footerNote
    ];

    let notesY = tableY;
    doc.setFontSize(10);
    notes.forEach((note, index) => {
      const lines = doc.splitTextToSize(note, 250);
      if (index === 0) {
        doc.setTextColor(accent.r, accent.g, accent.b);
        doc.text("Notes", 40, notesY);
        doc.setTextColor(text.r, text.g, text.b);
        notesY += 18;
      }
      doc.text(lines, 40, notesY);
      notesY += (lines.length * 13) + 12;
    });

    return doc.output("blob");
  }

  function hexToRgb(value) {
    const normalized = String(value || "").replace("#", "");
    const expanded = normalized.length === 3
      ? normalized.split("").map((char) => char + char).join("")
      : normalized;
    const int = parseInt(expanded, 16);
    return {
      r: (int >> 16) & 255,
      g: (int >> 8) & 255,
      b: int & 255
    };
  }

  async function importBrandLogo(file) {
    if (!file) {
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    state.company = {
      ...state.company,
      invoiceBranding: {
        ...getInvoiceBranding(),
        logoDataUrl: dataUrl
      }
    };
    saveState();
    showToast("Custom invoice logo uploaded.");
    render();
  }

  async function importCompanyLogo(file) {
    if (!file) {
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    state.company = {
      ...state.company,
      logoDataUrl: dataUrl
    };
    saveState();
    showToast("Company logo uploaded.");
    render();
  }

  async function getEmbeddedBrandLogoDataUrl() {
    const branding = getInvoiceBranding();
    if (branding.logoDataUrl) {
      return branding.logoDataUrl;
    }
    if (state.company.logoDataUrl) {
      return state.company.logoDataUrl;
    }

    const existingLogo = document.querySelector(".brand-logo");
    if (existingLogo && !existingLogo.complete) {
      try {
        await waitForImageLoad(existingLogo);
        return imageElementToDataUrl(existingLogo);
      } catch (error) {
        // Fall through to the fetch path.
      }
    }
    if (existingLogo && existingLogo.complete) {
      try {
        return imageElementToDataUrl(existingLogo);
      } catch (error) {
        // Fall back to fetching the file if drawing from the DOM image fails.
      }
    }

    if (!appLogoDataUrlPromise) {
      appLogoDataUrlPromise = fetch(APP_LOGO_PATH)
        .then((response) => {
          if (!response.ok) {
            throw new Error("Logo fetch failed");
          }
          return response.blob();
        })
        .then((blob) => readBlobAsDataUrl(blob))
        .catch(() => null);
    }

    return appLogoDataUrlPromise;
  }

  function imageElementToDataUrl(image) {
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth || image.width || 512;
    canvas.height = image.naturalHeight || image.height || 512;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  }

  function readBlobAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("Unable to read blob"));
      reader.readAsDataURL(blob);
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("Unable to read file"));
      reader.readAsDataURL(file);
    });
  }

  function waitForImageLoad(image) {
    return new Promise((resolve, reject) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => reject(new Error("Image failed to load")), { once: true });
    });
  }

  function getInvoiceSendDraftFromForm(form) {
    const data = new FormData(form);
    const invoice = getInvoiceById(String(data.get("invoiceId") || "")) || getInvoicePreviewDocument();
    const draft = {
      invoice,
      to: String(data.get("to") || "").trim(),
      cc: String(data.get("cc") || "").trim(),
      subject: String(data.get("subject") || "").trim(),
      message: String(data.get("message") || "").trim(),
      format: String(data.get("format") || "pdf")
    };
    if (ui.modal && ui.modal.type === "invoiceSend") {
      ui.modal = {
        ...ui.modal,
        draft: {
          to: draft.to,
          cc: draft.cc,
          subject: draft.subject,
          message: draft.message,
          format: draft.format
        }
      };
    }
    return draft;
  }

  async function downloadInvoiceEmailDraft(form) {
    const draft = getInvoiceSendDraftFromForm(form);
    const attachment = await createInvoiceAttachment(draft.invoice, draft.format);
    const eml = await buildInvoiceEmailDraft(draft, attachment);
    const fileName = `${sanitizeFilename(draft.invoice.number)}-draft.eml`;
    downloadBlob(new Blob([eml], { type: "message/rfc822" }), fileName);
    logInvoiceCommunication(draft.invoice.id, {
      channel: "email draft",
      to: draft.to,
      subject: draft.subject,
      format: draft.format
    });
    showToast("Email draft downloaded.");
  }

  async function openInvoiceMailDraft(form) {
    const draft = getInvoiceSendDraftFromForm(form);
    const attachment = await createInvoiceAttachment(draft.invoice, draft.format);
    downloadBlob(attachment.blob, attachment.fileName);
    const mailto = buildMailtoLink(draft);
    logInvoiceCommunication(draft.invoice.id, {
      channel: "mail app",
      to: draft.to,
      subject: draft.subject,
      format: draft.format
    });
    window.location.href = mailto;
    showToast("Attachment downloaded and mail app opened.");
  }

  async function shareInvoiceFromForm(form) {
    const draft = getInvoiceSendDraftFromForm(form);
    const attachment = await createInvoiceAttachment(draft.invoice, draft.format);
    const file = new File([attachment.blob], attachment.fileName, { type: attachment.mimeType });
    if (!navigator.share || (navigator.canShare && !navigator.canShare({ files: [file] }))) {
      showToast("File sharing is not supported in this browser.");
      return;
    }
    await navigator.share({
      title: draft.subject,
      text: draft.message,
      files: [file]
    });
    logInvoiceCommunication(draft.invoice.id, {
      channel: "share sheet",
      to: draft.to,
      subject: draft.subject,
      format: draft.format
    });
    showToast("Invoice shared.");
  }

  async function copyInvoiceSendMessage(form) {
    const draft = getInvoiceSendDraftFromForm(form);
    const text = `${draft.subject}\n\n${draft.message}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast("Email copy copied.");
      return;
    }
    const helper = document.createElement("textarea");
    helper.value = text;
    document.body.appendChild(helper);
    helper.select();
    document.execCommand("copy");
    helper.remove();
    showToast("Email copy copied.");
  }

  async function buildInvoiceEmailDraft(draft, attachment) {
    const attachmentBase64 = wrapBase64(await blobToBase64(attachment.blob));
    const boundary = `avera-${Date.now()}`;
    const lines = [
      `To: ${sanitizeEmailHeader(draft.to)}`,
      draft.cc ? `Cc: ${sanitizeEmailHeader(draft.cc)}` : "",
      `Subject: ${sanitizeEmailHeader(draft.subject)}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      draft.message,
      "",
      `--${boundary}`,
      `Content-Type: ${attachment.mimeType}; name="${attachment.fileName}"`,
      `Content-Disposition: attachment; filename="${attachment.fileName}"`,
      "Content-Transfer-Encoding: base64",
      "",
      attachmentBase64,
      `--${boundary}--`,
      ""
    ];
    return lines.join("\r\n");
  }

  function buildMailtoLink(draft) {
    const params = new URLSearchParams();
    if (draft.cc) {
      params.set("cc", draft.cc);
    }
    if (draft.subject) {
      params.set("subject", draft.subject);
    }
    if (draft.message) {
      params.set("body", draft.message);
    }
    return `mailto:${encodeURIComponent(draft.to)}?${params.toString()}`;
  }

  function logInvoiceCommunication(invoiceId, entry) {
    const invoice = getInvoiceById(invoiceId);
    if (!invoice) {
      return;
    }
    invoice.communications = Array.isArray(invoice.communications) ? invoice.communications : [];
    invoice.communications.unshift({
      id: makeId("delivery"),
      date: todayISO(),
      channel: entry.channel,
      to: entry.to || "",
      subject: entry.subject || "",
      format: entry.format || "pdf"
    });
    if (invoice.status === "draft") {
      invoice.status = "sent";
    }
    saveState();
    render();
  }

  function sanitizeEmailHeader(value) {
    return String(value || "").replace(/[\r\n]+/g, " ").trim();
  }

  async function blobToBase64(blob) {
    const dataUrl = await readBlobAsDataUrl(blob);
    return dataUrl.split(",")[1] || "";
  }

  function wrapBase64(value) {
    return String(value || "").replace(/(.{76})/g, "$1\r\n");
  }

  function getDocumentSubtotal(document) {
    return roundMoney((document.items || []).reduce((sum, item) => sum + getLineNet(item), 0));
  }

  function getDocumentTax(document) {
    return roundMoney((document.items || []).reduce((sum, item) => sum + getLineTax(item), 0));
  }

  function getDocumentTotal(document) {
    return roundMoney(getDocumentSubtotal(document) + getDocumentTax(document));
  }

  function getDocumentPaid(document) {
    return roundMoney((document.payments || []).reduce((sum, payment) => sum + Number(payment.amount || 0), 0));
  }

  function getDocumentBalance(document) {
    return roundMoney(Math.max(0, getDocumentTotal(document) - getDocumentPaid(document)));
  }

  function getInvoiceStatus(invoice) {
    if (getDocumentBalance(invoice) <= 0.009) {
      return "paid";
    }
    if (invoice.status === "draft") {
      return "draft";
    }
    return isPastDue(invoice.dueDate) ? "overdue" : "sent";
  }

  function getBillStatus(bill) {
    if (getDocumentBalance(bill) <= 0.009) {
      return "paid";
    }
    if (bill.status === "draft") {
      return "draft";
    }
    return isPastDue(bill.dueDate) ? "overdue" : "approved";
  }

  function getLineNet(item) {
    return roundMoney(Number(item.quantity || 0) * Number(item.rate || 0));
  }

  function getLineGross(item) {
    return roundMoney(getLineNet(item) + getLineTax(item));
  }

  function getLineTax(item) {
    return roundMoney(getLineNet(item) * (getTaxRateForCode(item.taxCode || "FRE") / 100));
  }

  function getBankTransactionTax(tx) {
    return (tx.taxCode || "FRE") === "GST" ? roundMoney(tx.amount / 11) : 0;
  }

  function getOpenReceivables() {
    return roundMoney(state.invoices
      .filter(isPostedInvoice)
      .reduce((sum, invoice) => sum + getDocumentBalance(invoice), 0));
  }

  function getOpenPayables() {
    return roundMoney(state.bills
      .filter(isPostedBill)
      .reduce((sum, bill) => sum + getDocumentBalance(bill), 0));
  }

  function getContactInvoiceBalance(contactId) {
    return roundMoney(state.invoices
      .filter(isPostedInvoice)
      .filter((invoice) => invoice.contactId === contactId)
      .reduce((sum, invoice) => sum + getDocumentBalance(invoice), 0));
  }

  function getContactBillBalance(contactId) {
    return roundMoney(state.bills
      .filter(isPostedBill)
      .filter((bill) => bill.contactId === contactId)
      .reduce((sum, bill) => sum + getDocumentBalance(bill), 0));
  }

  function getBankAccounts() {
    return state.accounts.filter((account) => account.isBank);
  }

  function getAccountBalance(account) {
    const base = roundMoney(Number(account.openingBalance || 0));

    if (account.isBank) {
      const movement = state.bankTransactions
        .filter((tx) => tx.accountId === account.id)
        .reduce((sum, tx) => sum + (tx.type === "money_in" ? tx.amount : -tx.amount), 0);
      return roundMoney(base + movement);
    }

    if (account.role === "accountsReceivable") {
      return roundMoney(base + getOpenReceivables());
    }

    if (account.role === "accountsPayable") {
      return roundMoney(base + getOpenPayables());
    }

    if (account.type === "revenue") {
      const fromInvoices = state.invoices
        .filter(isPostedInvoice)
        .reduce((sum, invoice) => sum + invoice.items
        .filter((item) => item.accountId === account.id)
        .reduce((lineSum, item) => lineSum + getLineNet(item), 0), 0);
      const fromBank = state.bankTransactions
        .filter((tx) => tx.categoryAccountId === account.id && tx.type === "money_in" && !tx.linkedType)
        .reduce((sum, tx) => sum + tx.amount, 0);
      return roundMoney(base + fromInvoices + fromBank);
    }

    if (account.type === "expense") {
      const fromBills = state.bills
        .filter(isPostedBill)
        .reduce((sum, bill) => sum + bill.items
        .filter((item) => item.accountId === account.id)
        .reduce((lineSum, item) => lineSum + getLineNet(item), 0), 0);
      const fromBank = state.bankTransactions
        .filter((tx) => tx.categoryAccountId === account.id && tx.type === "money_out" && !tx.linkedType)
        .reduce((sum, tx) => sum + tx.amount, 0);
      return roundMoney(base + fromBills + fromBank);
    }

    if (account.type === "asset") {
      const fromBills = state.bills
        .filter(isPostedBill)
        .reduce((sum, bill) => sum + bill.items
          .filter((item) => item.accountId === account.id)
          .reduce((lineSum, item) => lineSum + getLineNet(item), 0), 0);
      const fromBank = state.bankTransactions
        .filter((tx) => tx.categoryAccountId === account.id && !tx.linkedType)
        .reduce((sum, tx) => sum + (tx.type === "money_out" ? tx.amount : -tx.amount), 0);
      return roundMoney(base + fromBills + fromBank);
    }

    return base;
  }

  function getTotalCash() {
    return roundMoney(getBankAccounts().reduce((sum, account) => sum + getAccountBalance(account), 0));
  }

  function getRevenueTotal() {
    const invoiceRevenue = state.invoices
      .filter(isPostedInvoice)
      .reduce((sum, invoice) => sum + invoice.items
        .filter((item) => getAccountById(item.accountId)?.type === "revenue")
        .reduce((lineSum, item) => lineSum + getLineNet(item), 0), 0);
    const categorizedCashRevenue = state.bankTransactions
      .filter((tx) => tx.type === "money_in" && getAccountById(tx.categoryAccountId)?.type === "revenue" && !tx.linkedType)
      .reduce((sum, tx) => sum + tx.amount, 0);
    return roundMoney(invoiceRevenue + categorizedCashRevenue);
  }

  function getExpenseTotal() {
    const billExpenses = state.bills
      .filter(isPostedBill)
      .reduce((sum, bill) => sum + bill.items
        .filter((item) => getAccountById(item.accountId)?.type === "expense")
        .reduce((lineSum, item) => lineSum + getLineNet(item), 0), 0);
    const categorizedCashExpenses = state.bankTransactions
      .filter((tx) => tx.type === "money_out" && getAccountById(tx.categoryAccountId)?.type === "expense" && !tx.linkedType)
      .reduce((sum, tx) => sum + tx.amount, 0);
    return roundMoney(billExpenses + categorizedCashExpenses);
  }

  function getNetIncome() {
    return roundMoney(getRevenueTotal() - getExpenseTotal());
  }

  function getBalanceSheet() {
    const otherAssets = state.accounts
      .filter((account) => account.type === "asset" && !account.isBank && account.role !== "accountsReceivable")
      .reduce((sum, account) => sum + getAccountBalance(account), 0);
    const otherLiabilities = state.accounts
      .filter((account) => account.type === "liability" && account.role !== "accountsPayable")
      .reduce((sum, account) => sum + getAccountBalance(account), 0);
    const openingEquity = state.accounts
      .filter((account) => account.type === "equity")
      .reduce((sum, account) => sum + getAccountBalance(account), 0);

    return {
      cash: getTotalCash(),
      receivables: getOpenReceivables(),
      otherAssets: roundMoney(otherAssets),
      payables: getOpenPayables(),
      otherLiabilities: roundMoney(otherLiabilities),
      equity: roundMoney(openingEquity + getNetIncome())
    };
  }

  function getProfitLossSeries(monthCount) {
    const keys = getMonthKeys(monthCount);
    return keys.map((key) => ({
      label: formatMonthLabel(key),
      positive: roundMoney(state.invoices
        .filter(isPostedInvoice)
        .filter((invoice) => monthKey(invoice.date) === key)
        .reduce((sum, invoice) => sum + invoice.items
          .filter((item) => getAccountById(item.accountId)?.type === "revenue")
          .reduce((lineSum, item) => lineSum + getLineNet(item), 0), 0)),
      negative: roundMoney(
        state.bills
          .filter(isPostedBill)
          .filter((bill) => monthKey(bill.date) === key)
          .reduce((sum, bill) => sum + bill.items
            .filter((item) => getAccountById(item.accountId)?.type === "expense")
            .reduce((lineSum, item) => lineSum + getLineNet(item), 0), 0) +
        state.bankTransactions
          .filter((tx) => monthKey(tx.date) === key && tx.type === "money_out" && getAccountById(tx.categoryAccountId)?.type === "expense" && !tx.linkedType)
          .reduce((sum, tx) => sum + tx.amount, 0)
      )
    }));
  }

  function getCashflowSeries(monthCount) {
    const keys = getMonthKeys(monthCount);
    return keys.map((key) => ({
      label: formatMonthLabel(key),
      positive: roundMoney(state.bankTransactions
        .filter((tx) => monthKey(tx.date) === key && tx.type === "money_in")
        .reduce((sum, tx) => sum + tx.amount, 0)),
      negative: roundMoney(state.bankTransactions
        .filter((tx) => monthKey(tx.date) === key && tx.type === "money_out")
        .reduce((sum, tx) => sum + tx.amount, 0))
    }));
  }

  function getBasSummary(offset) {
    const period = getBasPeriod(offset || 0);
    const summary = {
      period,
      g1: 0,
      g2: 0,
      g3: 0,
      g4: 0,
      g10: 0,
      g11: 0,
      gstOnSales: 0,
      gstOnPurchases: 0,
      excludedCredits: 0,
      missingTaxInvoices: 0
    };

    if (!state.company.gstRegistered) {
      return summary;
    }

    const method = state.company.gstAccountingMethod || "accrual";

    state.invoices
      .filter(isPostedInvoice)
      .forEach((invoice) => {
        const ratio = method === "cash" ? getCashBasisRatio(invoice, period) : (isDateInRange(invoice.date, period.start, period.end) ? 1 : 0);
        if (ratio > 0) {
          invoice.items.forEach((item) => applySaleLine(summary, item, ratio));
        }
      });

    state.bills
      .filter(isPostedBill)
      .forEach((bill) => {
        const ratio = method === "cash" ? getCashBasisRatio(bill, period) : (isDateInRange(bill.date, period.start, period.end) ? 1 : 0);
        if (ratio > 0) {
          bill.items.forEach((item) => applyPurchaseLine(summary, item, ratio, bill.taxInvoiceReceived !== false));
        }
      });

    state.bankTransactions
      .filter((tx) => !tx.linkedType && tx.categoryAccountId && isDateInRange(tx.date, period.start, period.end))
      .forEach((tx) => applyBankTransactionToBas(summary, tx));

    Object.keys(summary).forEach((key) => {
      if (typeof summary[key] === "number") {
        summary[key] = roundMoney(summary[key]);
      }
    });

    return summary;
  }

  function getBasPeriodOptions(count) {
    return Array.from({ length: count }).map((_, index) => {
      const period = getBasPeriod(index);
      return { value: String(index), label: period.label };
    });
  }

  function getBasPeriod(offset) {
    const frequency = state.company.basFrequency || "quarterly";
    const today = parseLocalDate(todayISO());

    if (frequency === "monthly") {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      start.setMonth(start.getMonth() - offset);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
      const due = new Date(end.getFullYear(), end.getMonth() + 1, 21);
      return {
        start: formatLocalISO(start),
        end: formatLocalISO(end),
        label: new Intl.DateTimeFormat(state.company.locale || "en-AU", { month: "long", year: "numeric" }).format(start),
        dueDate: formatLocalISO(due),
        dueNote: "Monthly BAS is generally due on the 21st of the following month."
      };
    }

    if (frequency === "annual") {
      const year = today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
      const start = new Date(year - offset, 6, 1);
      const end = new Date(year + 1 - offset, 5, 30);
      const due = new Date(end.getFullYear(), 9, 31);
      return {
        start: formatLocalISO(start),
        end: formatLocalISO(end),
        label: `Financial year ${start.getFullYear()}-${String(end.getFullYear()).slice(-2)}`,
        dueDate: formatLocalISO(due),
        dueNote: "Annual GST reporting is generally due on 31 October after year end."
      };
    }

    const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
    const start = new Date(today.getFullYear(), quarterStartMonth, 1);
    start.setMonth(start.getMonth() - (offset * 3));
    const end = new Date(start.getFullYear(), start.getMonth() + 3, 0);
    const due = getQuarterDueDate(end);
    return {
      start: formatLocalISO(start),
      end: formatLocalISO(end),
      label: `${new Intl.DateTimeFormat(state.company.locale || "en-AU", { month: "short" }).format(start)}-${new Intl.DateTimeFormat(state.company.locale || "en-AU", { month: "short", year: "numeric" }).format(end)}`,
      dueDate: formatLocalISO(due),
      dueNote: state.company.basLodgement === "online"
        ? "Quarterly BAS is generally due on the 28th after quarter end; eligible online lodgers may receive an extension except the December quarter."
        : "Quarterly BAS is generally due on the 28th after quarter end, except the December quarter which is due in February."
    };
  }

  function applySaleLine(summary, item, ratio) {
    const gross = roundMoney(getLineGross(item) * ratio);
    const tax = roundMoney(getLineTax(item) * ratio);
    summary.g1 += gross;
    switch (getTaxCode(item.taxCode).saleBas) {
      case "export":
        summary.g2 += gross;
        break;
      case "gstFree":
        summary.g3 += gross;
        break;
      case "inputTaxed":
        summary.g4 += gross;
        break;
      default:
        summary.gstOnSales += tax;
        break;
    }
  }

  function applyPurchaseLine(summary, item, ratio, taxInvoiceReceived) {
    const gross = roundMoney(getLineGross(item) * ratio);
    const tax = roundMoney(getLineTax(item) * ratio);
    const account = getAccountById(item.accountId);
    if (account && account.type === "asset") {
      summary.g10 += gross;
    } else {
      summary.g11 += gross;
    }
    if ((item.taxCode || "FRE") === "GST") {
      if (canClaimInputTaxCredit(gross, taxInvoiceReceived)) {
        summary.gstOnPurchases += tax;
      } else {
        summary.excludedCredits += tax;
        summary.missingTaxInvoices += 1;
      }
    }
  }

  function applyBankTransactionToBas(summary, tx) {
    const account = getAccountById(tx.categoryAccountId);
    if (!account) {
      return;
    }
    const gross = roundMoney(tx.amount);
    const tax = roundMoney(getBankTransactionTax(tx));
    if (tx.type === "money_in" && (account.type === "revenue" || account.type === "asset")) {
      summary.g1 += gross;
      switch (getTaxCode(tx.taxCode).saleBas) {
        case "export":
          summary.g2 += gross;
          break;
        case "gstFree":
          summary.g3 += gross;
          break;
        case "inputTaxed":
          summary.g4 += gross;
          break;
        default:
          summary.gstOnSales += tax;
          break;
      }
      return;
    }

    if (tx.type === "money_out" && (account.type === "expense" || account.type === "asset")) {
      if (account.type === "asset") {
        summary.g10 += gross;
      } else {
        summary.g11 += gross;
      }
      if ((tx.taxCode || "FRE") === "GST") {
        if (canClaimInputTaxCredit(gross, tx.taxInvoiceReceived !== false)) {
          summary.gstOnPurchases += tax;
        } else {
          summary.excludedCredits += tax;
          summary.missingTaxInvoices += 1;
        }
      }
    }
  }

  function getCashBasisRatio(document, period) {
    const total = getDocumentTotal(document);
    if (!total) {
      return 0;
    }
    const paidInPeriod = (document.payments || [])
      .filter((payment) => isDateInRange(payment.date, period.start, period.end))
      .reduce((sum, payment) => sum + Number(payment.amount || 0), 0);
    return Math.min(1, roundMoney(paidInPeriod / total));
  }

  function canClaimInputTaxCredit(grossAmount, taxInvoiceReceived) {
    return grossAmount <= 82.5 || taxInvoiceReceived;
  }

  function getQuarterDueDate(periodEnd) {
    const month = periodEnd.getMonth();
    if (month === 11) {
      return new Date(periodEnd.getFullYear() + 1, 1, 28);
    }
    return new Date(periodEnd.getFullYear(), month + 1, 28);
  }

  function getAgingBuckets(documents, type) {
    const buckets = { current: 0, d30: 0, d60: 0, d90: 0 };
    documents.forEach((document) => {
      if ((type === "invoice" && !isPostedInvoice(document)) || (type === "bill" && !isPostedBill(document))) {
        return;
      }
      const balance = getDocumentBalance(document);
      if (balance <= 0) {
        return;
      }
      const days = diffDays(document.dueDate, todayISO());
      if (days <= 0) {
        buckets.current += balance;
      } else if (days <= 30) {
        buckets.d30 += balance;
      } else if (days <= 60) {
        buckets.d60 += balance;
      } else {
        buckets.d90 += balance;
      }
    });
    return {
      current: roundMoney(buckets.current),
      d30: roundMoney(buckets.d30),
      d60: roundMoney(buckets.d60),
      d90: roundMoney(buckets.d90)
    };
  }

  function getReconciliationSuggestions() {
    return state.bankTransactions
      .filter((tx) => tx.status !== "reconciled")
      .map((tx) => {
        const targetCollection = tx.type === "money_in"
          ? state.invoices.filter(isPostedInvoice)
          : state.bills.filter(isPostedBill);
        const type = tx.type === "money_in" ? "invoice" : "bill";
        const exactMatch = targetCollection.find((document) => {
          const balance = getDocumentBalance(document);
          const contactMatch = !tx.contactId || tx.contactId === document.contactId;
          return balance > 0 && Math.abs(balance - tx.amount) <= 0.01 && contactMatch;
        });
        return exactMatch ? { tx, document: exactMatch, type } : null;
      })
      .filter(Boolean)
      .sort((a, b) => sortByDateDesc(a.tx, b.tx));
  }

  function getRecentActivity() {
    const invoiceItems = state.invoices.map((invoice) => ({
      date: invoice.date,
      title: `${invoice.number} · Invoice`,
      body: `${getContactName(invoice.contactId)} · ${formatCurrency(getDocumentTotal(invoice))} · ${getInvoiceStatus(invoice)}`
    }));
    const billItems = state.bills.map((bill) => ({
      date: bill.date,
      title: `${bill.number} · Bill`,
      body: `${getContactName(bill.contactId)} · ${formatCurrency(getDocumentTotal(bill))} · ${getBillStatus(bill)}`
    }));
    const bankItems = state.bankTransactions.map((tx) => ({
      date: tx.date,
      title: `${tx.type === "money_in" ? "Money in" : "Money out"} · ${tx.description || getContactName(tx.contactId) || "Bank transaction"}`,
      body: `${getAccountName(tx.accountId)} · ${formatCurrency(tx.amount)} · ${tx.status}`
    }));
    return [...invoiceItems, ...billItems, ...bankItems].sort(sortByDateDesc);
  }

  function getActionQueue() {
    const overdueInvoices = state.invoices.filter((invoice) => getInvoiceStatus(invoice) === "overdue");
    const overdueBills = state.bills.filter((bill) => getBillStatus(bill) === "overdue");
    const unreconciled = state.bankTransactions.filter((tx) => tx.status !== "reconciled");
    const queue = [];

    overdueInvoices.slice(0, 3).forEach((invoice) => {
      queue.push({
        title: `${invoice.number} is overdue`,
        body: `${getContactName(invoice.contactId)} still owes ${formatCurrency(getDocumentBalance(invoice))}.`
      });
    });

    overdueBills.slice(0, 3).forEach((bill) => {
      queue.push({
        title: `${bill.number} needs payment`,
        body: `${getContactName(bill.contactId)} is due ${formatCurrency(getDocumentBalance(bill))}.`
      });
    });

    if (unreconciled.length) {
      queue.push({
        title: "Bank reconciliation backlog",
        body: `${unreconciled.length} transaction${unreconciled.length === 1 ? "" : "s"} remain unreconciled.`
      });
    }

    return queue;
  }

  function getContactName(contactId) {
    return state.contacts.find((contact) => contact.id === contactId)?.name || (contactId ? "Unknown contact" : "");
  }

  function getAccountName(accountId) {
    return state.accounts.find((account) => account.id === accountId)?.name || (accountId ? "Unknown account" : "");
  }

  function getAccountById(accountId) {
    return state.accounts.find((account) => account.id === accountId);
  }

  function upsertRecord(key, record) {
    const index = state[key].findIndex((item) => item.id === record.id);
    if (index >= 0) {
      state[key][index] = { ...state[key][index], ...record };
    } else {
      state[key].push(record);
    }
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return normalizeState(JSON.parse(raw));
      }
      const legacyRaw = LEGACY_STORAGE_KEYS
        .map((key) => window.localStorage.getItem(key))
        .find(Boolean);
      if (legacyRaw) {
        const migrated = normalizeState(JSON.parse(legacyRaw));
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        LEGACY_STORAGE_KEYS.forEach((key) => window.localStorage.removeItem(key));
        return migrated;
      }
      const seeded = createEmptyState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    } catch (error) {
      return createEmptyState();
    }
  }

  function saveState() {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function normalizeState(input) {
    const seeded = createEmptyState();
    const inputCompany = input && typeof input.company === "object" ? input.company : {};
    const normalized = {
      version: APP_VERSION,
      company: {
        ...seeded.company,
        ...inputCompany,
        invoiceBranding: {
          ...seeded.company.invoiceBranding,
          ...(inputCompany.invoiceBranding && typeof inputCompany.invoiceBranding === "object" ? inputCompany.invoiceBranding : {})
        }
      },
      contacts: Array.isArray(input && input.contacts) ? input.contacts.map((contact) => ({
        id: contact.id || makeId("contact"),
        name: contact.name || "Unnamed contact",
        email: contact.email || "",
        phone: contact.phone || "",
        address1: contact.address1 || "",
        address2: contact.address2 || "",
        city: contact.city || "",
        region: contact.region || "",
        postcode: contact.postcode || "",
        country: contact.country || "Australia",
        abn: contact.abn || "",
        type: contact.type || "customer",
        notes: contact.notes || ""
      })) : seeded.contacts,
      accounts: Array.isArray(input && input.accounts) ? input.accounts.map((account) => ({
        id: account.id || makeId("account"),
        code: account.code || "",
        name: account.name || "Unnamed account",
        type: account.type || "expense",
        description: account.description || "",
        openingBalance: roundMoney(Number(account.openingBalance || 0)),
        isBank: Boolean(account.isBank),
        role: account.role || ""
      })) : seeded.accounts,
      invoices: Array.isArray(input && input.invoices) ? input.invoices.map((invoice) => normalizeDocument(invoice, "invoice")) : seeded.invoices,
      bills: Array.isArray(input && input.bills) ? input.bills.map((bill) => normalizeDocument(bill, "bill")) : seeded.bills,
      bankTransactions: Array.isArray(input && input.bankTransactions) ? input.bankTransactions.map((tx) => ({
        id: tx.id || makeId("tx"),
        date: tx.date || todayISO(),
        accountId: tx.accountId || seeded.accounts.find((account) => account.isBank)?.id || "",
        type: tx.type === "money_out" ? "money_out" : "money_in",
        contactId: tx.contactId || "",
        description: tx.description || "",
        amount: roundMoney(Number(tx.amount || 0)),
        status: tx.status === "reconciled" ? "reconciled" : "unreconciled",
        categoryAccountId: tx.categoryAccountId || "",
        taxCode: normalizeTaxCode(tx.taxCode, tx.taxRate, tx.type === "money_out" ? "purchase" : "sale"),
        taxInvoiceReceived: Boolean(tx.taxInvoiceReceived),
        linkedType: tx.linkedType || "",
        linkedId: tx.linkedId || "",
        note: tx.note || ""
      })) : seeded.bankTransactions
    };

    if (!normalized.accounts.some((account) => account.role === "accountsReceivable")) {
      normalized.accounts.push(seeded.accounts.find((account) => account.role === "accountsReceivable"));
    }
    if (!normalized.accounts.some((account) => account.role === "accountsPayable")) {
      normalized.accounts.push(seeded.accounts.find((account) => account.role === "accountsPayable"));
    }
    if (!normalized.accounts.some((account) => account.role === "ownerEquity")) {
      normalized.accounts.push(seeded.accounts.find((account) => account.role === "ownerEquity"));
    }
    if (!normalized.accounts.some((account) => account.isBank)) {
      normalized.accounts.push(seeded.accounts.find((account) => account.isBank));
    }

    return normalized;
  }

  function normalizeDocument(document, type) {
    return {
      id: document.id || makeId(type),
      number: document.number || `${type === "invoice" ? "INV" : "BILL"}-${Math.floor(Math.random() * 9000) + 1000}`,
      contactId: document.contactId || "",
      date: document.date || todayISO(),
      dueDate: document.dueDate || todayISO(),
      status: document.status || (type === "invoice" ? "draft" : "approved"),
      reference: document.reference || "",
      note: document.note || "",
      items: Array.isArray(document.items) ? document.items.map((item) => ({
        id: item.id || makeId("line"),
        description: item.description || "",
        quantity: Number(item.quantity || 0),
        rate: roundMoney(Number(item.rate || 0)),
        taxRate: getTaxRateForCode(normalizeTaxCode(item.taxCode, item.taxRate, type === "invoice" ? "sale" : "purchase")),
        taxCode: normalizeTaxCode(item.taxCode, item.taxRate, type === "invoice" ? "sale" : "purchase"),
        accountId: item.accountId || ""
      })) : [],
      taxInvoiceReceived: type === "bill" ? document.taxInvoiceReceived !== false : true,
      payments: Array.isArray(document.payments) ? document.payments.map((payment) => ({
        id: payment.id || makeId("payment"),
        date: payment.date || todayISO(),
        amount: roundMoney(Number(payment.amount || 0)),
        bankTransactionId: payment.bankTransactionId || ""
      })) : [],
      communications: type === "invoice" && Array.isArray(document.communications)
        ? document.communications.map((entry) => ({
            id: entry.id || makeId("delivery"),
            date: entry.date || todayISO(),
            channel: entry.channel || "email draft",
            to: entry.to || "",
            subject: entry.subject || "",
            format: entry.format || "pdf"
          }))
        : []
    };
  }

  function createEmptyState(overrides) {
    const company = {
      name: "Your Business",
      logoDataUrl: "",
      email: "",
      phone: "",
      website: "",
      address1: "",
      address2: "",
      city: "",
      region: "",
      postcode: "",
      country: "Australia",
      currency: "AUD",
      locale: "en-AU",
      defaultTaxRate: 10,
      abn: "",
      gstRegistered: true,
      gstAccountingMethod: "accrual",
      basFrequency: "quarterly",
      basLodgement: "online",
      defaultSalesTaxCode: "GST",
      defaultPurchaseTaxCode: "GST",
      invoiceBranding: getDefaultInvoiceBranding(),
      ...(overrides && overrides.company ? overrides.company : {})
    };

    const accounts = [
      {
        id: "account-bank-main",
        code: "090",
        name: "Operating Account",
        type: "asset",
        description: "Primary business bank account.",
        openingBalance: 0,
        isBank: true,
        role: ""
      },
      {
        id: "account-ar",
        code: "120",
        name: "Accounts Receivable",
        type: "asset",
        description: "System account for open customer balances.",
        openingBalance: 0,
        isBank: false,
        role: "accountsReceivable"
      },
      {
        id: "account-sales",
        code: "200",
        name: "Sales Revenue",
        type: "revenue",
        description: "Default sales income account.",
        openingBalance: 0,
        isBank: false,
        role: ""
      },
      {
        id: "account-advisory",
        code: "210",
        name: "Advisory Revenue",
        type: "revenue",
        description: "Consulting and advisory work.",
        openingBalance: 0,
        isBank: false,
        role: ""
      },
      {
        id: "account-office-expense",
        code: "400",
        name: "Office Expenses",
        type: "expense",
        description: "Software, supplies, and subscriptions.",
        openingBalance: 0,
        isBank: false,
        role: ""
      },
      {
        id: "account-contractors",
        code: "410",
        name: "Contractor Costs",
        type: "expense",
        description: "External delivery and contractor costs.",
        openingBalance: 0,
        isBank: false,
        role: ""
      },
      {
        id: "account-ap",
        code: "500",
        name: "Accounts Payable",
        type: "liability",
        description: "System account for open supplier balances.",
        openingBalance: 0,
        isBank: false,
        role: "accountsPayable"
      },
      {
        id: "account-equity",
        code: "800",
        name: "Owner Equity",
        type: "equity",
        description: "Opening capital and owner contributions.",
        openingBalance: 0,
        isBank: false,
        role: "ownerEquity"
      }
    ];

    return {
      version: APP_VERSION,
      company,
      contacts: [],
      accounts,
      invoices: [],
      bills: [],
      bankTransactions: []
    };
  }

  function createLineItem(context) {
    return {
      description: "",
      quantity: 1,
      rate: 0,
      taxRate: getTaxRateForCode(context === "invoice" ? state.company.defaultSalesTaxCode : state.company.defaultPurchaseTaxCode),
      taxCode: context === "invoice" ? state.company.defaultSalesTaxCode : state.company.defaultPurchaseTaxCode,
      accountId: context === "invoice"
        ? state.accounts.find((account) => account.type === "revenue")?.id || ""
        : state.accounts.find((account) => account.type === "expense" || account.type === "asset")?.id || ""
    };
  }

  function nextDocumentNumber(prefix, collection) {
    const highest = (collection || []).reduce((max, document) => {
      const match = String(document.number || "").match(/(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, prefix === "INV" ? 1000 : 2000);
    return `${prefix}-${highest + 1}`;
  }

  function makeId(prefix) {
    return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function todayISO() {
    return formatLocalISO(new Date());
  }

  function addDaysISO(isoDate, days) {
    const [year, month, day] = String(isoDate).split("-").map(Number);
    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + days);
    return formatLocalISO(date);
  }

  function diffDays(fromISO, toISO) {
    const from = parseISODate(fromISO);
    const to = parseISODate(toISO);
    return Math.floor((to - from) / 86400000);
  }

  function isPastDue(dueDate) {
    return diffDays(dueDate, todayISO()) > 0;
  }

  function monthKey(dateString) {
    return String(dateString || "").slice(0, 7);
  }

  function getMonthKeys(count) {
    const keys = [];
    const [year, month, day] = todayISO().split("-").map(Number);
    const current = new Date(year, month - 1, day);
    current.setDate(1);
    for (let index = count - 1; index >= 0; index -= 1) {
      const copy = new Date(current);
      copy.setMonth(copy.getMonth() - index);
      keys.push(`${copy.getFullYear()}-${String(copy.getMonth() + 1).padStart(2, "0")}`);
    }
    return keys;
  }

  function formatMonthLabel(key) {
    const [year, month] = key.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString(state.company.locale || "en-AU", {
      month: "short",
      year: "numeric"
    });
  }

  function formatCurrency(value) {
    try {
      return new Intl.NumberFormat(state.company.locale || "en-AU", {
        style: "currency",
        currency: state.company.currency || "AUD",
        maximumFractionDigits: 2
      }).format(Number(value || 0));
    } catch (error) {
      return `${state.company.currency || "AUD"} ${roundMoney(Number(value || 0)).toFixed(2)}`;
    }
  }

  function formatDate(isoDate) {
    if (!isoDate) {
      return "";
    }
    try {
      return new Intl.DateTimeFormat(state.company.locale || "en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric"
      }).format(new Date(`${isoDate}T00:00:00`));
    } catch (error) {
      return isoDate;
    }
  }

  function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function getTaxCode(code) {
    return TAX_CODES[code] || TAX_CODES.FRE;
  }

  function getTaxRateForCode(code) {
    return getTaxCode(code).rate;
  }

  function normalizeTaxCode(code, legacyRate, kind) {
    if (TAX_CODES[code]) {
      return code;
    }
    if (Number(legacyRate || 0) > 0) {
      return "GST";
    }
    return kind === "sale" ? "FRE" : "FRE";
  }

  function isPostedInvoice(invoice) {
    return invoice.status !== "draft";
  }

  function isPostedBill(bill) {
    return bill.status !== "draft";
  }

  function hasLedgerActivity() {
    return state.contacts.length > 0 ||
      state.invoices.length > 0 ||
      state.bills.length > 0 ||
      state.bankTransactions.length > 0 ||
      state.accounts.some((account) => roundMoney(Number(account.openingBalance || 0)) !== 0);
  }

  function formatLocalISO(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function parseLocalDate(isoDate) {
    const [year, month, day] = String(isoDate).split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function parseISODate(isoDate) {
    const [year, month, day] = String(isoDate).split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }

  function isDateInRange(isoDate, start, end) {
    return String(isoDate) >= String(start) && String(isoDate) <= String(end);
  }

  function sortByDateDesc(a, b) {
    return String(b.date || "").localeCompare(String(a.date || ""));
  }

  function escapeHtml(value) {
    return String(value || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function escapeAttribute(value) {
    return escapeHtml(value);
  }
})();
