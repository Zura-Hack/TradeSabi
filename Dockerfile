FROM node:24-slim

WORKDIR /app

# The webhook only needs express; the Next frontend is deployed separately on Pages.
RUN npm install --no-save express@4.21.2

COPY server ./server

ENV NODE_ENV=production \
    PORT=8080 \
    DB_PATH=/data/tradesabi.db

EXPOSE 8080

CMD ["node", "server/index.mjs"]
