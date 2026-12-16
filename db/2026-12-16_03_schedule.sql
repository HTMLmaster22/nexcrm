-- Run the automation rules every 10 minutes. Apply after 2026-12-16_02_activities_automation.sql.
select cron.schedule('nx-automation-tick', '*/10 * * * *', $$select public.nx_automation_tick();$$);
