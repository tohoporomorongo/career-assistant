#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

cluster=career-assistant
kube() {
  kubectl --context "kind-$cluster" "$@"
}

kube get nodes
kind load docker-image career-assistant-api:local career-assistant-ai:local --name "$cluster"

# Pass only the required settings through stdin, never through CLI arguments.
node --env-file=.env --input-type=module <<'JS' | kube apply --server-side -f -
const { CAREER_DB_PASSWORD, OPENAI_API_KEY, MODEL } = process.env;
if (!CAREER_DB_PASSWORD || !OPENAI_API_KEY) {
  throw new Error("Set CAREER_DB_PASSWORD and OPENAI_API_KEY in .env");
}
function secret(name, values) {
  const data = {};
  for (const [key, value] of Object.entries(values)) {
    if (value) data[key] = Buffer.from(value).toString("base64");
  }
  return { apiVersion: "v1", kind: "Secret", metadata: { name }, data };
}
console.log(JSON.stringify({
  apiVersion: "v1", kind: "List",
  items: [
    secret("database", { password: CAREER_DB_PASSWORD }),
    secret("openai", { OPENAI_API_KEY, MODEL }),
  ],
}));
JS

kube create configmap resume --from-file=data/resume.md --dry-run=client -o yaml |
  kube apply -f -
for service in api ai; do
  result=$(kube apply -f "infra/k8s/$service.yaml")
  echo "$result"
  # Reload local images and secrets if the pod template stayed the same.
  if [[ "$result" == *"deployment.apps/$service unchanged"* ]]; then
    kube rollout restart "deployment/$service"
  fi
done
kube apply -f infra/k8s/hpa.yaml
kube rollout status deployment/api --timeout=90s
kube rollout status deployment/ai --timeout=90s
