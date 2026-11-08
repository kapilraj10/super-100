FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

# the test-only in-memory MongoDB must not download a mongod binary here
ENV MONGOMS_DISABLE_POSTINSTALL=1

RUN npm ci

COPY . .

RUN npm run build

RUN mkdir -p /app/build/mails && \
    cp -r /app/mails/* /app/build/mails/

EXPOSE 5000

CMD ["npm", "start"]