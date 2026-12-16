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

# Salva o ID de imagem atualmente usado por cada serviço implantado.
BEFORE_FILE=$(mktemp)
trap 'rm -f "$BEFORE_FILE"' EXIT HUP INT TERM
for service in $DEPLOYED_SERVICES; do
  container_id=$(compose ps --all --quiet "$service" | head -n 1)
  if [ -n "$container_id" ]; then
    image_id=$(docker inspect --format '{{.Image}}' "$container_id")
    printf '%s %s\n' "$service" "$image_id" >> "$BEFORE_FILE"
  fi
done

echo "Baixando imagens remotas atualizadas..."
compose pull --ignore-buildable --policy always

echo "Reconstruindo imagens locais..."
compose build --pull

CHANGED_SERVICES=
for service in $DEPLOYED_SERVICES; do
  before_id=$(awk -v service="$service" '$1 == service { print $2; exit }' "$BEFORE_FILE")
  [ -n "$before_id" ] || continue

  image=$(compose config --format json | python3 -c \
    'import json,sys; d=json.load(sys.stdin); print(d["services"].get(sys.argv[1],{}).get("image", ""))' "$service")
  [ -n "$image" ] || continue
  after_id=$(docker image inspect --format '{{.Id}}' "$image" 2>/dev/null || true)

  if [ -n "$after_id" ] && [ "$before_id" != "$after_id" ]; then
    echo "Imagem atualizada: $service"
    CHANGED_SERVICES="$CHANGED_SERVICES $service"
  fi
done

# Jellyfin depende do mount do rclone. Se a imagem do rclone mudar, recria
# ambos juntos para Jellyfin aguardar o mount ficar saudável novamente.
case " $CHANGED_SERVICES " in
  *" rclone-biblioteca "*)
    case " $DEPLOYED_SERVICES " in
      *" jellyfin "*)
        case " $CHANGED_SERVICES " in
          *" jellyfin "*) ;;
          *) CHANGED_SERVICES="$CHANGED_SERVICES jellyfin" ;;
        esac
        ;;
    esac
    ;;
esac

if [ -n "$CHANGED_SERVICES" ]; then
  # Desmonta apenas um mount FUSE do rclone que tenha ficado preso no host,
  # antes de propagar a recriação do container.
  case " $CHANGED_SERVICES " in
    *" rclone-biblioteca "*)
      mount_path=$(compose config --format json | python3 -c \
        'import json,sys; d=json.load(sys.stdin); v=d["services"].get("rclone-biblioteca",{}).get("volumes",[]); print(next((x["source"] for x in v if x.get("target")=="/media/onedrive"), ""))')
      if [ -n "$mount_path" ] && command -v findmnt >/dev/null 2>&1 && command -v fusermount3 >/dev/null 2>&1; then
        mount_info=$(findmnt -rn -T "$mount_path" -o TARGET,FSTYPE 2>/dev/null || true)
        case "$mount_info" in
          "$mount_path fuse"*|"$mount_path fuse.*"*)
            echo "Desmontando mount FUSE antigo em $mount_path..."
            fusermount3 -uz "$mount_path" || true
            ;;
        esac
      fi
      ;;
  esac

  case " $CHANGED_SERVICES " in
    *" rclone-biblioteca "*)
      echo "Recriando rclone-biblioteca e aguardando o mount ficar saudável..."
      compose up -d --no-deps --force-recreate --wait --wait-timeout 180 rclone-biblioteca
      REMAINING_SERVICES=
      for service in $CHANGED_SERVICES; do
        [ "$service" = rclone-biblioteca ] || REMAINING_SERVICES="$REMAINING_SERVICES $service"
      done
      CHANGED_SERVICES=$REMAINING_SERVICES
      ;;
  esac

  if [ -n "$CHANGED_SERVICES" ]; then
    echo "Recriando serviços com imagem nova:$CHANGED_SERVICES"
    # Só os serviços selecionados são recriados; os demais continuam intactos.
    compose up -d --no-deps --force-recreate --wait --wait-timeout 180 $CHANGED_SERVICES
  fi
else
  echo "Todas as imagens implantadas já estão atualizadas. Nenhum container foi recriado."
fi

echo "Removendo imagens dangling e cache de build sem uso..."
docker system prune --force

echo "Atualização concluída."
