-- Every table the app reaches carries the same policy as the rest; see
-- rls-invariant.test.ts. business_members is new in the previous migration;
-- payment_requests and site_settings shipped without theirs and are closed
-- here rather than by editing already-applied migrations.

ALTER TABLE "business_members" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "business_members"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "payment_requests" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "payment_requests"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "site_settings" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "site_settings"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);
