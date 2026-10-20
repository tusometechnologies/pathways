#!/bin/sh
# Schema and access-rule tests on plain Postgres 15+ (a stub stands in for Supabase's auth schema).
# Usage: PGDATABASE=<scratch_db> sh scripts/test-db.sh   (plus PGHOST/PGUSER/PGPASSWORD as needed)
set -e
cd "$(dirname "$0")/../apps/pathways-web/supabase"
psql -q -v ON_ERROR_STOP=1 \
  -f tests/stub_auth.sql \
  -f migrations/20261015000000_pathways_init.sql \
  -f migrations/20261015000100_pathways_seed.sql \
  -f migrations/20261016000000_pathways_notifications.sql \
  -f migrations/20261017000000_pathways_staff_admin.sql \
  -f migrations/20261020000000_pathways_public_pages.sql \
  -f migrations/20261021000000_pathways_scholarships_free_consultation.sql \
  -f migrations/20261022000000_pathways_launch.sql \
  -f tests/access_test.sql
