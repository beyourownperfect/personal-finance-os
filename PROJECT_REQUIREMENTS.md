# Project Requirements Summary

## Product Mission
Build **Personal Finance OS** — a private, single-user, offline-first Progressive Web App acting as a long-term personal financial command centre.

## Hard Constraints
- **No AI inside the app**: deterministic calculations only (`decimal.js`, never floating-point).
- **Manual entry first**: zero required bank integrations or third-party financial APIs.
- **Adaptive template-free UI**: hide any destination, tab, widget, or category that has zero records.
- **Truth Grammar**: always separate **Actual**, **Estimate**, **Forecast**, and **Scenario** values. Never display `₹0` for unknown values.
- **Anti-double-counting**: internal transfers excluded from income/expense; credit-card purchases counted once as expenses; bill payments recorded as debt settlements.
- **History preservation**: closed loans drop from active debt totals while retaining full payment history and audit log entries.
- **Screenshot-friendly reporting**: clean report mode hiding chrome, stripping account numbers, repeating period & currency, and supporting privacy masking (`₹••••`).
