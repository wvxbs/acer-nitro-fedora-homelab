# Acer Nitro Fedora Homelab

Repositório dos serviços do homelab mantidos em Docker Compose, da dashboard e do coletor de métricas do host.

## Componentes

- `compose/docker-compose.yml`: serviços e configurações dos containers.
- `compose/.env.example`: modelo público das variáveis de configuração.
- `compose/.env`: configuração privada da instalação, ignorada pelo Git e compartilhada pelo Compose, dashboard e coletor.
- `containers/dashboard/`: aplicação web e configuração de desenvolvimento.
- `scripts/metrics_agent.py`: coletor do host, exposto na porta 9108 e protegido por `HOST_METRICS_TOKEN`.
- `containers/rclone-biblioteca/`: imagem auxiliar construída pelo serviço `rclone-biblioteca` no Compose.

O `rclone-biblioteca` monta a pasta remota em `ONEDRIVE_MOUNT_PATH`, definida no host. `RCLONE_CONFIG_PATH` pode apontar para o arquivo `rclone.conf` ou para a pasta que contém esse arquivo; a montagem é somente para leitura. O mount FUSE é somente leitura; o Jellyfin recebe apenas essa pasta e só inicia depois que o healthcheck confirmar o mount.

Toda configuração específica do host fica em `compose/.env`: IP e portas dos serviços, compartilhamento Samba e nomes, IDs, descrições e caminhos dos backups. A dashboard lê esses valores pela API de configuração em runtime. O coletor lê `HOST_METRICS_TOKEN` e os IDs/caminhos de backup do mesmo arquivo; variáveis já definidas pelo systemd têm precedência. O `.env.example` contém somente valores de exemplo. Copie-o uma vez para `compose/.env` e mantenha esse arquivo privado no servidor.

## Operação

```sh
docker compose --env-file compose/.env -f compose/docker-compose.yml config
docker compose --env-file compose/.env -f compose/docker-compose.yml up -d
```

Para desenvolvimento da dashboard, use a mesma configuração:

```sh
docker compose --env-file compose/.env -f containers/dashboard/docker-compose.yaml up
```

O coletor precisa rodar no host com `HOST_METRICS_TOKEN` definido e acessível à dashboard pela URL configurada em `HOST_METRICS_URL`.

Para atualizar e recriar toda a stack, execute `./scripts/update-containers.sh`. O script pede confirmação, atualiza imagens, reconstrói serviços locais, aguarda os serviços iniciarem e executa `docker system prune -a`. Ele não remove volumes. A operação também inicia os perfis sob demanda, incluindo Minecraft, IoT e Waydroid.

## Dashboard

Consulte [`containers/dashboard/README.md`](containers/dashboard/README.md) para desenvolvimento local. A imagem de produção é publicada pelo workflow em `.github/workflows/publish-dashboard.yml`.
