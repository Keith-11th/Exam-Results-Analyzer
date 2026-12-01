# Stage 1: Build the React frontend with Vite
FROM node:20-alpine AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Bundle built frontend into Spring Boot static resources and package JAR
FROM eclipse-temurin:17-jdk-jammy AS backend-build
WORKDIR /build/backend
COPY backend/ ./
COPY --from=frontend-build /build/frontend/dist ./src/main/resources/static
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw -B package -DskipTests

# Stage 3: Minimal runtime with Java 17 JRE + Python 3
FROM eclipse-temurin:17-jre-jammy
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=backend-build /build/backend/target/backend-0.0.1-SNAPSHOT.jar /app/app.jar
COPY analytics/analyze.py /app/analytics/analyze.py

ENV SPRING_PROFILES_ACTIVE=prod
ENV PORT=8080
EXPOSE 8080

# Cap JVM heap so it runs comfortably within Render's 512 MB free tier
ENTRYPOINT ["java", "-Xmx256m", "-XX:+UseSerialGC", "-jar", "/app/app.jar"]
