FROM node:lts AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

FROM node:lts AS production
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
COPY --from=build /app/package-lock.json ./
RUN npm ci --omit=dev

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3100

VOLUME ["/overwatch-data"]
EXPOSE 3100
CMD ["node", "dist/overwatchai.cjs", "start", "--no-open"]
