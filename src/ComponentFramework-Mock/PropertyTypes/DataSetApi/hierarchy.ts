/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import type { MetadataStore } from '../../../ComponentFramework-Mock-Generator/Metadata.db';
import type { Row } from './rowValues';

import { toKey } from './rowValues';

/** The rows above and below a row, without the row itself */
export interface Hierarchy {
    root: string;
    above: Set<string>;
    under: Set<string>;
}

/**
 * The table of the row that a column refers to: the table itself for its id, or the table of the lookup.
 * @param row The columns of the table and, with the prefix, the ones of its linked tables
 */
export const getReferencedTable = (
    db: MetadataStore,
    table: string,
    column: string,
    row: Row,
    prefix = '',
): string | undefined => {
    const metadata = db.getTableMetadata(table);
    if ((metadata?.PrimaryIdAttribute || 'id') === column) return table;
    return (
        row[`${prefix}${column}type`] ??
        row[`${prefix}${column}`]?.entityType ??
        metadata?.ManyToOneRelationships?.find(({ ReferencingAttribute }) => ReferencingAttribute === column)
            ?.ReferencedEntity
    );
};

/** The lookup of the self-referencing relationship that is set as hierarchical */
const getParentColumn = (db: MetadataStore, table: string) =>
    db
        .getTableMetadata(table)
        ?.OneToManyRelationships?.find(
            ({ IsHierarchical, ReferencingEntity }) => IsHierarchical && ReferencingEntity === table,
        )?.ReferencingAttribute;

const readParents = (db: MetadataStore, table: string, parentColumn: string) => {
    const { rows, entityMetadata } = db.GetAllRows(table);
    const primaryIdAttribute = entityMetadata?.PrimaryIdAttribute || 'id';
    const parents = new Map<string, string>();
    const children = new Map<string, string[]>();
    rows.forEach((row) => {
        const id = toKey(row[primaryIdAttribute]);
        const parent = toKey(row[parentColumn]);
        if (id === undefined || parent === undefined) return;
        parents.set(id, parent);
        children.set(parent, [...(children.get(parent) ?? []), id]);
    });
    return { parents, children };
};

/**
 * Finds the rows above and below a row.
 * Returns `undefined` when the table doesn't have a hierarchical relationship.
 */
export const getHierarchy = (db: MetadataStore, table: string, rootId: string): Hierarchy | undefined => {
    const parentColumn = getParentColumn(db, table);
    if (parentColumn === undefined) return undefined;

    const { parents, children } = readParents(db, table, parentColumn);
    const root = toKey(rootId) ?? '';
    const above = new Set<string>();
    const under = new Set<string>();

    // A row is not added twice, so a circular reference ends the search
    let parent = parents.get(root);
    while (parent !== undefined && parent !== root && !above.has(parent)) {
        above.add(parent);
        parent = parents.get(parent);
    }
    const pending = [root];
    while (pending.length > 0) {
        (children.get(pending.pop() as string) ?? [])
            .filter((child) => child !== root && !under.has(child))
            .forEach((child) => {
                under.add(child);
                pending.push(child);
            });
    }
    return { root, above, under };
};
