# syntax=docker/dockerfile:1

# 1) Build the frontend. Same-origin deployment => VITE_API_URL empty => relative API calls.
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build
# The same screens for MemoChat, the Android app (live updates, see frontend/src/lib/appUpdate.ts):
# API at https://DOMAIN, zipped with its version into app-bundle/ (served under /app/). No DOMAIN: none.
ARG DOMAIN=""
RUN mkdir -p app-bundle && if [ -n "$DOMAIN" ]; then \
      apk add --no-cache zip >/dev/null && \
      VITE_API_URL="https://$DOMAIN" npx vite build --outDir dist-app && \
      node scripts/app-bundle.mjs dist-app app-bundle; \
    fi

# 2) Build the backend, embedding the frontend build as static resources.
FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /app/backend
COPY backend/pom.xml ./
COPY backend/src ./src
COPY --from=frontend /app/frontend/dist ./src/main/resources/static
COPY --from=frontend /app/frontend/app-bundle ./src/main/resources/static/app
RUN mvn -q -B -DskipTests package

# 3) Runtime: a small JRE image serving both the SPA and the API.
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=backend /app/backend/target/*.jar app.jar
# Where the addresses are, for the security console (guard/GeoIp): DB-IP's free « IP to City Lite »
# (CC BY 4.0, https://db-ip.com), this month's or, early in the month, last month's; fetched again at
# each build. Unreachable: the build goes on and the console shows no places.
RUN mkdir -p /app/geo && cd /app/geo && \
    for m in "$(date -u +%Y-%m)" "$(date -u -d "$(date -u +%Y-%m-01) -1 day" +%Y-%m)"; do \
      if curl -fsSL --retry 2 --max-time 300 -o city.mmdb.gz "https://download.db-ip.com/free/dbip-city-lite-$m.mmdb.gz" \
         && gunzip -f city.mmdb.gz; then mv city.mmdb dbip-city-lite.mmdb; echo "DB-IP $m"; break; fi; \
      rm -f city.mmdb.gz city.mmdb; \
    done; \
    [ -f dbip-city-lite.mmdb ] || echo "DB-IP unreachable: no places in the console"
ENV MEMOCAT_STORAGE_PATH=/tmp/memocat-uploads
EXPOSE 8080
# Fits a 512 MB instance with room to spare (measured: ~300 MB at rest, ~330 MB
# serving many photos at once; the app itself needs ~50 MB of heap). The heap is
# capped at 40% (~200 MB); Serial GC, smaller thread stacks, a small code cache
# and the quick compiler only keep the rest of the process small. Above 512 MB
# the host kills the app (502/503 while it restarts). On an out-of-memory error,
# exit so the host restarts it instead of limping along.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=40", "-XX:+UseSerialGC", "-Xss512k", "-XX:ReservedCodeCacheSize=64m", "-XX:MaxMetaspaceSize=192m", "-XX:TieredStopAtLevel=1", "-XX:+ExitOnOutOfMemoryError", "-jar", "/app/app.jar"]
