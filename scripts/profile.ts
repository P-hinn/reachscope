import { measure, methods } from '../packages/benchmark/dist/index.js';
const method = methods.find((name) => name === process.argv[2]);
if (!method) throw new Error('Unknown benchmark method');
process.stdout.write(JSON.stringify(measure(method)));
