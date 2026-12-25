/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import type { MetadataStore } from '../../../ComponentFramework-Mock-Generator/Metadata.db';
import type { Row } from './rowValues';

import { toKey } from './rowValues';

type LinkEntityExposedExpression = ComponentFramework.PropertyHelper.DataSetApi.LinkEntityExposedExpression;

/** The rows of the linked tables that belong to a record, by the alias of the link. `undefined` without a match. */
export type RecordLinks = { [alias: string]: { table: string; id: string } | undefined };

export interface LinkedRow {
    /** The columns of the table, and the ones of the linked tables as `alias.column` */
    row: Row;
    links: RecordLinks;
}

/** The link types that only return the rows with a match */
const INNER_LINKS = new Set(['', 'inner', 'exists', 'in', 'matchfirstrowusingcrossapply', 'natural']);
const OUTER_LINK = 'outer';

export const isSupportedLink = ({ linkType }: LinkEntityExposedExpression) => {
    const type = (linkType ?? '').toLowerCase();
    return type === OUTER_LINK || INNER_LINKS.has(type);
};

const groupByKey = (rows: Row[], column: string) => {
    const groups = new Map<string, Row[]>();
    rows.forEach((row) => {
        const key = toKey(row[column]);
        if (key === undefined) return;
        const group = groups.get(key);
        if (group) group.push(row);
        else groups.set(key, [row]);
    });
    return groups;
};

const joinTable = (db: MetadataStore, rows: LinkedRow[], link: LinkEntityExposedExpression): LinkedRow[] => {
    const { rows: linkedRows, entityMetadata } = db.GetAllRows(link.name);
    const primaryIdAttribute = entityMetadata?.PrimaryIdAttribute || 'id';
    const matches = groupByKey(linkedRows, link.from);
    const isOuter = link.linkType?.toLowerCase() === OUTER_LINK;

    return rows.flatMap(({ row, links }) => {
        const matchedRows = matches.get(toKey(row[link.to]) ?? '') ?? [];
        if (matchedRows.length === 0) {
            return isOuter ? [{ row, links: { ...links, [link.alias]: undefined } }] : [];
        }
        return matchedRows.map((matchedRow) => {
            const joinedRow = { ...row };
            Object.keys(matchedRow).forEach((column) => (joinedRow[`${link.alias}.${column}`] = matchedRow[column]));
            return {
                row: joinedRow,
                links: { ...links, [link.alias]: { table: link.name, id: matchedRow[primaryIdAttribute] } },
            };
        });
    });
};

/**
 * Joins the rows of a dataset with its linked tables. Like in Dataverse, a row is returned
 * once for every combination of the linked rows that match it.
 */
export const linkRows = (
    db: MetadataStore,
    rows: Row[],
    linkedEntities: LinkEntityExposedExpression[],
): LinkedRow[] => {
    let linkedRows: LinkedRow[] = rows.map((row) => ({ row, links: {} }));
    linkedEntities.forEach((link) => {
        if (!db.getTableMetadata(link.name)) {
            console.warn(`The link '${link.alias}' is ignored: the table '${link.name}' is not initialized`);
            return;
        }
        linkedRows = joinTable(db, linkedRows, link);
    });
    return linkedRows;
};
