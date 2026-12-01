# Match the Playwright package version to the browser binaries in this image.
FROM mcr.microsoft.com/playwright:v1.58.0-noble

WORKDIR /app
ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
ENV OPEN_BROWSER=0

COPY package.json ./
# tsx is used by npm start and is currently declared as a dev dependency.
RUN npm install --include=dev --no-audit --no-fund

COPY src ./src
COPY social ./social
COPY web ./web
COPY tsconfig.json ./
RUN npm run build:social
EXPOSE 8080
CMD ["node", "--import", "tsx", "src/supervisor.ts"]
