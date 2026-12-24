# Acer Nitro Fedora Homelab

Repositório dos serviços do homelab mantidos em Docker Compose, da dashboard e do coletor de métricas do host.

## Componentes

- `compose/docker-compose.yml`: serviços e configurações dos containers.
- `compose/.env.example`: modelo público das variáveis do Compose e do mapa opcional de credenciais da dashboard.
- `compose/config.example.json`: modelo público da configuração declarativa da dashboard, hosts de métricas e volumes.
- `compose/.env` e `compose/config.json`: configuração privada da instalação, ignorada pelo Git e compartilhada pelo Compose, dashboard e coletor.
- `containers/dashboard/`: aplicação web e configuração de desenvolvimento.
- `scripts/metrics_agent.py`: coletor do host, exposto na porta 9108 e protegido pelo token do `config.json`.
- `containers/rclone-biblioteca/`: imagem auxiliar construída pelo serviço `rclone-biblioteca` no Compose.

O `rclone-biblioteca` monta a pasta remota em `ONEDRIVE_MOUNT_PATH`, definida no host. `RCLONE_CONFIG_PATH` pode apontar para o arquivo `rclone.conf` ou para a pasta que contém esse arquivo; a montagem é somente para leitura. O mount FUSE é somente leitura; o Jellyfin recebe apenas essa pasta e só inicia depois que o healthcheck confirmar o mount.

Os dados repetidos da instalação ficam em arrays no `compose/config.json`: serviços, hosts de métricas, compartilhamentos SMB e volumes do Time Machine. O `.env` contém valores consumidos pelo Compose e um único mapa opcional de credenciais da dashboard. Copie `compose/.env.example` para `.env` e `compose/config.example.json` para `config.json`; mantenha os dois arquivos privados no servidor.

Não adicione variáveis como `DASHBOARD_SERVICE_*`, `HOST_METRICS_URL2` ou `TIME_MACHINE_VOLUME_1_*`. Para adicionar um serviço, host, compartilhamento ou backup, edite o array correspondente em `config.json`.

## Operação

```sh
docker compose --env-file compose/.env -f compose/docker-compose.yml --profile ops config --quiet
docker compose --env-file compose/.env -f compose/docker-compose.yml --profile ops up -d
```

Para desenvolvimento da dashboard, use a mesma configuração:

```sh
docker compose --env-file compose/.env -f containers/dashboard/docker-compose.yaml up
```

O coletor precisa rodar no host com `HOMELAB_CONFIG_FILE` apontando para o mesmo `config.json` usado pela instalação. A dashboard descobre os hosts e o token diretamente desse arquivo.

### Métricas dos serviços

A dashboard mostra no Monitoramento somente métricas próprias que o serviço expõe. O `config.example.json` já demonstra os serviços compatíveis; o card só aparece quando a API correspondente retorna dados úteis. Jellyfin e go2rtc têm consultas públicas; sessões do Jellyfin, Home Assistant, AdGuard Home, Portainer e Transmission podem exigir autenticação.

Para habilitar essas integrações, adicione um único mapa JSON ao `compose/.env` privado:

```dotenv
SERVICE_METRICS_TOKENS='{"Jellyfin":"TOKEN_DO_JELLYFIN","Home Assistant":"TOKEN_LONG_LIVED_DO_HOME_ASSISTANT","Portainer":"TOKEN_DA_API","Transmission":{"username":"USUARIO","password":"SENHA"}}'
```

Para o AdGuard Home, use credenciais no mesmo mapa. O Transmission usa o mesmo formato de usuário e senha:

```dotenv
SERVICE_METRICS_TOKENS='{"AdGuard Home":{"username":"USUARIO","password":"SENHA"}}'
```

Onde gerar cada credencial:

- Jellyfin: painel administrativo → `API Keys` → `+`.
- Home Assistant: perfil do usuário → `Long-Lived Access Tokens` → `Create Token`.
- Portainer: menu do usuário → `My account` → `Access tokens` → `Add access token`.
- AdGuard Home: `Settings` → `Users`; use o usuário e a senha da interface.
- Transmission: `Preferences` → `Remote` → habilite autenticação e use usuário/senha.

Os tokens ficam somente no ambiente do container da dashboard e não são enviados ao navegador. Depois de alterar o `.env`, recrie a dashboard.

Para atualizar e recriar toda a stack, execute `./scripts/update-containers.sh`. O script pede confirmação, atualiza imagens, reconstrói serviços locais, aguarda os serviços iniciarem e executa `docker system prune -a`. Ele não remove volumes. A operação também inicia os perfis sob demanda, incluindo Minecraft, IoT e Waydroid.

## Dashboard

Consulte [`containers/dashboard/README.md`](containers/dashboard/README.md) para desenvolvimento local. A imagem de produção é publicada pelo workflow em `.github/workflows/publish-dashboard.yml`.
