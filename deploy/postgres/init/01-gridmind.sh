#!/bin/sh
# First-boot setup for an empty data volume; the postgres image runs this once.
#
# The app gets two roles, neither a superuser:
#   gridmind_owner     owns the schema; runs migrations and ingestion.
#   gridmind_readonly  runs the agent's SQL. SELECT only, enforced here.
# The schema must exist before `alembic upgrade head`, which does not create it.
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -v owner_password="$GRIDMIND_OWNER_PASSWORD" \
    -v readonly_password="$GRIDMIND_READONLY_PASSWORD" <<'SQL'
CREATE ROLE gridmind_owner WITH LOGIN PASSWORD :'owner_password';
CREATE ROLE gridmind_readonly WITH LOGIN PASSWORD :'readonly_password';

ALTER DATABASE gridmind OWNER TO gridmind_owner;
CREATE SCHEMA gridmind AUTHORIZATION gridmind_owner;

-- USAGE on public is granted to PUBLIC, and revoking it from one role does
-- nothing. Take it from PUBLIC so the read-only role sees only gridmind.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON DATABASE gridmind FROM PUBLIC;
GRANT CONNECT ON DATABASE gridmind TO gridmind_owner, gridmind_readonly;

GRANT USAGE ON SCHEMA gridmind TO gridmind_readonly;
ALTER DEFAULT PRIVILEGES FOR ROLE gridmind_owner IN SCHEMA gridmind
    GRANT SELECT ON TABLES TO gridmind_readonly;

ALTER ROLE gridmind_owner SET search_path = gridmind;
ALTER ROLE gridmind_readonly SET search_path = gridmind;
ALTER ROLE gridmind_readonly SET statement_timeout = '10s';
ALTER ROLE gridmind_readonly SET idle_in_transaction_session_timeout = '30s';
SQL
