import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync } from 'node:fs';
import { pageRoutes } from './src/page-routes.ts';
import { teacherDev } from './scripts/teacher-dev.ts';

const pages = readdirSync(new URL('./pages/', import.meta.url)).filter(file => file.endsWith('.html')).sort();

export default defineConfig(({ command, mode }) => ({
  base: process.env.VITE_BASE_PATH || '/',
  publicDir: false,
  // Local art/browser QA files include locked Windows profile databases.
  server: {
    port: 4195,
    strictPort: true,
    watch: { ignored: ['**/.art-output/**'] },
    fs: { deny: ['.env', '.env.*', '.dev.vars*', '*.{crt,pem}', '**/.git/**', '**/.netlify/**', '**/.wrangler/**', '**/src/worker/**', '**/scripts/teacher-dev.ts'] },
  },
  plugins: [react(), ...(command === 'serve' ? [teacherDev(loadEnv(mode, process.cwd(), 'TEACHER_'))] : []), {
    name: 'public-page-urls',
    configureServer(server) {
      const base = server.config.base;
      server.middlewares.use((req, res, next) => {
        if (!req.url || !['GET', 'HEAD'].includes(req.method || '')) return next();
        const url = new URL(req.url, 'http://localhost');
        for (const [id, route] of Object.entries(pageRoutes)) {
          if (url.pathname === base + route.slice(0, -1)) {
            res.writeHead(308, { Location: base + route + url.search });
            return res.end();
          }
          if ([base + route, base + route + 'index.html', base + 'pages/' + id + '/'].includes(url.pathname)) {
            req.url = base + 'pages/' + id + '.html' + url.search;
            break;
          }
        }
        next();
      });
    },
  }, {
    name: 'homepage-module-boundary',
    generateBundle(_options, bundle) {
      const visited = new Set<string>();
      const inspect = (fileName: string) => {
        if (visited.has(fileName)) return;
        visited.add(fileName);
        const output = bundle[fileName];
        if (!output || output.type !== 'chunk') return;
        const forbidden = Object.keys(output.modules).filter(id => /(?:pixi|firebase|assets\/js\/|src\/(?:games|lessons|content)\/|src\/app\/(?:Activities|TeacherTools))/i.test(id.replaceAll('\\', '/')));
        if (forbidden.length) this.error(`首頁不應包含遊戲模組：${forbidden.join(', ')}`);
        output.imports.forEach(inspect);
      };
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk' && output.isEntry && output.facadeModuleId?.replaceAll('\\', '/').endsWith('/index.html')) inspect(output.fileName);
      }
    },
  }],
  build: {
    assetsDir: 'app-assets',
    rollupOptions: { input: ['index.html', ...pages.map(file => `pages/${file}`)] },
  },
}));
