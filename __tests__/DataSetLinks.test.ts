/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { AttributeType, ComponentFrameworkMockGenerator, DataSetMock, MetadataDB } from '../src';
import type { ShkoOnline } from '../src';

type FilterExpression = ComponentFramework.PropertyHelper.DataSetApi.FilterExpression;
type LinkEntityExposedExpression = ComponentFramework.PropertyHelper.DataSetApi.LinkEntityExposedExpression;

const column = (LogicalName: string, AttributeType: number, more = {}) => ({ LogicalName, AttributeType, ...more });

const contact = {
    LogicalName: 'contact',
    EntitySetName: 'contacts',
    PrimaryIdAttribute: 'contactid',
    PrimaryNameAttribute: 'fullname',
    Attributes: [
        column('contactid', AttributeType.Uniqueidentifier),
        column('fullname', AttributeType.String, { DisplayName: 'Full Name' }),
        column('age', AttributeType.Integer, { DisplayName: 'Age' }),
        column('parentcustomerid', AttributeType.Lookup, { Targets: ['account'] }),
    ],
} as unknown as ShkoOnline.EntityMetadata;

const account = {
    LogicalName: 'account',
    EntitySetName: 'accounts',
    PrimaryIdAttribute: 'accountid',
    PrimaryNameAttribute: 'name',
    Attributes: [
        column('accountid', AttributeType.Uniqueidentifier),
        column('name', AttributeType.String, { DisplayName: 'Account Name' }),
        column('primarycontactid', AttributeType.Lookup, { Targets: ['contact'] }),
        column('parentaccountid', AttributeType.Lookup, { Targets: ['account'] }),
    ],
} as unknown as ShkoOnline.EntityMetadata;

const hierarchy = {
    SchemaName: 'account_parent_account',
    ReferencedEntity: 'account',
    ReferencingEntity: 'account',
    ReferencingAttribute: 'parentaccountid',
    IsHierarchical: true,
};

const lookup = (entityType: string, id?: string) => (id ? { id, entityType, name: id } : null);

/** a1 > (a2 > a4, a3), a5 */
const createDb = () => {
    const db = new MetadataDB();
    db.initMetadata([contact, account]);
    db.initItems({
        '@odata.context': '#contacts',
        value: [
            { contactid: 'c1', fullname: 'Ana', age: 40, parentcustomerid: lookup('account', 'a2') },
            { contactid: 'c2', fullname: 'Beni', age: 20, parentcustomerid: lookup('account', 'a2') },
            { contactid: 'c3', fullname: 'Çelik', age: 30, parentcustomerid: lookup('account', 'a5') },
            { contactid: 'c4', fullname: 'Dea', age: null, parentcustomerid: null },
        ],
    });
    db.initItems({
        '@odata.context': '#accounts',
        value: [
            ['a1', 'One', 'c2', undefined],
            ['a2', 'Two', 'c1', 'a1'],
            ['a3', 'Three', undefined, 'a1'],
            ['a4', 'Four', 'c2', 'a2'],
            ['a5', 'Five', undefined, undefined],
        ].map(([accountid, name, contactId, parentId]) => ({
            accountid,
            name,
            primarycontactid: lookup('contact', contactId),
            parentaccountid: lookup('account', parentId),
        })),
    });
    return db;
};

const primaryContact = (linkType = 'inner'): LinkEntityExposedExpression => ({
    name: 'contact',
    from: 'contactid',
    to: 'primarycontactid',
    linkType,
    alias: 'pc',
});

const employees = (linkType = 'inner'): LinkEntityExposedExpression => ({
    name: 'contact',
    from: 'parentcustomerid',
    to: 'accountid',
    linkType,
    alias: 'emp',
});

const filterBy = (
    attributeName: string,
    conditionOperator: number,
    value?: string | string[],
    entityAliasName?: string,
): FilterExpression =>
    ({
        filterOperator: 0,
        conditions: [{ attributeName, conditionOperator, value, entityAliasName }],
    }) as FilterExpression;

describe('DataSetMock linked tables and hierarchies', () => {
    let db: MetadataDB;
    let dataset: DataSetMock;
    let warn: ReturnType<typeof jest.spyOn>;

    const bind = (table: string) => {
        dataset = new DataSetMock('dataset', db);
        dataset._loading = false;
        dataset._Bind(table, 'dataset');
    };

    beforeEach(() => {
        warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        db = createDb();
        bind('account');
    });

    afterEach(() => {
        warn.mockRestore();
    });

    const show = (filter?: FilterExpression) => {
        if (filter) dataset.filtering.setFilter(filter);
        dataset.refresh();
        return dataset.sortedRecordIds;
    };
    const showSorted = (filter?: FilterExpression) => [...show(filter)].sort();

    describe('linking', () => {
        it('returns copies of the linked tables', () => {
            expect(dataset.linking.getLinkedEntities()).toEqual([]);
            dataset.linking.addLinkedEntity(primaryContact());
            dataset.linking.getLinkedEntities()[0].alias = 'changed';
            expect(dataset.linking.getLinkedEntities()).toEqual([primaryContact()]);
        });

        it('waits for the refresh', () => {
            show();
            dataset.linking.addLinkedEntity(primaryContact());
            expect(dataset.sortedRecordIds).toHaveLength(5);
            expect(showSorted()).toEqual(['a1', 'a2', 'a4']);
        });

        it('returns the rows without a match in an outer link', () => {
            dataset.linking.addLinkedEntity(primaryContact('outer'));
            expect(show()).toHaveLength(5);
            expect(dataset.records['a2'].getValue('pc.fullname')).toEqual('Ana');
            expect(dataset.records['a2'].getFormattedValue('pc.age')).toEqual('40');
            expect(dataset.records['a2'].getValue('name')).toEqual('Two');
            expect(dataset.records['a3'].getValue('pc.fullname')).toBeNull();
            expect(dataset.records['a3'].getFormattedValue('pc.fullname')).toEqual('');
            expect(dataset.records['a3'].getFormattedValue('name')).toEqual('Three');
        });

        it('shows a record once when several linked rows match', () => {
            dataset.linking.addLinkedEntity(employees());
            expect(showSorted()).toEqual(['a2', 'a5']);
            expect(dataset.paging.totalResultCount).toEqual(2);
        });

        it('filters by every linked row that matches', () => {
            dataset.linking.addLinkedEntity(employees());
            expect(show(filterBy('fullname', 0, 'Beni', 'emp'))).toEqual(['a2']);
            expect(dataset.records['a2'].getValue('emp.fullname')).toEqual('Beni');
            expect(show(filterBy('age', 2, '25', 'emp'))).toEqual(['a5', 'a2']);
            expect(dataset.records['a2'].getValue('emp.fullname')).toEqual('Ana');
            expect(show(filterBy('name', 0, 'Five'))).toEqual(['a5']);
        });

        it('finds the rows that are not in a linked table', () => {
            dataset.linking.addLinkedEntity(employees('outer'));
            expect(showSorted(filterBy('contactid', 12, undefined, 'emp'))).toEqual(['a1', 'a3', 'a4']);
        });

        it('sorts by a column of a linked table', () => {
            dataset.linking.addLinkedEntity(primaryContact('outer'));
            dataset.sorting = [
                { name: 'pc.fullname', sortDirection: 1 },
                { name: 'name', sortDirection: 0 },
            ];
            expect(show()).toEqual(['a4', 'a1', 'a2', 'a5', 'a3']);
        });

        it('joins more than one table and generates the missing aliases', () => {
            dataset.linking.addLinkedEntity(primaryContact());
            dataset.linking.addLinkedEntity({ ...employees(), alias: '' });
            expect(dataset.linking.getLinkedEntities()[1].alias).toEqual('contact2');
            expect(show()).toEqual(['a2']);
            expect(dataset.records['a2'].getValue('contact2.fullname')).toEqual('Ana');
        });

        it('adds the same link only once', () => {
            [1, 2].forEach(() => dataset.linking.addLinkedEntity(primaryContact()));
            [1, 2].forEach(() => dataset.linking.addLinkedEntity({ ...employees(), alias: '' }));
            expect(dataset.linking.getLinkedEntities()).toHaveLength(2);
            expect(warn).not.toHaveBeenCalled();
        });

        it('warns about the links that can not be used', () => {
            dataset.linking.addLinkedEntity(primaryContact('not any'));
            dataset.linking.addLinkedEntity(primaryContact());
            dataset.linking.addLinkedEntity({ ...employees(), alias: 'pc' });
            expect(dataset.linking.getLinkedEntities()).toHaveLength(1);
            expect(warn).toHaveBeenCalledTimes(2);

            dataset.linking.addLinkedEntity({ ...employees(), name: 'missing', alias: 'missing' });
            expect(show()).toHaveLength(3);
            expect(warn).toHaveBeenLastCalledWith(expect.stringContaining("table 'missing' is not initialized"));
        });

        it('warns once about a filter on a link that does not exist', () => {
            expect(show(filterBy('fullname', 0, 'Ana', 'pc'))).toHaveLength(5);
            expect(warn).toHaveBeenCalledTimes(1);
        });

        it('finds a linked table by its name', () => {
            dataset.linking.addLinkedEntity(primaryContact());
            expect(show(filterBy('fullname', 0, 'Ana', 'contact'))).toEqual(['a2']);
        });
    });

    describe('addColumn', () => {
        it('adds the columns in the next refresh', () => {
            dataset.addColumn?.('fullname', 'pc');
            dataset.addColumn?.('pc.age', 'Contact age');
            dataset.addColumn?.('name', 'accountName');
            dataset.addColumn?.('name');
            dataset.addColumn?.('other');
            dataset.linking.addLinkedEntity(primaryContact());
            expect(dataset.columns).toEqual([]);
            show();
            expect(dataset.columns.map((c) => [c.name, c.displayName, c.dataType, c.alias, c.order])).toEqual([
                ['pc.fullname', 'Full Name', 'SingleLine.Text', 'pc.fullname', 0],
                ['pc.age', 'Age', 'Whole.None', 'pc.age', 1],
                ['name', 'Account Name', 'SingleLine.Text', 'accountName', 2],
                ['other', 'other', 'SingleLine.Text', 'other', 3],
            ]);
        });
    });

    describe('hierarchy', () => {
        beforeEach(() => {
            db.upsertRelationshipMetadata(hierarchy);
        });

        it.each([
            [75, 'above', 'a4', ['a1', 'a2']],
            [76, 'under', 'a1', ['a2', 'a3', 'a4']],
            [77, 'not under', 'a2', ['a1', 'a2', 'a3', 'a5']],
            [78, 'above or equal', 'a4', ['a1', 'a2', 'a4']],
            [79, 'under or equal', '{A2}', ['a2', 'a4']],
        ])('supports operator %i (%s)', (operator, _name, root, expected) => {
            expect(showSorted(filterBy('accountid', operator, root))).toEqual(expected);
            expect(warn).not.toHaveBeenCalled();
        });

        it('filters by a lookup to a table with a hierarchy', () => {
            expect(showSorted(filterBy('parentaccountid', 79, 'a1'))).toEqual(['a2', 'a3', 'a4']);
            bind('contact');
            expect(showSorted(filterBy('parentcustomerid', 76, 'a1'))).toEqual(['c1', 'c2']);
            expect(showSorted(filterBy('parentcustomerid', 77, 'a1'))).toEqual(['c3']);
        });

        it('filters by the hierarchy of a linked table', () => {
            bind('contact');
            dataset.linking.addLinkedEntity({
                name: 'account',
                from: 'accountid',
                to: 'parentcustomerid',
                linkType: 'inner',
                alias: 'acc',
            });
            expect(showSorted(filterBy('accountid', 76, 'a1', 'acc'))).toEqual(['c1', 'c2']);
        });

        it('finds the table of a lookup by its relationship', () => {
            db.upsertRelationshipMetadata({
                SchemaName: 'account_contact',
                ReferencedEntity: 'account',
                ReferencingEntity: 'contact',
                ReferencingAttribute: 'fullname',
            });
            bind('contact');
            expect(show(filterBy('fullname', 76, 'a1'))).toEqual([]);
            expect(warn).not.toHaveBeenCalled();
        });

        it('ends with a circular reference', () => {
            db.UpdateValue(lookup('account', 'a4'), 'account', 'parentaccountid', 'a1');
            expect(showSorted(filterBy('accountid', 76, 'a1'))).toEqual(['a2', 'a3', 'a4']);
            expect(showSorted(filterBy('accountid', 75, 'a3'))).toEqual(['a1', 'a2', 'a4']);
        });

        it('warns once when the table has no hierarchical relationship', () => {
            db.upsertRelationshipMetadata({ ...hierarchy, IsHierarchical: false });
            expect(show(filterBy('accountid', 76, 'a1'))).toHaveLength(5);
            expect(warn).toHaveBeenCalledTimes(1);
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('hierarchical relationship'));
        });
    });

    it('works with a control', () => {
        jest.useFakeTimers();
        const mockGenerator = new ComponentFrameworkMockGenerator(
            class implements ComponentFramework.StandardControl<{ grid: DataSetMock }, Record<string, never>> {
                init() {}
                updateView(context: ComponentFramework.Context<any>) {
                    const { grid } = context.parameters;
                    if (grid.linking.getLinkedEntities().length > 0) return;
                    grid.linking.addLinkedEntity(primaryContact());
                    grid.addColumn('fullname', 'pc');
                    grid.refresh();
                }
                getOutputs() {
                    return {};
                }
                destroy() {}
            } as any,
            { grid: DataSetMock } as any,
        );
        const grid = (mockGenerator.context.parameters as any).grid as DataSetMock;
        mockGenerator.metadata.initMetadata([contact]);
        mockGenerator.metadata.initItems({
            '@odata.context': '#contacts',
            value: [{ contactid: 'c1', fullname: 'Ana' }],
        });
        grid._InitItems([
            { id: '1', name: 'One', primarycontactid: { id: 'c1', entityType: 'contact', name: 'Ana' } },
            { id: '2', name: 'Two' },
        ]);
        mockGenerator.ExecuteInit();
        mockGenerator.ExecuteUpdateView();
        jest.advanceTimersByTime(1000);
        expect(grid.sortedRecordIds).toEqual(['1']);
        expect(grid.records['1'].getValue('pc.fullname')).toEqual('Ana');
        expect(grid.columns.map(({ name }) => name)).toContain('pc.fullname');
        jest.useRealTimers();
    });
});
