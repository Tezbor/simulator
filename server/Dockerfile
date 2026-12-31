# Node runs the TypeScript files as they are; there is no build step.
FROM public.ecr.aws/docker/library/node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY src ./src
COPY page ./page
# the words no name may have, if they were put here (names.ts); they are not in the public repository
COPY rude.tx[t] ./
USER node
EXPOSE 8080
CMD ["node", "src/main.ts"]
