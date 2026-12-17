#!/usr/bin/env bash
# Testet Migration, Row Level Security und Admin-Funktionen gegen ein lokales PostgreSQL.
# Supabase wird dabei nachgebildet (Rollen anon/authenticated/service_role, auth.users, auth.uid()).
# Aufruf: PGHOST=... PGPORT=... PGUSER=... tests/db/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="finny_test_$$"
export PGOPTIONS='--client-min-messages=notice'
psql -v ON_ERROR_STOP=1 -q -d postgres -c "create database $DB" >/dev/null
trap 'psql -q -d postgres -c "drop database if exists $DB with (force)" >/dev/null' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f tests/db/mock_supabase.sql
for f in supabase/migrations/*.sql; do $P -f "$f"; done
{ $P -f tests/db/rls.sql 2>&1; $P -f tests/db/leaderboard.sql 2>&1; $P -f tests/db/shop.sql 2>&1; } | tee /tmp/db-test.out
if grep -q '^psql:.*FAIL\|ERROR' /tmp/db-test.out; then echo "DB-TESTS FEHLGESCHLAGEN"; exit 1; fi
echo "DB-Tests bestanden: $(grep -c 'PASS' /tmp/db-test.out) Prüfungen"
