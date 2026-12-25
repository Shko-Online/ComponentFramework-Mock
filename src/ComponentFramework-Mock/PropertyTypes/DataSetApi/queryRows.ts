/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import type { DateRange, MetadataStore } from '../../../ComponentFramework-Mock-Generator/Metadata.db';
import type { Hierarchy } from './hierarchy';
import type { Row } from './rowValues';

import { FiscalCalendar, getDefaultFiscalYearSettings } from '../../../ComponentFramework-Mock-Generator/Metadata.db';
import { getHierarchy, getReferencedTable } from './hierarchy';
import { isEmpty, toKey } from './rowValues';

type ConditionExpression = ComponentFramework.PropertyHelper.DataSetApi.ConditionExpression;
type FilterExpression = ComponentFramework.PropertyHelper.DataSetApi.FilterExpression;
type SortStatus = ComponentFramework.PropertyHelper.DataSetApi.SortStatus;
type Condition = (value: any, expected: string, expectedValues: string[]) => boolean;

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
    (getPeriod: (now: Date, amount: number) => DateRange): Condition =>
    (value, expected) => {
        const [start, end] = getPeriod(new Date(), Number(expected));
        const date = toDate(value);
        return date >= start && date < end;
    };

/**
 * The conditions of https://learn.microsoft.com/en-us/dotnet/api/microsoft.xrm.sdk.query.conditionoperator
 * that only need the value of the column.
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

/** A condition on a period of the fiscal calendar */
type FiscalCondition = (calendar: FiscalCalendar, date: Date, values: number[]) => boolean;

/** The fiscal years or periods, counted from the current one: 0 is the current one and -1 the one before */
const fiscalYears =
    (getFirst: (amount: number) => number, getCount: (amount: number) => number = () => 1): FiscalCondition =>
    (calendar, date, [amount]) => {
        const [start, end] = calendar.getYears(calendar.getYear(new Date()) + getFirst(amount), getCount(amount));
        return date >= start && date < end;
    };
const fiscalPeriods =
    (getFirst: (amount: number) => number, getCount: (amount: number) => number = () => 1): FiscalCondition =>
    (calendar, date, [amount]) => {
        const now = new Date();
        const first = calendar.getPeriod(now) + getFirst(amount);
        const [start, end] = calendar.getPeriods(calendar.getYear(now), first, getCount(amount));
        return date >= start && date < end;
    };

/**
 * The conditions that need the fiscal year settings. The last and next fiscal years and periods
 * don't include the current one, and a period with its year has the values `[period, year]`.
 */
const fiscalConditions: { [conditionOperator: number]: FiscalCondition } = {
    58: fiscalYears(() => 0),
    59: fiscalPeriods(() => 0),
    60: fiscalYears(() => 1),
    61: fiscalPeriods(() => 1),
    62: fiscalYears(() => -1),
    63: fiscalPeriods(() => -1),
    64: fiscalYears(
        (years) => -years,
        (years) => years,
    ),
    65: fiscalPeriods(
        (periods) => -periods,
        (periods) => periods,
    ),
    66: fiscalYears(
        () => 1,
        (years) => years,
    ),
    67: fiscalPeriods(
        () => 1,
        (periods) => periods,
    ),
    68: (calendar, date, [year]) => calendar.getYear(date) === year,
    69: (calendar, date, [period]) => calendar.getPeriod(date) === period,
    70: (calendar, date, [period, year]) => calendar.getYear(date) === year && calendar.getPeriod(date) === period,
    71: (calendar, date, [period, year]) => date < calendar.getPeriods(year, period)[1],
    72: (calendar, date, [period, year]) => date >= calendar.getPeriods(year, period)[0],
};

/**
 * The conditions on a hierarchy. The numbers are the ones of the component framework:
 * https://learn.microsoft.com/power-apps/developer/component-framework/reference/conditionexpression
 * The `ConditionOperator` of the Dataverse SDK has the same operators in another order.
 */
const hierarchyConditions: { [conditionOperator: number]: (id: string, hierarchy: Hierarchy) => boolean } = {
    75: (id, { above }) => above.has(id),
    76: (id, { under }) => under.has(id),
    77: (id, { under }) => !under.has(id),
    78: (id, { above, root }) => id === root || above.has(id),
    79: (id, { under, root }) => id === root || under.has(id),
};

const NOT_EQUAL = 1;
const IS_NULL = 12;

type LinkedTable = { alias: string; name: string };

/**
 * What the filter of a dataset needs besides the values of a row.
 */
export class QueryContext {
    readonly calendar: FiscalCalendar;
    private readonly db?: MetadataStore;
    private readonly table: string;
    private readonly linkedTables: LinkedTable[];
    private readonly hierarchies = new Map<string, Hierarchy | undefined>();
    private readonly warnings = new Set<string>();

    constructor(db?: MetadataStore, table = '', linkedTables: LinkedTable[] = []) {
        this.calendar = new FiscalCalendar(db?.fiscalYearSettings ?? getDefaultFiscalYearSettings());
        this.db = db;
        this.table = table;
        this.linkedTables = linkedTables;
    }

    /** The linked table with the alias, or else the name */
    findLinkedTable(aliasOrName: string) {
        return (
            this.linkedTables.find(({ alias }) => alias === aliasOrName) ??
            this.linkedTables.find(({ name }) => name === aliasOrName)
        );
    }

    /** The hierarchy of the row that a condition refers to. It is the same for all the rows, so it is read once. */
    getHierarchy(row: Row, column: string, rootId: string, linkedTable?: LinkedTable) {
        if (!this.db) return undefined;
        const prefix = linkedTable ? `${linkedTable.alias}.` : '';
        const table = getReferencedTable(this.db, linkedTable?.name ?? this.table, column, row, prefix);
        if (!table) return undefined;
        const key = JSON.stringify([table, rootId]);
        if (!this.hierarchies.has(key)) this.hierarchies.set(key, getHierarchy(this.db, table, rootId));
        return this.hierarchies.get(key);
    }

    /** Warns once for every query, instead of once for every row */
    ignore(column: string, reason: string): true {
        const warning = `The filter on '${column}' is ignored: ${reason}`;
        if (!this.warnings.has(warning)) {
            this.warnings.add(warning);
            console.warn(warning);
        }
        return true;
    }
}

const matchesCondition = (row: Row, expression: ConditionExpression, context: QueryContext) => {
    const { attributeName, conditionOperator, value: expected, entityAliasName } = expression;
    const linkedTable = entityAliasName ? context.findLinkedTable(entityAliasName) : undefined;
    if (entityAliasName && !linkedTable) {
        return context.ignore(attributeName, `there is no linked entity with the alias '${entityAliasName}'`);
    }

    const value = toComparable(row[linkedTable ? `${linkedTable.alias}.${attributeName}` : attributeName], 'id');
    if (conditionOperator === IS_NULL) return isEmpty(value);

    const condition = conditions[conditionOperator];
    const fiscalCondition = fiscalConditions[conditionOperator];
    const hierarchyCondition = hierarchyConditions[conditionOperator];
    if (!condition && !fiscalCondition && !hierarchyCondition) {
        return context.ignore(attributeName, `operator ${conditionOperator} is not mocked`);
    }
    if (isEmpty(value)) return conditionOperator === NOT_EQUAL;

    const expectedValues = [expected].flat().map((item) => `${item}`);
    if (fiscalCondition) return fiscalCondition(context.calendar, toDate(value), expectedValues.map(Number));
    if (hierarchyCondition) {
        const hierarchy = context.getHierarchy(row, attributeName, expectedValues[0], linkedTable);
        return hierarchy
            ? hierarchyCondition(toKey(value) as string, hierarchy)
            : context.ignore(attributeName, 'it does not refer to a table with a hierarchical relationship');
    }
    return condition(value, expectedValues[0], expectedValues);
};

/**
 * Evaluates the filter of a dataset on a row.
 */
export const matchesFilter = (row: Row, filter: FilterExpression, context = new QueryContext()): boolean => {
    const results = [
        ...(filter.conditions ?? []).map((condition) => () => matchesCondition(row, condition, context)),
        ...(filter.filters ?? []).map((child) => () => matchesFilter(row, child, context)),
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
export const sortRows = <T extends { row: Row }>(rows: T[], sorting: SortStatus[]): T[] =>
    [...rows].sort((row1, row2) => {
        for (const { name, sortDirection } of sorting) {
            const result = compareValues(row1.row[name], row2.row[name]);
            if (result !== 0 && sortDirection !== -1) return sortDirection === 1 ? -result : result;
        }
        return 0;
    });
