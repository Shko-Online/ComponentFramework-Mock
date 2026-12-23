/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

type ConditionExpression = ComponentFramework.PropertyHelper.DataSetApi.ConditionExpression;
type FilterExpression = ComponentFramework.PropertyHelper.DataSetApi.FilterExpression;
type SortStatus = ComponentFramework.PropertyHelper.DataSetApi.SortStatus;
type Row = { [column: string]: any };
type Condition = (value: any, expected: string, expectedValues: string[]) => boolean;

const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

/** Lookups are compared by their id in the filters and by their name in the sorting */
const toComparable = (value: any, lookupKey: 'id' | 'name') =>
    typeof value === 'object' && value !== null && !(value instanceof Date) && 'id' in value ? value[lookupKey] : value;

/** A date without a time is a local date, not a UTC one */
const toDate = (value: any) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);

const toText = (value: any): string => (typeof value === 'object' ? JSON.stringify(value) : `${value}`);

/** Dataverse ignores the case */
const compareText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' });

const compareWithText = (value: any, expected: string): number => {
    if (value instanceof Date) return value.getTime() - toDate(expected).getTime();
    if (typeof value === 'number') return value - Number(expected);
    if (typeof value === 'boolean') return Number(value) - Number(expected === 'true' || expected === '1');
    return compareText(toText(value), expected);
};

const like = (value: any, pattern: string) =>
    new RegExp(
        `^${pattern
            .replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
            .replace(/%/g, '.*')
            .replace(/_/g, '.')}$`,
        'is',
    ).test(`${value}`);

const startOfDay = (date: Date, days = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** A condition on the period that starts at the first date and ends before the second one */
const between =
    (getPeriod: (now: Date, amount: number) => [start: Date, end: Date]): Condition =>
    (value, expected) => {
        const [start, end] = getPeriod(new Date(), Number(expected));
        const date = toDate(value);
        return date >= start && date < end;
    };

/**
 * The conditions of https://learn.microsoft.com/en-us/dotnet/api/microsoft.xrm.sdk.query.conditionoperator
 * that can be evaluated without the fiscal year settings or a hierarchy.
 */
const conditions: { [conditionOperator: number]: Condition } = {
    0: (value, expected) => compareWithText(value, expected) === 0,
    1: (value, expected) => compareWithText(value, expected) !== 0,
    2: (value, expected) => compareWithText(value, expected) > 0,
    3: (value, expected) => compareWithText(value, expected) < 0,
    4: (value, expected) => compareWithText(value, expected) >= 0,
    5: (value, expected) => compareWithText(value, expected) <= 0,
    6: like,
    8: (value, _expected, expectedValues) => expectedValues.some((expected) => compareWithText(value, expected) === 0),
    14: between((now) => [startOfDay(now, -1), startOfDay(now)]),
    15: between((now) => [startOfDay(now), startOfDay(now, 1)]),
    16: between((now) => [startOfDay(now, 1), startOfDay(now, 2)]),
    17: between((now) => [startOfDay(now, -7), now]),
    18: between((now) => [now, startOfDay(now, 8)]),
    19: between((now) => [startOfDay(now, -now.getDay() - 7), startOfDay(now, -now.getDay())]),
    20: between((now) => [startOfDay(now, -now.getDay()), startOfDay(now, 7 - now.getDay())]),
    22: between((now) => [
        new Date(now.getFullYear(), now.getMonth() - 1, 1),
        new Date(now.getFullYear(), now.getMonth(), 1),
    ]),
    23: between((now) => [
        new Date(now.getFullYear(), now.getMonth(), 1),
        new Date(now.getFullYear(), now.getMonth() + 1, 1),
    ]),
    25: (value, expected) => startOfDay(toDate(value)).getTime() === startOfDay(toDate(expected)).getTime(),
    26: (value, expected) => startOfDay(toDate(value)) <= startOfDay(toDate(expected)),
    27: (value, expected) => startOfDay(toDate(value)) >= startOfDay(toDate(expected)),
    28: between((now) => [new Date(now.getFullYear() - 1, 0, 1), new Date(now.getFullYear(), 0, 1)]),
    29: between((now) => [new Date(now.getFullYear(), 0, 1), new Date(now.getFullYear() + 1, 0, 1)]),
    33: between((now, days) => [startOfDay(now, -days), now]),
    34: between((now, days) => [now, startOfDay(now, days + 1)]),
    37: between((now, months) => [new Date(now.getFullYear(), now.getMonth() - months, now.getDate()), now]),
    38: between((now, months) => [now, new Date(now.getFullYear(), now.getMonth() + months, now.getDate() + 1)]),
    49: (value, expected) => `${value}`.toLowerCase().includes(expected.toLowerCase()),
    87: (value, _expected, expectedValues) => [value].flat().some((item) => expectedValues.includes(`${item}`)),
};

const NOT_EQUAL = 1;
const IS_NULL = 12;

const matchesCondition = (row: Row, { attributeName, conditionOperator, value: expected }: ConditionExpression) => {
    const value = toComparable(row[attributeName], 'id');
    if (conditionOperator === IS_NULL) return isEmpty(value);

    const condition = conditions[conditionOperator];
    if (!condition) {
        console.warn(`The filter on '${attributeName}' is ignored: operator ${conditionOperator} is not mocked`);
        return true;
    }
    if (isEmpty(value)) return conditionOperator === NOT_EQUAL;

    const expectedValues = [expected].flat().map((item) => `${item}`);
    return condition(value, expectedValues[0], expectedValues);
};

/**
 * Evaluates the filter of a dataset on a row.
 */
export const matchesFilter = (row: Row, filter: FilterExpression): boolean => {
    const results = [
        ...(filter.conditions ?? []).map((condition) => () => matchesCondition(row, condition)),
        ...(filter.filters ?? []).map((child) => () => matchesFilter(row, child)),
    ];
    if (results.length === 0) return true;
    return filter.filterOperator === 1 ? results.some((matches) => matches()) : results.every((matches) => matches());
};

const compareValues = (value1: any, value2: any): number => {
    const a = toComparable(value1, 'name');
    const b = toComparable(value2, 'name');
    if (isEmpty(a) || isEmpty(b)) return Number(isEmpty(b)) - Number(isEmpty(a));
    const difference = Number(a) - Number(b);
    return typeof a === 'string' || typeof b === 'string' || Number.isNaN(difference)
        ? compareText(toText(a), toText(b))
        : difference;
};

/**
 * Returns the rows ordered by every column of the sorting of a dataset. Empty values are the lowest.
 */
export const sortRows = <T extends Row>(rows: T[], sorting: SortStatus[]): T[] =>
    [...rows].sort((row1, row2) => {
        for (const { name, sortDirection } of sorting) {
            const result = compareValues(row1[name], row2[name]);
            if (result !== 0 && sortDirection !== -1) return sortDirection === 1 ? -result : result;
        }
        return 0;
    });
