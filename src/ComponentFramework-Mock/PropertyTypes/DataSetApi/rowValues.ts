/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

export type Row = { [column: string]: any };

export const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

/**
 * The text two columns are joined with: the id of a lookup, without the braces and the case of the ids.
 */
export const toKey = (value: any): string | undefined => {
    if (isEmpty(value)) return undefined;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') return toKey(value.id ?? value.guid);
    return `${value}`.replace(/^\{(.*)\}$/, '$1').toLowerCase();
};
