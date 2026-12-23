/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
    ComponentFrameworkMockGenerator,
    LookupPropertyMock,
    StringPropertyMock,
} from '../src';

interface IInputs {
    text: ComponentFramework.PropertyTypes.StringProperty;
    lookup: ComponentFramework.PropertyTypes.LookupProperty;
}
interface IOutputs {
    text?: string;
    lookup?: ComponentFramework.LookupValue[];
}

const contact = { entityType: 'contact', id: '1', name: 'Betim Beja' };

class TestControl implements ComponentFramework.StandardControl<IInputs, IOutputs> {
    static onUpdateView?: (control: TestControl) => void;
    outputs: IOutputs = {};
    updates = 0;
    notifyOutputChanged: () => void;
    init(_context: ComponentFramework.Context<IInputs>, notifyOutputChanged: () => void) {
        this.notifyOutputChanged = notifyOutputChanged;
    }
    updateView() {
        this.updates++;
        TestControl.onUpdateView?.(this);
    }
    getOutputs() {
        return this.outputs;
    }
    destroy() {
        // Nothing to clean up
    }
}

describe('Update cycle', () => {
    let mockGenerator: ComponentFrameworkMockGenerator<IInputs, IOutputs>;
    const control = () => mockGenerator.control as unknown as TestControl;

    beforeEach(() => {
        jest.useFakeTimers();
        TestControl.onUpdateView = undefined;
        mockGenerator = new ComponentFrameworkMockGenerator(TestControl, {
            text: StringPropertyMock,
            lookup: LookupPropertyMock,
        });
        mockGenerator.context._SetCanvasItems({ text: 'initial' });
        mockGenerator.ExecuteInit();
        mockGenerator.ExecuteUpdateView();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        TestControl.onUpdateView = undefined;
    });

    describe('requestRender', () => {
        it('renders once', () => {
            mockGenerator.context.factory.requestRender();
            expect(control().updates).toEqual(1);
            jest.advanceTimersByTime(1000);
            expect(control().updates).toEqual(2);
        });
    });

    describe('UpdateValues', () => {
        it('accepts a lookup value', () => {
            mockGenerator.UpdateValues({ lookup: contact });
            mockGenerator.ExecuteUpdateView();
            expect(mockGenerator.context.parameters.lookup.raw).toEqual([contact]);
            expect(mockGenerator.context.updatedProperties).toEqual(['lookup', 'parameters']);
        });

        it('accepts an array with the lookup value', () => {
            mockGenerator.UpdateValues({ lookup: [contact] as any });
            mockGenerator.ExecuteUpdateView();
            expect(mockGenerator.context.parameters.lookup.raw).toEqual([contact]);
        });

        it.each([[null], [[]]])('clears a lookup with %j', (empty) => {
            mockGenerator.UpdateValues({ lookup: contact });
            mockGenerator.ExecuteUpdateView();
            mockGenerator.UpdateValues({ lookup: empty as any });
            mockGenerator.ExecuteUpdateView();
            expect(mockGenerator.context.parameters.lookup.raw).toEqual([]);
        });

        it('does not report a lookup that did not change', () => {
            mockGenerator.UpdateValues({ lookup: contact });
            mockGenerator.ExecuteUpdateView();
            mockGenerator.UpdateValues({ lookup: { ...contact } });
            expect(mockGenerator.context.updatedProperties).toEqual([]);
        });
    });
});
