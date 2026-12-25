/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ComponentFrameworkMockGenerator, DataSetMock, MetadataDB } from '../src';

type FilterExpression = ComponentFramework.PropertyHelper.DataSetApi.FilterExpression;

const items = () =>
    Array.from({ length: 25 }, (_, i) => ({
        id: `${i}`,
        name: `Row ${`${i}`.padStart(2, '0')}`,
        num: (i * 7) % 25,
        created: new Date(2026, 0, i + 1),
        active: i % 2 === 0,
        city: i < 5 ? 'Tirana' : i < 10 ? 'Durrës' : null,
    }));

const filterBy = (attributeName: string, conditionOperator: number, value: string | string[] = ''): FilterExpression =>
    ({ filterOperator: 0, conditions: [{ attributeName, conditionOperator, value }] }) as FilterExpression;

describe('DataSetMock queries', () => {
    let dataset: DataSetMock;

    beforeEach(() => {
        dataset = new DataSetMock('dataset', new MetadataDB());
        dataset._loading = false;
        dataset._InitItems(items());
    });

    const show = (filter?: FilterExpression) => {
        if (filter) dataset.filtering.setFilter(filter);
        dataset.paging.setPageSize(100);
        dataset.refresh();
        return dataset.sortedRecordIds;
    };

    describe('paging', () => {
        it('returns the first page', () => {
            expect(dataset.sortedRecordIds).toHaveLength(10);
            expect(Object.keys(dataset.records)).toHaveLength(10);
            expect(dataset.paging.totalResultCount).toEqual(25);
            expect(dataset.paging.hasNextPage).toBeTruthy();
            expect(dataset.paging.hasPreviousPage).toBeFalsy();
        });

        it('returns the whole page range by default', () => {
            dataset.paging.loadNextPage();
            expect(dataset.sortedRecordIds).toHaveLength(20);
            expect([dataset.paging.firstPageNumber, dataset.paging.lastPageNumber]).toEqual([1, 2]);
            dataset.paging.loadNextPage();
            expect(dataset.sortedRecordIds).toHaveLength(25);
            expect(dataset.paging.hasNextPage).toBeFalsy();
            dataset.paging.loadNextPage();
            expect(dataset.paging.lastPageNumber).toEqual(3);
        });

        it('can return only the new page', () => {
            dataset.paging.loadNextPage(true);
            expect(dataset.sortedRecordIds[0]).toEqual('10');
            expect(dataset.sortedRecordIds).toHaveLength(10);
            expect(dataset.paging.hasPreviousPage).toBeTruthy();
            dataset.paging.loadPreviousPage(true);
            expect(dataset.sortedRecordIds[0]).toEqual('0');
            expect([dataset.paging.firstPageNumber, dataset.paging.lastPageNumber]).toEqual([1, 1]);
        });

        it('loads an exact page and resets', () => {
            dataset.paging.loadExactPage(3);
            expect(dataset.sortedRecordIds).toEqual(['20', '21', '22', '23', '24']);
            dataset.paging.reset();
            expect(dataset.sortedRecordIds[0]).toEqual('0');
            expect(dataset.paging.lastPageNumber).toEqual(1);
        });

        it('goes back to the last page that exists when there are fewer results', () => {
            dataset.paging.loadExactPage(3);
            dataset.filtering.setFilter(filterBy('city', 0, 'Tirana'));
            dataset.refresh();
            expect(dataset.sortedRecordIds).toHaveLength(5);
            expect(dataset.paging.lastPageNumber).toEqual(1);
        });

        it('applies the page size on the next refresh', () => {
            dataset.paging.setPageSize(5);
            expect(dataset.sortedRecordIds).toHaveLength(10);
            dataset.refresh();
            expect(dataset.sortedRecordIds).toHaveLength(5);
        });
    });

    describe('sorting', () => {
        const sortedBy = (...sorting: ComponentFramework.PropertyHelper.DataSetApi.SortStatus[]) => {
            dataset.sorting = sorting;
            return show().map((id) => dataset.records[id]);
        };

        it('sorts numbers as numbers', () => {
            const numbers = sortedBy({ name: 'num', sortDirection: 0 }).map((record) => record.getValue('num'));
            expect(numbers).toEqual(Array.from({ length: 25 }, (_, i) => i));
        });

        it('sorts dates in descending order', () => {
            expect(sortedBy({ name: 'created', sortDirection: 1 })[0].getRecordId()).toEqual('24');
        });

        it('uses every column of the sorting', () => {
            const ids = sortedBy({ name: 'active', sortDirection: 1 }, { name: 'num', sortDirection: 0 }).map(
                (record) => [record.getValue('active'), record.getValue('num')],
            );
            expect(ids.slice(0, 3)).toEqual([
                [true, 0],
                [true, 1],
                [true, 3],
            ]);
        });

        it('sorts objects by their content', () => {
            dataset._InitItems([
                { id: '30', name: 'Row 30', choice: { value: 2 } },
                { id: '31', name: 'Row 31', choice: { value: 1 } },
            ]);
            dataset.filtering.setFilter(filterBy('id', 8, ['30', '31']));
            const ids = sortedBy({ name: 'choice', sortDirection: 0 }).map((record) => record.getRecordId());
            expect(ids).toEqual(['31', '30']);
        });

        it('puts empty values first in ascending order', () => {
            expect(sortedBy({ name: 'city', sortDirection: 0 })[0].getValue('city')).toBeFalsy();
        });
    });

    describe('filtering', () => {
        it.each<[string, FilterExpression, number]>([
            ['equal, ignoring the case', filterBy('city', 0, 'tirana'), 5],
            ['not equal', filterBy('num', 1, '3'), 24],
            ['greater than', filterBy('num', 2, '20'), 4],
            ['less than', filterBy('num', 3, '10'), 10],
            ['greater or equal', filterBy('num', 4, '20'), 5],
            ['less or equal', filterBy('num', 5, '10'), 11],
            ['like', filterBy('name', 6, 'Row 1%'), 10],
            ['like, with special characters', filterBy('name', 6, 'Row (1_.*'), 0],
            ['in', filterBy('num', 8, ['1', '2', '99']), 2],
            ['null', filterBy('city', 12), 15],
            ['on', filterBy('created', 25, '2026-01-03T12:00:00'), 1],
            ['on or before', filterBy('created', 26, '2026-01-03T00:00:00'), 3],
            ['on or after', filterBy('created', 27, '2026-01-24T12:00:00'), 2],
            ['contains', filterBy('name', 49, 'w 2'), 5],
            ['boolean', filterBy('active', 0, 'true'), 13],
        ])('supports %s', (_name, filter, expected) => {
            expect(show(filter)).toHaveLength(expected);
            expect(dataset.paging.totalResultCount).toEqual(expected);
        });

        it('supports or and child filters', () => {
            const filter = {
                filterOperator: 1,
                conditions: [{ attributeName: 'num', conditionOperator: 0, value: '1' }],
                filters: [
                    {
                        filterOperator: 0,
                        conditions: [
                            { attributeName: 'city', conditionOperator: 0, value: 'Tirana' },
                            { attributeName: 'active', conditionOperator: 0, value: 'true' },
                        ],
                    },
                ],
            } as FilterExpression;
            expect(show(filter)).toHaveLength(4);
        });

        it('supports relative dates', () => {
            jest.useFakeTimers({ now: new Date(2026, 0, 15, 10) });
            const count = (conditionOperator: number, value?: string) =>
                show(filterBy('created', conditionOperator, value)).length;
            expect([count(14), count(15), count(16)]).toEqual([1, 1, 1]);
            expect([count(17), count(33, '3'), count(23), count(22)]).toEqual([8, 4, 25, 0]);
            jest.useRealTimers();
        });

        it('returns all the rows after clearFilter', () => {
            show(filterBy('num', 0, '1'));
            dataset.filtering.clearFilter();
            expect(show()).toHaveLength(25);
        });

        it('warns about an operator that is not supported and ignores the condition', () => {
            const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
            expect(show(filterBy('num', 45, '1'))).toHaveLength(25);
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('45'));
            warn.mockRestore();
        });
    });

    it('delete removes the records and their selection', async () => {
        dataset.setSelectedRecordIds(['1', '2']);
        await dataset.delete(['1']);
        expect(dataset.sortedRecordIds).not.toContain('1');
        expect(dataset.paging.totalResultCount).toEqual(24);
        expect(dataset.getSelectedRecordIds()).toEqual(['2']);
    });
});

describe('DataSetMock in a control', () => {
    interface IInputs {
        records: ComponentFramework.PropertyTypes.DataSet;
    }
    class Grid implements ComponentFramework.StandardControl<IInputs, {}> {
        static onUpdateView?: (context: ComponentFramework.Context<IInputs>) => void;
        updates: [ids: number, loading: boolean, updatedProperties: string[]][] = [];
        init() {
            // Nothing to initialize
        }
        updateView(context: ComponentFramework.Context<IInputs>) {
            const { records } = context.parameters;
            this.updates.push([records.sortedRecordIds.length, records.loading, [...context.updatedProperties]]);
            Grid.onUpdateView?.(context);
        }
        destroy() {
            // Nothing to clean up
        }
    }
    let mockGenerator: ComponentFrameworkMockGenerator<IInputs, {}>;
    const last = () => {
        const { updates } = mockGenerator.control as unknown as Grid;
        return updates[updates.length - 1];
    };

    beforeEach(() => {
        jest.useFakeTimers();
        Grid.onUpdateView = undefined;
        mockGenerator = new ComponentFrameworkMockGenerator<IInputs, {}>(Grid, { records: DataSetMock });
        mockGenerator.context._parameters.records._InitItems(items());
        mockGenerator.ExecuteInit();
        mockGenerator.ExecuteUpdateView();
        jest.runAllTimers();
    });

    afterEach(() => {
        Grid.onUpdateView = undefined;
        jest.useRealTimers();
    });

    it('pushes the new page in another updateView', () => {
        expect(last()).toEqual([10, false, ['records', 'dataset']]);
        mockGenerator.context.parameters.records.paging.loadNextPage();
        expect(last()[0]).toEqual(10);
        jest.runAllTimers();
        expect(last()).toEqual([20, false, ['records', 'dataset']]);
    });

    it('loads again when updateView asks for a refresh while a load ends', () => {
        let asked = false;
        Grid.onUpdateView = ({ parameters: { records } }) => {
            if (!asked && !records.loading) {
                asked = true;
                records.paging.setPageSize(5);
                records.refresh();
            }
        };
        mockGenerator.context.parameters.records.refresh();
        jest.runAllTimers();
        expect(last()).toEqual([5, false, ['records', 'dataset']]);
    });
});
