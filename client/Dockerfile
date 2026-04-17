FROM node:20-alpine

WORKDIR /app

COPY client/package*.json ./
RUN npm install

COPY client/ .
COPY locales/ ../locales/

ARG VITE_API_URL
ENV VITE_API_URL=${VITE_API_URL}

RUN npm run build

RUN npm install -g serve

EXPOSE 6000

CMD ["serve", "-s", "dist", "-l", "6000", "-n"]
