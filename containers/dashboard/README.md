# Dashboard

A configuração específica do servidor vem de `compose/config.json`, sem valores de host embutidos no código ou no build da imagem. O `.env` contém apenas os caminhos necessários para montar o arquivo no Compose.

Na raiz do repositório, prepare o arquivo privado uma vez e suba o modo de desenvolvimento:

```sh
cp compose/.env.example compose/.env
cp compose/config.example.json compose/config.json
docker compose --env-file compose/.env -f containers/dashboard/docker-compose.yaml up
```

Edite os arrays de `compose/config.json` para cada instalação. O mesmo arquivo é montado no Compose de produção, no ambiente de desenvolvimento e lido pelo coletor do host. Não replique essa configuração no `.env`.
