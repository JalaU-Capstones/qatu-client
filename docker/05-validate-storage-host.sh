#!/bin/sh
set -eu

if [ -z "${SUPABASE_STORAGE_HOST:-}" ]; then
    echo "SUPABASE_STORAGE_HOST is required; set it to the Supabase project hostname." >&2
    exit 1
fi

if [ "${#SUPABASE_STORAGE_HOST}" -gt 253 ] ||
    ! printf '%s\n' "$SUPABASE_STORAGE_HOST" |
        grep -Eq '^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*$'; then
    echo "SUPABASE_STORAGE_HOST must be a DNS hostname without a scheme, port, or path." >&2
    exit 1
fi
