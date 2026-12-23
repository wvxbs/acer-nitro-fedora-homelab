FROM node:lts-alpine

WORKDIR /app

RUN npm install -g yarn

COPY package*.json ./

RUN yarn install

COPY . .

RUN yarn run build --webpack \
    && test -f .next/standalone/server.js \
    && if [ -d public ]; then cp -r public .next/standalone/; fi \
    && if [ -d .next/static ]; then mkdir -p .next/standalone/.next && cp -r .next/static .next/standalone/.next/; fi

ENV HOSTNAME="0.0.0.0"
ENV PORT=3000

EXPOSE 3000

CMD ["node", ".next/standalone/server.js"]
