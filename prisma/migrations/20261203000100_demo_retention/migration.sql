CREATE INDEX "Workspace_createdAt_idx" ON "Workspace" ("createdAt");

CREATE OR REPLACE FUNCTION smartroster_immutable_run() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND EXISTS (
    SELECT 1 FROM "Workspace" WHERE id = OLD."workspaceId"
      AND "createdAt" <= timezone('UTC', CURRENT_TIMESTAMP) - interval '14 days'
  ) THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD."status" = 'DRAFT' AND NEW."status" = 'PUBLISHED'
    AND (to_jsonb(NEW) - ARRAY['status','publishedAt']) = (to_jsonb(OLD) - ARRAY['status','publishedAt'])
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Roster versions are immutable' USING ERRCODE = '23514';
END;
$$;

-- One expired tenant per transaction. Remove children before parents and keep
-- partial batches inaccessible through the same absolute workspace lifetime.
CREATE FUNCTION smartroster_cleanup_demo() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  expired_id text;
  relation_name text;
  affected integer;
BEGIN
  DELETE FROM "DemoQuota" WHERE bucket IN (
    SELECT bucket FROM "DemoQuota"
    WHERE bucket < floor(extract(epoch FROM CURRENT_TIMESTAMP) / 600) - 1
    ORDER BY bucket LIMIT 64
  );
  SELECT id INTO expired_id FROM "Workspace"
    WHERE "createdAt" <= timezone('UTC', CURRENT_TIMESTAMP) - interval '14 days'
    ORDER BY "createdAt", id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF expired_id IS NULL THEN RETURN 0; END IF;

  -- Runs point to earlier versions in the same month. Clear the month
  -- pointers for just the leaf batch, then delete in one statement.
  WITH victims AS (
    SELECT id FROM "RosterRun" WHERE "workspaceId" = expired_id ORDER BY version DESC, id LIMIT 16
  )
  UPDATE "RosterMonth" SET "draftRunId" = NULL, "publishedRunId" = NULL
    WHERE "workspaceId" = expired_id AND
      ("draftRunId" IN (SELECT id FROM victims) OR "publishedRunId" IN (SELECT id FROM victims));
  DELETE FROM "RosterRun" WHERE "workspaceId" = expired_id AND id IN (
    SELECT id FROM "RosterRun" WHERE "workspaceId" = expired_id ORDER BY version DESC, id LIMIT 16
  );
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected = 16 THEN RETURN 1; END IF;

  UPDATE "Pod" SET "leadEmployeeId" = NULL WHERE "workspaceId" = expired_id AND "leadEmployeeId" IS NOT NULL;
  FOREACH relation_name IN ARRAY ARRAY['RosterMonth','GuardStatus','Availability','Allocation',
    'CoverageOverride','CoverageRule','BrandProcess','Holiday','Employee','Pod','Brand','Process']
  LOOP
    EXECUTE format('DELETE FROM %1$I WHERE ctid IN (
      SELECT ctid FROM %1$I WHERE "workspaceId" = $1 LIMIT 512)', relation_name) USING expired_id;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected = 512 THEN RETURN 1; END IF;
  END LOOP;
  DELETE FROM "Workspace" WHERE id = expired_id;
  RETURN 1;
END;
$$;
