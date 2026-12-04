#!/usr/bin/env node
import { main } from '../src/cli.js';

main(process.argv.slice(2)).then(
  (code) => {
    if (typeof code === 'number') process.exitCode = code;
  },
  (err) => {
    console.error(`✖ ${err.message}`);
    if (process.env.TOKRAY_DEBUG) console.error(err.stack);
    process.exitCode = 1;
  },
);
