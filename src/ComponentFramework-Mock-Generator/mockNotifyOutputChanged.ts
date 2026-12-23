/*
    Copyright (c) 2022 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import type { SinonSpy } from 'sinon';
import type { MockGenerator } from './MockGenerator';
import type { ShkoOnline } from '../ShkoOnline';

import {
    DateTimePropertyMock,
    LookupPropertyMock,
    MultiSelectOptionSetPropertyMock,
    PropertyMock,
    PropertyToMock,
} from '../ComponentFramework-Mock/PropertyTypes';
import { arrayEqual } from '../utils';
import { notifyAfterUpdateView } from './updateViewCycle';

/**
 * Compares the value of an update with the current value of a bound property.
 * @returns Whether the value changed, and the value to store: a lookup is stored without the array around it
 */
const compareWithProperty = (property: PropertyMock, value: unknown): { changed: boolean; value: any } => {
    if (property instanceof LookupPropertyMock) {
        const lookup = (Array.isArray(value) ? value[0] : value) as ComponentFramework.LookupValue | null | undefined;
        const current = property.raw?.[0] as ComponentFramework.LookupValue | undefined;
        return {
            changed:
                current?.entityType !== lookup?.entityType ||
                current?.id !== lookup?.id ||
                current?.name !== lookup?.name,
            value: lookup ?? null,
        };
    }
    if (Array.isArray(value) && property instanceof MultiSelectOptionSetPropertyMock) {
        return { changed: !arrayEqual(value as number[], property.raw), value };
    }
    if (value instanceof Date) {
        return { changed: (property as DateTimePropertyMock).raw?.getTime() !== value.getTime(), value };
    }
    return { changed: property.raw !== value, value };
};

/**
 * Mocks the following APIs
 * - {@link ComponentFramework.Mode.setFullScreen}
 * - {@link ComponentFramework.Factory.requestRender}
 * - notifyOutputChanged function
 * @param mockGenerator The generator that controlls the context
 * @param getOutputs The plugin getOutputs function
 * @param executeUpdateView The callback function that triggers UpdateView from the framework
 */
export const mockNotifyOutputChanged = <
    TInputs extends ShkoOnline.PropertyTypes<TInputs>,
    TOutputs extends ShkoOnline.KnownTypes<TOutputs>,
>(
    mockGenerator: MockGenerator<TInputs, TOutputs>,
    getOutputs: SinonSpy<[], TOutputs> | undefined,
    executeUpdateView: () => void,
) => {
    mockGenerator.context.factory.requestRender.callsFake(() => {
        setTimeout(() => executeUpdateView(), 0);
    });

    mockGenerator.context.mode.setFullScreen.callsFake((value) => {
        mockGenerator.context.updatedProperties = [];
        if (mockGenerator.context.mode._FullScreen !== value) {
            mockGenerator.context.updatedProperties.push(value ? 'fullscreen_open' : 'fullscreen_close');
        }
        mockGenerator.context.mode._FullScreen = value;
        executeUpdateView();
    });

    mockGenerator.UpdateValues.callsFake((items) => {
        mockGenerator.context.updatedProperties = [];
        for (const k in items) {
            if (!(k in mockGenerator.context._parameters)) continue;
            const property = mockGenerator.context._parameters[k as keyof PropertyToMock<TInputs>];
            const { changed, value } = compareWithProperty(property as PropertyMock, items[k]);
            if (!changed) continue;

            mockGenerator.context.updatedProperties.push(k);
            mockGenerator._PendingUpdates.push({
                column: property._boundColumn,
                row: property._boundRow,
                table: property._boundTable,
                value,
            });
        }
        if (mockGenerator.context.updatedProperties.length > 0) {
            mockGenerator.context.updatedProperties.push('parameters');
        }
    });

    const processOutputs = () => {
        const updates = getOutputs?.();
        if (!updates) return;

        mockGenerator.context.updatedProperties = [];
        for (const k in updates) {
            if (k in mockGenerator.context._parameters) {
                const property = mockGenerator.context._parameters[k];
                const { changed, value } = compareWithProperty(property as PropertyMock, updates[k]);
                if (!changed) continue;

                mockGenerator.context.updatedProperties.push(k);
                mockGenerator.metadata.UpdateValue(
                    value,
                    property._boundTable,
                    property._boundColumn,
                    property._boundRow,
                );
            } else if (k in mockGenerator.outputOnlyProperties) {
                mockGenerator.context.updatedProperties.push(k);
            }
        }
        if (mockGenerator.context.updatedProperties.length > 0) {
            mockGenerator.context.updatedProperties.push('parameters');
        }
        executeUpdateView();
        mockGenerator.onOutputChanged?.(updates);
    };

    mockGenerator.notifyOutputChanged.callsFake(() => notifyAfterUpdateView(mockGenerator, processOutputs));
};
