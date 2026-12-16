# Database changes waiting for the owner's approval (written 2026-12-16)

None of these has been applied to the live database yet.

| File | What it does | Changes anything that exists today? |
|---|---|---|
| `2026-12-16_02_activities_automation.sql` | New tables: activities, automation_rules, automation_log, sequence_enrollments. Rule engine functions. | No. New tables and functions only. |
| `2026-12-16_03_schedule.sql` | Runs the rule engine every 10 minutes. | No. Adds one scheduled job. |
| `2026-12-16_01_plan_quotas.sql` | Spending limits per workspace by plan, add-on packs, usage meter. | Yes. Replaces `consume_quota`. Old version kept in `2026-12-16_00_previous_consume_quota.sql`. |

The rule engine has not run against the real database yet. Test it on one workspace before switching rules on for customers.
