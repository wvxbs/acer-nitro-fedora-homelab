#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd "$SCRIPT_DIR/.." && pwd)
COMPOSE_FILE="$REPO_ROOT/compose/docker-compose.yml"
ENV_FILE="$REPO_ROOT/compose/.env"

usage() {
  cat <<'EOF'
Atualiza apenas os serviços já implantados cuja imagem mudou e remove lixo sem uso.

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

# Limita o trabalho aos serviços que já possuem container. Os perfis habilitados
# aqui servem para descobrir imagens, não para iniciar serviços sob demanda.
DEPLOYED_SERVICES=$(compose ps --all --services)
if [ -z "$DEPLOYED_SERVICES" ]; then
  echo "Nenhum serviço implantado neste projeto. Nada para atualizar."
  exit 0
fi

echo "Baixando imagens remotas atualizadas..."
compose pull --ignore-buildable --policy always

echo "Reconstruindo imagens locais..."
compose build --pull

echo "Aplicando atualizações de imagem e configuração aos serviços implantados..."
# Sem --force-recreate: o Compose compara imagem e configuração efetiva
# (incluindo variáveis do .env) e recria somente os serviços que mudaram.
compose up -d --remove-orphans --wait --wait-timeout 180 $DEPLOYED_SERVICES

echo "Removendo imagens dangling e cache de build sem uso..."
docker system prune --force

echo "Atualização concluída."
