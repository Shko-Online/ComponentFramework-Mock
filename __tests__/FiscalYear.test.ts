/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { DataSetMock, MetadataDB } from '../src';
import { FiscalCalendar, getDefaultFiscalYearSettings } from '../src/ComponentFramework-Mock-Generator/Metadata.db';
import type { FiscalYearSettings } from '../src';

type FilterExpression = ComponentFramework.PropertyHelper.DataSetApi.FilterExpression;

/** The first day of every month, from January 2024 to December 2027 */
const items = () =>
    Array.from({ length: 48 }, (_, i) => {
        const date = new Date(2024, i, 1);
        const id = `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, '0')}`;
        return { id, name: id, date };
    });

const settings = (more: Partial<FiscalYearSettings>) => ({ ...getDefaultFiscalYearSettings(), ...more });

describe('Fiscal filters', () => {
    let fiscalYearSettings: FiscalYearSettings | undefined;

    beforeEach(() => {
        jest.useFakeTimers({ now: new Date(2026, 1, 15, 10) });
        fiscalYearSettings = undefined;
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    /** The first and the last month that match, and how many they are */
    const show = (conditionOperator: number, value?: string | string[]) => {
        const db = new MetadataDB();
        if (fiscalYearSettings) db.fiscalYearSettings = fiscalYearSettings;
        const dataset = new DataSetMock('dataset', db);
        dataset._loading = false;
        dataset._InitItems([...items(), { id: 'empty', name: 'empty', date: null }]);
        dataset.filtering.setFilter({
            filterOperator: 0,
            conditions: [{ attributeName: 'date', conditionOperator, value }],
        } as unknown as FilterExpression);
        dataset.paging.setPageSize(100);
        dataset.refresh();
        const ids = dataset.sortedRecordIds;
        return ids.length > 0 ? [ids[0], ids[ids.length - 1], ids.length] : [];
    };

    it.each([
        [58, 'this fiscal year', undefined, ['2026-01', '2026-12', 12]],
        [59, 'this fiscal period', undefined, ['2026-01', '2026-03', 3]],
        [60, 'next fiscal year', undefined, ['2027-01', '2027-12', 12]],
        [61, 'next fiscal period', undefined, ['2026-04', '2026-06', 3]],
        [62, 'last fiscal year', undefined, ['2025-01', '2025-12', 12]],
        [63, 'last fiscal period', undefined, ['2025-10', '2025-12', 3]],
        [64, 'last 2 fiscal years', '2', ['2024-01', '2025-12', 24]],
        [65, 'last 5 fiscal periods', '5', ['2024-10', '2025-12', 15]],
        [66, 'next 1 fiscal years', '1', ['2027-01', '2027-12', 12]],
        [67, 'next 2 fiscal periods', '2', ['2026-04', '2026-09', 6]],
        [68, 'in fiscal year', '2025', ['2025-01', '2025-12', 12]],
        [69, 'in fiscal period', '2', ['2024-04', '2027-06', 12]],
        [70, 'in fiscal period and year', ['3', '2025'], ['2025-07', '2025-09', 3]],
        [71, 'in or before fiscal period and year', ['1', '2025'], ['2024-01', '2025-03', 15]],
        [72, 'in or after fiscal period and year', ['4', '2026'], ['2026-10', '2027-12', 15]],
        [70, 'without the year', '3', []],
    ])('supports operator %i (%s)', (operator, _name, value, expected) => {
        expect(show(operator, value)).toEqual(expected);
    });

    it('uses the fiscal year settings', () => {
        fiscalYearSettings = settings({ startMonth: 7, periodTemplate: 'Monthly' });
        expect(show(58)).toEqual(['2025-07', '2026-06', 12]);
        expect(show(59)).toEqual(['2026-02', '2026-02', 1]);
        expect(show(68, '2025')).toEqual(['2025-07', '2026-06', 12]);
        expect(show(70, ['12', '2025'])).toEqual(['2026-06', '2026-06', 1]);
        fiscalYearSettings = settings({ startMonth: 7, periodTemplate: 'SemiAnnually', nameBasedOn: 'EndDate' });
        expect(show(58)).toEqual(['2025-07', '2026-06', 12]);
        expect(show(68, '2025')).toEqual(['2024-07', '2025-06', 12]);
        expect(show(70, ['2', '2025'])).toEqual(['2025-01', '2025-06', 6]);
    });

    it('names a calendar year after itself', () => {
        const calendar = new FiscalCalendar(settings({ nameBasedOn: 'EndDate', periodTemplate: 'Annually' }));
        expect(calendar.getYear(new Date(2026, 11, 31))).toEqual(2026);
        expect(calendar.getPeriod(new Date(2026, 11, 31))).toEqual(1);
        expect(calendar.getPeriods(2026, 1)).toEqual([new Date(2026, 0, 1), new Date(2027, 0, 1)]);
    });

    it('has 13 periods of four weeks, where the last one ends with the year', () => {
        const calendar = new FiscalCalendar(settings({ periodTemplate: 'FourWeek' }));
        expect(calendar.getPeriods(2026, 1)).toEqual([new Date(2026, 0, 1), new Date(2026, 0, 29)]);
        expect(calendar.getPeriods(2026, 13)).toEqual([new Date(2026, 11, 3), new Date(2027, 0, 1)]);
        expect(calendar.getPeriods(2026, 0)).toEqual(calendar.getPeriods(2025, 13));
        expect(calendar.getPeriod(new Date(2026, 11, 31))).toEqual(13);
    });

    it('starts on the last day of the months that are too short', () => {
        const calendar = new FiscalCalendar(settings({ startMonth: 8, startDay: 31 }));
        expect(calendar.getYear(new Date(2026, 7, 30))).toEqual(2025);
        expect(calendar.getPeriods(2026, 2)).toEqual([new Date(2026, 10, 30), new Date(2027, 1, 28)]);
    });
});
