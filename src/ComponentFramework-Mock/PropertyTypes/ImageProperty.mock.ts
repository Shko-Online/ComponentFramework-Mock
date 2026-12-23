/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import type { ShkoOnline } from '../../ShkoOnline';

import { ObjectPropertyMock } from './ObjectProperty.mock';
import { MetadataDB } from '../../ComponentFramework-Mock-Generator/Metadata.db';

/**
 * The value of a property of type `Image`.
 */
export interface ImageValue {
    fileUrl: string;
    [key: string]: unknown;
}

/**
 * Mocks the properties of type `Image` of the canvas apps.
 */
export class ImagePropertyMock extends ObjectPropertyMock {
    raw: ImageValue | null;
    constructor(propertyName: string, db: MetadataDB, entityMetadata: ShkoOnline.EntityMetadata) {
        super(propertyName, db, entityMetadata);
        this.raw = null;
        this.type = 'Image';
    }
}
