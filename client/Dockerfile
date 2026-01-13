FROM node:20-alpine

WORKDIR /app

COPY client/package*.json ./
RUN npm install

COPY client/ .

RUN npm run build

RUN npm install -g serve

EXPOSE 6000

CMD ["serve", "-s", "dist", "-l", "6000", "-n"]
