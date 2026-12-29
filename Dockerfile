FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 BUILD_STANDALONE=1
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN npm ci
COPY . .
# Public settings are fixed when the app is built. Never pass a secret here.
ARG NEXT_PUBLIC_USE_MOCK=false
ARG FILE_ORIGIN=
RUN NEXT_PUBLIC_USE_MOCK=$NEXT_PUBLIC_USE_MOCK FILE_ORIGIN=$FILE_ORIGIN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# The server brings the database up to date when it starts.
COPY --from=build --chown=node:node /app/drizzle ./drizzle
# Fonts for the PDFs.
COPY --from=build --chown=node:node /app/assets ./assets
# IDs, slips, receipts and photos. Mount a volume here, or every new release starts without them.
RUN mkdir -p /data/uploads && chown node:node /data/uploads
ENV UPLOADS_DIR=/data/uploads
VOLUME /data/uploads
USER node
EXPOSE 3000
CMD ["node", "server.js"]
