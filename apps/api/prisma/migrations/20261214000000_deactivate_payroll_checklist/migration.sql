-- The accountant's review of 10/12/2026: Exactra handles only pró-labore, not employees' payroll.
-- Turn off the seeded payroll template; it stays stored and can be turned back on in /admin/checklist.
UPDATE "ChecklistItem" SET "active" = false, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'tpl_folha' AND "active" = true;
