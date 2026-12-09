# GnoStudio with the gno toolchain, running in local execution mode.
# Also serves as the execution worker for a Vercel deployment
# (GNOSTUDIO_EXEC_MODE=remote there, pointing at this container).
#
#   docker build -t gnostudio .
#   docker run -p 3000:3000 -e GNOSTUDIO_EXEC_TOKEN=change-me -e GROQ_API_KEY=... gnostudio

# ---- 1. gno toolchain pinned to Onyx's release, module cache seeded ----
FROM golang:1.24-bookworm AS toolchain
ARG GNO_VERSION=v1.8.1-rc.1
ENV GOTOOLCHAIN=auto GNO_VERSION=${GNO_VERSION} GNOHOME=/opt/gno/home
WORKDIR /src
COPY toolchain/ toolchain/
RUN toolchain/install-gno.sh /opt/gno-onyx \
 # gno needs only the standard libraries from GNOROOT at run time
 && mkdir -p /opt/gno/root/gnovm/tests /opt/gno/bin \
 && cp -r /opt/gno-onyx/gnoroot/gnovm/stdlibs /opt/gno/root/gnovm/ \
 && cp -r /opt/gno-onyx/gnoroot/gnovm/tests/stdlibs /opt/gno/root/gnovm/tests/ \
 && cp /opt/gno-onyx/bin/gno /opt/gno-onyx/bin/gnokey /opt/gno/bin/ \
 && /opt/gno/bin/gno version

# ---- 2. Next.js app ----
FROM node:22-bookworm-slim AS app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_PRODUCT_NAME
ARG NEXT_PUBLIC_FORGE_NAME
ARG NEXT_PUBLIC_LENS_NAME
ARG NEXT_PUBLIC_LOGO_URL
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ---- 3. runtime ----
FROM node:22-bookworm-slim
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 \
    GNOSTUDIO_EXEC_MODE=local \
    GNO_BIN=/opt/gno/bin/gno GNOROOT=/opt/gno/root GNOHOME=/opt/gno/home
# CA roots for gno fetching packages over HTTPS (node bundles its own).
COPY --from=toolchain /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=toolchain /opt/gno/ /opt/gno/
RUN chown -R node:node /opt/gno/home
WORKDIR /app
COPY --from=app --chown=node:node /app/.next/standalone ./
COPY --from=app --chown=node:node /app/.next/static ./.next/static
COPY --from=app --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
