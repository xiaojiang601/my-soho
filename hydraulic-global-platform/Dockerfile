FROM node:24-bookworm AS build
WORKDIR /app
COPY . .
ARG VITE_API
RUN npm ci --ignore-scripts && node_modules/.bin/prisma generate --schema apps/api/prisma/schema.prisma && npm run build
FROM nginx:alpine AS admin
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html
FROM build AS service
USER node
CMD ["node","apps/api/dist/main.js"]
