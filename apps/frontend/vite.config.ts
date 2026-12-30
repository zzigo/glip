import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, loadEnv } from 'vite';
import { existsSync, readFileSync } from 'node:fs';

// Dev proxy — apunta /api/* y /audio/* al VPS remoto para correr el frontend localmente.
// En producción, Caddy maneja todo esto en el VPS.
//
// Configura la URL del VPS en .env.development (no commiteado):
//   VITE_VPS=https://glip.zztt.org        ← dominio público
//   VITE_VPS=http://localhost:8000         ← SSH tunnel (más rápido)
//   VITE_VPS_PB=http://localhost:8090      ← PocketBase via tunnel

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), '');
	const vps   = env.VITE_VPS    || 'https://glip.zztt.org';
	const vps_pb = env.VITE_VPS_PB || vps;
	const isTunnel = vps.startsWith('http://localhost');

	return {
		plugins: [
			sveltekit(),
			// The recorded timpani of a syNo folder beside this one: on the server they are behind syNo's sign-in.
			{
				name: 'local-timpani',
				apply: 'serve',
				configureServer(server) {
					server.middlewares.use('/local-timpani', (req, res) => {
						const name = req.url?.match(/^\/([\w-]+\.(?:ogg|json))$/)?.[1], file = `../../../../26-syno-web/output/timpani-bank/${name}`;
						if (!name || !existsSync(file)) { res.statusCode = 404; res.end(); return; }
						res.setHeader('content-type', name.endsWith('json') ? 'application/json' : 'audio/ogg'); res.end(readFileSync(file));
					});
				}
			}
		],
		server: {
			port: 5174,
			fs: { allow: ['../../packages'] },
			proxy: {
				'/api':   { target: vps,    changeOrigin: true, secure: !isTunnel },
				'/audio': { target: vps,    changeOrigin: true, secure: !isTunnel },
				'/pb':    { target: vps_pb, changeOrigin: true, secure: !isTunnel },
				'/auth':  { target: 'http://127.0.0.1:4392', changeOrigin: true },
			}
		}
	};
});
