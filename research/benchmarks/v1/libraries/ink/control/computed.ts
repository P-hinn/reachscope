import * as ink from '@reach-lab/ink';
export function run(key:'paint'|'erase'='paint') { return ink[key]('blue'); }
