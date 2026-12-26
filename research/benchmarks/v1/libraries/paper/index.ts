export const paint = (value: string) => value.toUpperCase();
export const wrap = (value:string) => '(' + value + ')';
export function echo<T>(value:T): T { return value; }
