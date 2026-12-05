#!/bin/sh
set -eu

CONFIG_PATH="/usr/share/nginx/html/config.js"

JSON_PAYLOAD=$(jq -n \
  --arg apiBaseUrl "${VITE_API_BASE_URL:-/v1}" \
  --arg supabaseUrl "${VITE_SUPABASE_URL:-}" \
  --arg supabaseAnonKey "${VITE_SUPABASE_ANON_KEY:-}" \
  '{
    VITE_API_BASE_URL: $apiBaseUrl,
    VITE_SUPABASE_URL: $supabaseUrl,
    VITE_SUPABASE_ANON_KEY: $supabaseAnonKey
  }')

printf 'window.APP_CONFIG = %s;\n' "$JSON_PAYLOAD" > "$CONFIG_PATH"