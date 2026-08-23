FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

RUN npm run build

# Copy email templates to production build folder
RUN mkdir -p /app/build/mails && \
    cp -r /app/src/mails/* /app/build/mails/

EXPOSE 5000

CMD ["npm", "start"]