#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd "$SCRIPT_DIR/.." && pwd)
COMPOSE_FILE="$REPO_ROOT/compose/docker-compose.yml"
ENV_FILE="$REPO_ROOT/compose/.env"

usage() {
  cat <<'EOF'
Atualiza serviços implantados que mudaram; recupera o rclone com rebuild limpo se estiver unhealthy.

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

RCLONE_RECOVERY=0
RCLONE_CONTAINER=$(compose ps --all --quiet rclone-biblioteca | head -n 1)
if [ -n "$RCLONE_CONTAINER" ]; then
  RCLONE_STATE=$(docker inspect --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$RCLONE_CONTAINER")
  case "$RCLONE_STATE" in
    "running unhealthy"|exited\ *|dead\ *|restarting\ *)
      RCLONE_RECOVERY=1
      ;;
  esac
fi

if [ "$RCLONE_RECOVERY" -eq 1 ]; then
  echo "rclone-biblioteca está $RCLONE_STATE; parando consumidores e o mount antes do rebuild..."

  case " $DEPLOYED_SERVICES " in
    *" jellyfin "*)
      echo "Parando Jellyfin para liberar o bind mount..."
      compose stop jellyfin
      ;;
  esac
  compose stop rclone-biblioteca

  echo "Reconstruindo rclone-biblioteca sem cache..."
  compose build --pull --no-cache rclone-biblioteca

  RCLONE_MOUNT_PATH=$(compose config --format json | python3 -c \
    'import json,sys; d=json.load(sys.stdin); v=d["services"].get("rclone-biblioteca",{}).get("volumes",[]); print(next((x["source"] for x in v if x.get("target")=="/media/onedrive"), ""))')
  if [ -z "$RCLONE_MOUNT_PATH" ]; then
    echo "Não consegui determinar o diretório do mount do rclone pelo Compose." >&2
    exit 1
  fi

  if command -v findmnt >/dev/null 2>&1; then
    MOUNT_INFO=$(findmnt -rn --mountpoint "$RCLONE_MOUNT_PATH" -o TARGET,FSTYPE 2>/dev/null || true)
    if [ -n "$MOUNT_INFO" ]; then
      set -- $MOUNT_INFO
      MOUNT_TARGET=$1
      MOUNT_TYPE=$2
      case "$MOUNT_TYPE" in
        fuse|fuse.*)
          echo "Desmontando mount FUSE preso em $MOUNT_TARGET ($MOUNT_TYPE)..."
          if command -v fusermount3 >/dev/null 2>&1; then
            fusermount3 -uz "$MOUNT_TARGET"
          elif command -v umount >/dev/null 2>&1; then
            umount -l "$MOUNT_TARGET"
          else
            echo "Nem fusermount3 nem umount estão disponíveis para limpar o mount FUSE." >&2
            exit 1
          fi
          ;;
        *)
          echo "O mount em $RCLONE_MOUNT_PATH é $MOUNT_TYPE; não vou desmontá-lo automaticamente." >&2
          exit 1
          ;;
      esac
    else
      echo "Nenhum mount FUSE antigo encontrado em $RCLONE_MOUNT_PATH."
    fi
  else
    echo "findmnt não está disponível; não consigo verificar com segurança o mount FUSE antigo." >&2
    exit 1
  fi

  echo "Subindo rclone-biblioteca e aguardando o mount ficar saudável..."
  compose up -d --force-recreate --wait --wait-timeout 180 rclone-biblioteca

  case " $DEPLOYED_SERVICES " in
    *" jellyfin "*)
      echo "Rclone saudável; subindo Jellyfin..."
      compose up -d --force-recreate --wait --wait-timeout 180 jellyfin
      ;;
  esac

  REMAINING_SERVICES=
  for service in $DEPLOYED_SERVICES; do
    case "$service" in
      rclone-biblioteca|jellyfin) ;;
      *) REMAINING_SERVICES="$REMAINING_SERVICES $service" ;;
    esac
  done
  if [ -n "$REMAINING_SERVICES" ]; then
    echo "Aplicando atualizações restantes; o Compose só recria o que mudou..."
    compose up -d --remove-orphans --wait --wait-timeout 180 $REMAINING_SERVICES
  fi
else
  echo "Reconstruindo imagens locais com cache..."
  compose build --pull

  echo "Aplicando atualizações de imagem e configuração aos serviços implantados..."
  # Sem --force-recreate: o Compose compara imagem e configuração efetiva
  # (incluindo variáveis do .env) e recria somente os serviços que mudaram.
  compose up -d --remove-orphans --wait --wait-timeout 180 $DEPLOYED_SERVICES
fi

echo "Removendo imagens dangling e cache de build sem uso..."
docker system prune --force

echo "Atualização concluída."
