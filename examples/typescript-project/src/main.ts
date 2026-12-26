import { pages } from '@utils';
import * as tools from 'lodash';
import type { ParsedArgs } from 'minimist';

const split = pages;
export function preview(items: number[], key: string, args: ParsedArgs) {
  const groups = split(items, 2);
  const selected = tools[key as keyof typeof tools];
  return { groups, selected, args };
}
