const log: string[] = [];
export function paint(value: string) {
  log.push(value);
  return value.trim().toLowerCase();
}
export const reset = () => { log.length = 0; };
export const observations = () => [...log];
export const erase = (value: string) => value.slice(1);
export const palette = { mix: (value: string) => 'mixed ' + value, paint: (value:string) => value };
export const useColor = (value: string) => value.toUpperCase();
export const InkCard = { name: 'InkCard' };
export class Brush {
  color: string;
  constructor(color: string) { this.color = color; }
  sample() { return this.color; }
}
export function makeTools(useInk: boolean) {
  return { paint: useInk ? paint : erase };
}
export default function brush(value:string) { return '[' + value + ']'; }
