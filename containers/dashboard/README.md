# Dashboard

A configuração específica do servidor vem de `compose/.env`, sem valores de host embutidos no código ou no build da imagem.

Na raiz do repositório, prepare o arquivo privado uma vez e suba o modo de desenvolvimento:

```sh
cp compose/.env.example compose/.env
docker compose --env-file compose/.env -f containers/dashboard/docker-compose.yaml up
```

Edite `compose/.env` para cada instalação. No Compose de produção, o mesmo arquivo é lido com `--env-file`; o coletor do host também carrega dali o token e os IDs/caminhos dos backups.
