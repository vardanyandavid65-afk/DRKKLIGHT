FROM node:18-alpine

WORKDIR /app

COPY server/package*.json ./
RUN npm install

COPY locales /locales
COPY server/ .

EXPOSE 6001

CMD ["node", "index.js"]
