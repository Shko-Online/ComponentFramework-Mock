/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import type { MetadataStore } from '../../../ComponentFramework-Mock-Generator/Metadata.db';

import { AttributeType } from '../../../ComponentFramework-Mock-Generator/Metadata.db/AttributeType';

type Column = ComponentFramework.PropertyHelper.DataSetApi.Column;
type LinkEntityExposedExpression = ComponentFramework.PropertyHelper.DataSetApi.LinkEntityExposedExpression;

export interface AddedColumn {
    name: string;
    /** The alias of the linked table in the types of the component framework, or the alias of the column in its docs */
    entityAlias?: string;
}

/** The manifest types of the columns. The others are texts. */
const dataTypes: { [attributeType: number]: string } = {
    [AttributeType.Boolean]: 'TwoOptions',
    [AttributeType.Customer]: 'Lookup.Customer',
    [AttributeType.DateTime]: 'DateAndTime.DateAndTime',
    [AttributeType.Decimal]: 'Decimal',
    [AttributeType.Double]: 'FP',
    [AttributeType.Integer]: 'Whole.None',
    [AttributeType.Lookup]: 'Lookup.Simple',
    [AttributeType.Memo]: 'Multiple',
    [AttributeType.Money]: 'Currency',
    [AttributeType.Owner]: 'Lookup.Owner',
    [AttributeType.Picklist]: 'OptionSet',
    [AttributeType.State]: 'OptionSet',
    [AttributeType.Status]: 'OptionSet',
};

/** The column of a linked table is named `alias.column` */
const getFullName = ({ name, entityAlias }: AddedColumn, linkedEntities: LinkEntityExposedExpression[]) =>
    !name.includes('.') && linkedEntities.some(({ alias }) => alias === entityAlias) ? `${entityAlias}.${name}` : name;

/**
 * Returns the columns of a dataset followed by the ones the control added.
 */
export const addColumns = (
    db: MetadataStore,
    table: string,
    columns: Column[],
    addedColumns: AddedColumn[],
    linkedEntities: LinkEntityExposedExpression[],
): Column[] => {
    const result = [...columns];
    addedColumns.forEach((addedColumn) => {
        const fullName = getFullName(addedColumn, linkedEntities);
        if (result.some(({ name }) => name === fullName)) return;

        const link = linkedEntities.find(({ alias }) => fullName.startsWith(`${alias}.`));
        const columnName = link ? fullName.substring(link.alias.length + 1) : fullName;
        const attribute = db
            .getTableMetadata(link?.name ?? table)
            ?.Attributes?.find(({ LogicalName }) => LogicalName === columnName);
        result.push({
            name: fullName,
            displayName: attribute?.DisplayName || columnName,
            dataType: dataTypes[attribute?.AttributeType as number] ?? 'SingleLine.Text',
            alias: link ? fullName : (addedColumn.entityAlias ?? fullName),
            order: result.reduce((last, { order }) => Math.max(last, order), -1) + 1,
            visualSizeFactor: 1,
        });
    });
    return result;
};
