# Acer Nitro Fedora Homelab

Repositório dos serviços do homelab mantidos em Docker Compose, da dashboard e do coletor de métricas do host.

## Componentes

- `compose/docker-compose.yml`: serviços e configurações dos containers.
- `compose/.env.example`: variáveis de ambiente esperadas pelo Compose. Copie para `compose/.env` e ajuste os valores no host.
- `dashboard/`: aplicação web e configuração de desenvolvimento.
- `scripts/metrics_agent.py`: coletor do host, exposto na porta 9108 e protegido por `HOST_METRICS_TOKEN`.
- `containers/rclone-biblioteca/`: imagem auxiliar construída pelo serviço `rclone-biblioteca` no Compose.

O `rclone-biblioteca` monta a pasta remota em `ONEDRIVE_MOUNT_PATH`, definida no host. `RCLONE_CONFIG_PATH` pode apontar para o arquivo `rclone.conf` ou para a pasta que contém esse arquivo; a montagem é somente para leitura. O mount FUSE é somente leitura; o Jellyfin recebe apenas essa pasta e só inicia depois que o healthcheck confirmar o mount.

Os endereços em `dashboard/public/services.json` e `dashboard/public/samba.json` usam o IP reservado para documentação `192.0.2.10`. Troque pelo endereço do seu servidor antes de usar a dashboard. Para os backups, ajuste `dashboard/public/time-machine.json` e defina `NITRO_TIME_MACHINE_ID_1`, `NITRO_TIME_MACHINE_PATH_1`, `NITRO_TIME_MACHINE_ID_2` e `NITRO_TIME_MACHINE_PATH_2` no serviço do coletor, mantendo os IDs alinhados.

## Operação

```sh
docker compose --env-file compose/.env -f compose/docker-compose.yml config
docker compose --env-file compose/.env -f compose/docker-compose.yml up -d
```

O coletor precisa rodar no host com `HOST_METRICS_TOKEN` definido e acessível à dashboard pela URL configurada em `HOST_METRICS_URL`.

Para atualizar e recriar toda a stack, execute `./scripts/update-containers.sh`. O script pede confirmação, atualiza imagens, reconstrói serviços locais, aguarda os serviços iniciarem e executa `docker system prune -a`. Ele não remove volumes. A operação também inicia os perfis sob demanda, incluindo Minecraft, IoT e Waydroid.

## Dashboard

Consulte [`dashboard/README.md`](dashboard/README.md) para desenvolvimento local. A imagem de produção é publicada pelo workflow em `.github/workflows/publish-dashboard.yml`.
