/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import type { ShkoOnline } from '../../ShkoOnline';

import { AttributeType } from './AttributeType';
import { PropertyMock } from './Property.mock';
import { MetadataDB } from '../../ComponentFramework-Mock-Generator/Metadata.db';

/**
 * Mocks the properties of type `Object`, and any other property whose value reaches the control as it is.
 */
export class ObjectPropertyMock extends PropertyMock {
    constructor(propertyName: string, db: MetadataDB, entityMetadata: ShkoOnline.EntityMetadata) {
        const existingAttribute = entityMetadata.Attributes?.find(
            (attribute) => attribute.LogicalName === propertyName,
        );
        const hasColumn = existingAttribute?.AttributeType === AttributeType.Virtual;
        super(
            db,
            entityMetadata.LogicalName,
            existingAttribute && !hasColumn ? `${propertyName}___${++MetadataDB.Collisions}` : propertyName,
        );
        this.type = 'Object';
        this._SetValue.callsFake((value) => {
            this._db.UpdateValue(value, this._boundTable, this._boundColumn, this._boundRow);
        });
        this._Refresh.callsFake(() => {
            const { value } = this._db.GetValueAndMetadata(this._boundTable, this._boundColumn, this._boundRow);
            this.raw = value ?? null;
        });
        if (!hasColumn) {
            entityMetadata.Attributes?.push({
                AttributeType: AttributeType.Virtual,
                EntityLogicalName: entityMetadata.LogicalName,
                LogicalName: this._boundColumn,
            } as ShkoOnline.AttributeMetadata);
        }
    }
}
