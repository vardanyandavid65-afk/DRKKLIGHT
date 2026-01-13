FROM node:18-alpine

WORKDIR /app

RUN apk add --no-cache netcat-openbsd

COPY server/package*.json ./
RUN npm install

COPY locales /locales
COPY server/ .

RUN chmod +x docker-entrypoint.sh

EXPOSE 6001

CMD ["./docker-entrypoint.sh"]
