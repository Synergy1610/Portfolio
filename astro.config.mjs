import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://soorya.runs-on.dev',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
});
