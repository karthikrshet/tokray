// Preload (`node --require`) that makes ANY network access fail loudly.
// Used by tests/trust.test.js to prove tokray never talks to the network.
'use strict';
const blocked = [];
function block(name) {
  return function () {
    blocked.push(name);
    process.stderr.write(`TOKRAY_NETWORK_BLOCKED: ${name}\n`);
    process.exitCode = 99;
    throw new Error(`Network access blocked in test: ${name}`);
  };
}
const patch = (mod, names, label) => {
  const m = require(mod);
  for (const n of names) if (typeof m[n] === 'function') m[n] = block(`${label}.${n}`);
  return m;
};
patch('node:net', ['connect', 'createConnection', 'createServer'], 'net');
require('node:net').Socket.prototype.connect = block('net.Socket.connect');
patch('node:tls', ['connect'], 'tls');
patch('node:http', ['request', 'get', 'createServer'], 'http');
patch('node:https', ['request', 'get', 'createServer'], 'https');
patch('node:dns', ['lookup', 'resolve', 'resolve4', 'resolve6'], 'dns');
patch('node:dgram', ['createSocket'], 'dgram');
globalThis.fetch = block('fetch');
if (globalThis.WebSocket) globalThis.WebSocket = block('WebSocket');
// Make the patched CommonJS exports visible to ESM `import { request } from 'node:http'`.
require('node:module').syncBuiltinESMExports();
process.on('exit', () => {
  if (blocked.length) process.exitCode = 99;
});
