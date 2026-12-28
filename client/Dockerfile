FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public/ ./public/
COPY src/ ./src/
# Vite variables are PUBLIC and frozen into the bundle. Never pass server secrets.
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_PUBLISHABLE_KEY=""
ARG VITE_REQUIRE_ACCOUNTS=false
ENV VITE_API_URL=""
# Reject a mistaken modern secret or legacy service-role JWT before building.
RUN node -e 'const k=process.env.VITE_SUPABASE_PUBLISHABLE_KEY||""; let role; try {role=JSON.parse(Buffer.from(k.split(".")[1]||"","base64url")).role} catch {} if(k.startsWith("sb_secret_")||role==="service_role") {console.error("Use a public Supabase key, never a server secret."); process.exit(1)}' \
    && npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=5 \
    CMD wget -q -T 3 -O /dev/null http://127.0.0.1:8080/api/health || exit 1
