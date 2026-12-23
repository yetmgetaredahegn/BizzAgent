FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Both are fixed at build time (docs/ops/RUNBOOK.md).
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_API_MODE=http BIZZAGENT_API_URL=http://backend:8000 \
    BIZZAGENT_STANDALONE=1
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
