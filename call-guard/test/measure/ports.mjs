// Loaded with --import: connections to the shared devnet's ports go to the ports of test/measure/lace.ts's own one. For what has the ports written in and is sealed (lab/t3/devnet.ts).
import net from 'node:net';
const to = new Map((process.env.PORT_MAP ?? '').split(',').filter(Boolean).map((x) => x.split(':').map(Number))), real = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...a) { const o = Array.isArray(a[0]) ? a[0][0] : a[0]; if (o && typeof o === 'object' && to.has(Number(o.port))) { const p = { ...o, port: to.get(Number(o.port)) }; if (Array.isArray(a[0])) a[0][0] = p; else a[0] = p; } return real.apply(this, a); };
