FROM node:22-alpine AS build
WORKDIR /app
ARG DATABASE_URL="postgresql://build:build@localhost:5432/build_db?schema=public"
ENV DATABASE_URL=$DATABASE_URL

COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY tsconfig.json ./
COPY src ./src
RUN npm run prisma:generate
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts

RUN mkdir -p /app/uploads/onboarding && chown -R node:node /app/uploads

USER node
EXPOSE 5000
CMD ["npm", "run", "start:deploy"]
