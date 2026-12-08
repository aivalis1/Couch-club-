#!/usr/bin/env bash
# Applies the migrations (except pgvector, which plain Postgres lacks) to a
# throwaway database and runs the access-rule tests.
# Usage: DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres supabase/tests/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db="cc_test_$$"
psql "$DATABASE_URL" -q -c "create database $db"
trap 'psql "$DATABASE_URL" -q -c "drop database if exists $db" >/dev/null' EXIT
url="${DATABASE_URL%/*}/$db"
psql "$url" -q -v ON_ERROR_STOP=1 -f "$here/auth_stub.sql"
for f in "$here"/../migrations/*.sql; do
  case "$f" in *embeddings*) continue ;; esac
  psql "$url" -q -v ON_ERROR_STOP=1 -f "$f"
done
psql "$url" -q -v ON_ERROR_STOP=1 -o /dev/null -f "$here/rls_test.sql"
