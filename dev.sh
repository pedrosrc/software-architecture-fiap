#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
monolith="$root/oficina-soat-monolito"
agent="$root/oficina-soat-ai-agent"
monolith_port=3000
agent_port=8000
pids=()

fail() {
  echo "erro: $*" >&2
  exit 1
}

env_value() {
  sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d "\"'\r"
}

port_is_open() {
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

url_port() {
  local host_and_port="${1#*://}"
  host_and_port="${host_and_port##*@}"
  host_and_port="${host_and_port%%/*}"
  [[ "$host_and_port" == *:* ]] && echo "${host_and_port##*:}" || echo "$2"
}

admin_token() {
  (cd "$monolith" && node --env-file=.env -e '
    const login = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }
    fetch(`http://localhost:${process.argv[1]}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(login),
    })
      .then((response) => response.json())
      .then(({ access_token }) => process.stdout.write(access_token ?? ""))
  ' "$monolith_port")
}

stop_apps() {
  trap - EXIT INT TERM
  if ((${#pids[@]})); then
    kill "${pids[@]}" 2>/dev/null || true
    wait "${pids[@]}" 2>/dev/null || true
  fi
}

for command in node npm python3 docker; do
  command -v "$command" >/dev/null || fail "$command não encontrado"
done

for directory in "$monolith" "$agent"; do
  [[ -f "$directory/.env" ]] || fail "crie $directory/.env a partir do .env.example"
done

for port in "$monolith_port" "$agent_port"; do
  ! port_is_open "$port" || fail "a porta $port já está em uso"
done

database_port="$(url_port "$(env_value "$monolith/.env" DATABASE_URL)" 5432)"
smtp_port="$(env_value "$monolith/.env" SMTP_PORT)"

services=()
port_is_open "$database_port" || services+=(postgres)
port_is_open "${smtp_port:-1025}" || services+=(mailpit)
if ((${#services[@]})); then
  (cd "$monolith" && docker compose up -d --wait "${services[@]}")
fi

(cd "$agent" && docker compose up -d --wait)

(
  cd "$monolith"
  [[ -d node_modules ]] || npm ci
  npx prisma generate
  npm run migrate
  npm run seed
)

if [[ ! -x "$agent/.venv/bin/python" ]]; then
  python3 -m venv "$agent/.venv"
  "$agent/.venv/bin/python" -m pip install -e "$agent[dev]"
fi

agent_api_key="$(env_value "$agent/.env" INTERNAL_API_KEY)"
[[ -n "$agent_api_key" ]] || fail "defina INTERNAL_API_KEY em $agent/.env"

trap stop_apps EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

(
  cd "$monolith"
  PORT="$monolith_port" \
    AI_AGENT_URL="http://localhost:$agent_port" \
    AI_AGENT_API_KEY="$agent_api_key" \
    exec node --env-file=.env --watch index.js
) > >(sed -u 's/^/[monolito] /') 2>&1 &
pids+=($!)

for _ in {1..60}; do
  port_is_open "$monolith_port" && break
  kill -0 "${pids[0]}" 2>/dev/null || fail "o monolito não subiu"
  sleep 0.5
done

node_api_token="$(admin_token)" || node_api_token=""
[[ -n "$node_api_token" ]] || echo "aviso: sem token de administrador; o agent não vai registrar dúvidas" >&2

(
  cd "$agent"
  NODE_API_URL="http://localhost:$monolith_port" \
    NODE_API_TOKEN="$node_api_token" \
    exec .venv/bin/python -m uvicorn app.main:app --reload --port "$agent_port"
) > >(sed -u 's/^/[agent]    /') 2>&1 &
pids+=($!)

echo "monolito: http://localhost:$monolith_port (Swagger em /api-docs)"
echo "agent:    http://localhost:$agent_port/health"
echo "Ctrl+C encerra os dois."

wait -n
