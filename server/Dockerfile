FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 FAHHEM_CACHE_DIR=/app/cache
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force \
    && mkdir -p /app/cache && chown node:node /app/cache && chmod 700 /app/cache
COPY server.js ./
COPY routes/ ./routes/
COPY services/ ./services/
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=5 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health',{signal:AbortSignal.timeout(3000)}).then(async r=>{if(!r.ok||(await r.json()).status!=='ok')process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]
