import { split } from '@demo/shared';
const parse = require('minimist');
export const groups = split([1, 2, 3], 2);
export const options = parse(['--color']);
