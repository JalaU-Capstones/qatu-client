# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=26
ARG NGINX_VERSION=1.29

# ── Stage 1: deps ───────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS deps
WORKDIR /app
RUN chown node:node /app
ENV HUSKY=0
RUN npm install -g corepack && corepack enable && corepack prepare pnpm@11 --activate
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
USER node
RUN pnpm install --frozen-lockfile

# ── Stage 2: build ──────────────────────────────────────────────────────────
# VITE_API_BASE_URL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY are injected
# at container startup into /usr/share/nginx/html/config.js instead of being
# baked into the Vite bundle.
FROM deps AS build
COPY --chown=node:node . .
RUN pnpm build

# ── Stage 3: development ────────────────────────────────────────────────────
FROM build AS development
USER node
ENV HOST=0.0.0.0
EXPOSE 5173
CMD ["pnpm", "dev", "--host", "0.0.0.0"]

# ── Stage 4: runtime ────────────────────────────────────────────────────────
FROM nginx:${NGINX_VERSION}-alpine AS runtime
RUN apk add --no-cache jq
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chmod=755 docker/05-validate-storage-host.sh /docker-entrypoint.d/05-validate-storage-host.sh
COPY --chmod=755 docker/40-generate-config.sh /docker-entrypoint.d/40-generate-config.sh
RUN mkdir -p /etc/nginx/conf.d /var/cache/nginx/{client_temp,proxy_temp,fastcgi_temp,uwsgi_temp,scgi_temp} \
    && rm -f /etc/nginx/conf.d/default.conf \
    && chown -R nginx:nginx /etc/nginx/conf.d /var/cache/nginx /var/run /var/log/nginx \
    && touch /var/run/nginx.pid \
    && chown nginx:nginx /var/run/nginx.pid
COPY --from=build --chown=nginx:nginx /app/dist /usr/share/nginx/html
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["nginx", "-g", "daemon off;"]