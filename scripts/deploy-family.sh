#!/usr/bin/env bash
# פריסת בית נוצץ למשפחה אחת: scripts/deploy-family.sh <slug>
# קורא את families/<slug>.json, בונה תיקייה זמנית עם wrangler.toml משלה, ופורס ל-Cloudflare Pages.
# קובץ ה-wrangler.toml נוצר רק בתיקייה הזמנית, כדי לא להשפיע על הפרויקט הקיים (myhome).
set -euo pipefail
: "${REGISTRY_KV_ID:?REGISTRY_KV_ID is required (the KV namespace of the admin center)}"
slug="${1:?usage: deploy-family.sh <slug>}"
cfg="families/$slug.json"
[ -f "$cfg" ] || { echo "missing $cfg"; exit 1; }
project=$(jq -r .project "$cfg"); d1_name=$(jq -r .d1_name "$cfg"); d1_id=$(jq -r .d1_id "$cfg"); bucket=$(jq -r .r2_bucket "$cfg")

site=$(mktemp -d)
mkdir -p "$site/public"
cp index.html shop-client.js voucher.js service-worker.js manifest.webmanifest icon-192.png icon-512.png "$site/public/"
cp -r functions "$site/functions"
cat > "$site/wrangler.toml" <<TOML
name = "$project"
pages_build_output_dir = "public"
compatibility_date = "2026-10-01"

[[d1_databases]]
binding = "HOME_DB"
database_name = "$d1_name"
database_id = "$d1_id"

[[r2_buckets]]
binding = "TASK_IMAGES"
bucket_name = "$bucket"

[[kv_namespaces]]
binding = "REGISTRY"
id = "$REGISTRY_KV_ID"

[ai]
binding = "AI"

[vars]
FAMILY_SLUG = "$slug"
TOML
(cd "$site" && npx -y wrangler@4 pages deploy --project-name "$project" --branch main --commit-dirty=true)
rm -rf "$site"
