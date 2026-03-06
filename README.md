# Avera

Avera is a local-first Australian accounting app built as a static web application. It runs entirely in the browser, persists data with `localStorage`, and includes branded invoicing with local email-ready export workflows.

## Features

- Dashboard with cash, receivables, payables, net income, cash-flow bars, and action queues
- Contacts management for customers and suppliers
- Sales invoices with multi-line items, draft/sent states, payment capture, preview, PDF/HTML/Word/text export, and email-draft generation
- Bills with approval and payment capture
- Bank transactions with reconciliation suggestions against open invoices and bills
- Chart of accounts with derived balances
- Reporting for profit and loss, balance sheet, A/R aging, A/P aging, and Australian GST/BAS summaries
- Company settings for ABN, GST registration, BAS method, invoice branding, logo upload, and JSON export/import backup
- Clean-slate default workspace with reversible payments and editable source documents

## Run locally

Install dependencies first so the browser-side PDF libraries are available:

```bash
npm install
```

Then open `index.html` directly in a browser, or serve the folder with a simple static server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Notes

- This is a self-contained accounting workspace for local use, not a hosted multi-user ERP or a feature-complete replica of any commercial product.
- Data is stored in the browser. Use the backup export if you want a portable copy.
