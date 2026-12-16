#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd "$SCRIPT_DIR/.." && pwd)
COMPOSE_FILE="$REPO_ROOT/compose/docker-compose.yml"
ENV_FILE="$REPO_ROOT/compose/.env"

usage() {
  cat <<'EOF'
Atualiza e recria os serviços definidos no Compose e remove imagens/cache sem uso.

Uso:
  scripts/update-containers.sh [--yes]

Opções:
  -y, --yes   Executa sem pedir confirmação.
  -h, --help  Mostra esta ajuda.
EOF
}

case "${1:-}" in
  -y|--yes)
    if [ "$#" -ne 1 ]; then usage >&2; exit 2; fi
    CONFIRMED=1
    ;;
  -h|--help)
    usage
    exit 0
    ;;
  "")
    CONFIRMED=0
    ;;
  *)
    usage >&2
    exit 2
    ;;
esac

if [ ! -f "$ENV_FILE" ]; then
  echo "Arquivo de ambiente não encontrado: $ENV_FILE" >&2
  echo "Copie compose/.env.example para compose/.env e configure os valores do host." >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker não encontrado no PATH." >&2
  exit 1
fi

compose() {
  docker compose \
    --env-file "$ENV_FILE" \
    --file "$COMPOSE_FILE" \
    --profile ops \
    --profile media \
    --profile iot \
    --profile minecraft-java \
    --profile minecraft-bedrock \
    "$@"
}

if [ "$CONFIRMED" -eq 0 ]; then
  if [ ! -t 0 ]; then
    echo "Confirmação necessária. Execute em um terminal ou use --yes." >&2
    exit 1
  fi

  cat <<'EOF'
Este processo vai atualizar e recriar todos os serviços do Compose, incluindo
os perfis sob demanda (Minecraft e IoT). 
Ao final, imagens sem uso e cache de build serão removidos.
Volumes não serão removidos.
EOF
  printf 'Continuar? [s/N] '
  IFS= read -r answer || answer=
  case "$answer" in
    s|S|sim|SIM|Sim) ;;
    *) echo "Cancelado."; exit 0 ;;
  esac
fi

echo "Validando a configuração do Compose..."
compose config --quiet

echo "Baixando as imagens mais recentes..."
compose pull --ignore-buildable --policy always

echo "Reconstruindo as imagens locais..."
compose build --pull

echo "Recriando e iniciando todos os serviços..."
compose up -d --force-recreate --remove-orphans --wait --wait-timeout 180

echo "Removendo imagens sem uso e cache de build..."
docker system prune --all --force

echo "Atualização concluída."
