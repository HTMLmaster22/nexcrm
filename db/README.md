# Database changes for the sales workspace (2026-12-16)

All three were applied to the live database on 2026-12-16 after the owner approved them.

| File | What it does | Changes anything that exists today? |
|---|---|---|
| `2026-12-16_02_activities_automation.sql` | New tables: activities, automation_rules, automation_log, sequence_enrollments. Rule engine functions. | No. New tables and functions only. |
| `2026-12-16_03_schedule.sql` | Runs the rule engine every 10 minutes. | No. Adds one scheduled job. |
| `2026-12-16_01_plan_quotas.sql` | Spending limits per workspace by plan, add-on packs, usage meter. | Yes. Replaces `consume_quota`. Old version kept in `2026-12-16_00_previous_consume_quota.sql`. |

The engine was run once on the live database inside a transaction that was rolled back: two rules, one test lead, two tasks created, no errors. `test/engine_test.mjs` holds the 42 checks run in a local Postgres.

AI cost per counted action, worst case, from the functions' own size limits: about 0.19 SAR (market report and campaign ideas use the larger model and count 2 actions per use).
