import { defineConfig } from 'orval';

// Generates a typed fetch client + TanStack Query hooks from the backend
// contract (ADR-0003/0004). Output is gitignored and regenerated.
export default defineConfig({
  todo: {
    input: '../backend/openapi.yaml',
    output: {
      mode: 'single',
      target: 'src/api/generated/todoApi.ts',
      client: 'react-query',
      clean: true,
      override: {
        // Custom axios instance: throws on non-2xx and returns the body directly.
        mutator: { path: 'src/api/mutator.ts', name: 'customAxios' },
      },
    },
  },
});
