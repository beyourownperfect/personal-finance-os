# Financial Formulas

All calculations use **`decimal.js`** (`precision: 28`, `ROUND_HALF_UP`). JavaScript floating-point arithmetic is never used for monetary totals or amortisation.

## 1. Reducing-Balance Monthly EMI
$$\text{EMI} = \frac{P \cdot r \cdot (1+r)^n}{(1+r)^n - 1}$$
where $P$ is principal, $r = \text{annualRate} / 1200$, and $n$ is tenure in months. When $\text{annualRate} = 0$, $\text{EMI} = P / n$.

## 2. Loan Amortisation & Extra Payments
For each projected month $i$:
1. Apply one-time extra principal payment if `oneTimeDate <= dueDate`.
2. $\text{interest}_i = \text{round}_2(\text{balance} \times r)$.
3. $\text{principal}_i = \min(\text{balance}, (\text{EMI} + \text{monthlyExtra}) - \text{interest}_i)$.
4. $\text{balance}_{i+1} = \text{balance}_i - \text{principal}_i$.
- Guard: if `monthlyRate > 0` and `EMI + monthlyExtra <= balance * monthlyRate`, projection halts cleanly with an explicit warning instead of looping infinitely.
- Missing rate: assumes 0% (principal-only) and explicitly displays an **Estimate** assumptions tooltip.

## 3. Credit Card Separate Metrics
- `totalOutstanding`: directly from card record (adjusted on `cc_purchase` & payments).
- `statementBalance`: from latest statement (never guessed from total outstanding).
- `minimumDue`: from latest statement (never guessed).
- `statementRemaining = max(0, statementBalance - paidAgainstStatement)`.
- `minimumDueRemaining = max(0, minimumDue - paidAgainstStatement)`.

## 4. Waterline Runway
Starting from `currentCash` (sum of non-archived accounts), for each day $t$ in the horizon:
$$\text{balance}_t = \text{balance}_{t-1} + \text{expectedIncome}_t - \text{unpaidDue}_t$$
Overdue unpaid items are grouped onto day 0 (today). Any day with $\text{balance}_t < 0$ is flagged as a shortfall zone with exact date and shortfall amount $|\text{balance}_t|$.

## 5. Cash Flow (Anti-Double-Counting)
- **Income**: `type === 'income'`
- **Expenses**: `type === 'expense'` OR `type === 'cc_purchase'` (counted once on purchase)
- **Debt paid**: recorded non-voided payments excluding `recurring`
- **Internal transfers** (`type === 'transfer'`) and card settlements (`type === 'debt_settlement'`) are strictly excluded from expenses.
