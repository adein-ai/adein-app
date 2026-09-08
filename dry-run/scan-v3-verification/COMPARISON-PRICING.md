# Pricing projection from the completed comparison

These are usage-ledger estimates from the exact tested models and methods, including analysis. They are not reconciled vendor invoices. No model or prompt count was changed to optimize cost.

Assumptions: 30 total configured prompts per brand, each refreshed weekly (30/7 cycles per 30-day month); four full 30-prompt API Run Now scans; the prior $2.33/month infrastructure planning allocation at 20 customers. First scan is separate. Payment fees, taxes, support and any costs absent from that allocation are excluded.

| Brand | Claude | API test, 7 prompts | Hybrid tests, 2×7 prompts | Monthly scheduled + infrastructure | Monthly with 4 full Run Now scans + infrastructure |
|---|---|---:|---:|---:|---:|
| Dot & Key | Excluded | $0.482 | $0.208 | $4.24 | $12.51 |
| Dot & Key | Included, grounded | $0.856 | $0.658 | $8.38 | $23.05 |
| Minimalist | Excluded | $0.418 | $0.203 | $4.19 | $11.36 |
| Minimalist | Included, grounded | $0.712 | $0.640 | $8.20 | $20.41 |

Monthly numbers extrapolate a small sample; answer length/search use vary. Without-Claude rows remove both Claude generation and analysis of its answers. They retain Haiku analysis of other engines, because analysis is still required. Scheduled figures do not include API fallback contingencies.

## Pricing implication

Treat the old $4.21 Standard estimate as unvalidated for full use of the four included API Run Now scans. Compare the no-Run-Now and full-use columns before setting price. A $29 base plan should be evaluated against its actual Run Now usage; the former $9 model-only Claude assumption cannot price the grounded Claude path tested here. No plan or price was changed.
