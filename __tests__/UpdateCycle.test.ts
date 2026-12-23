/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import * as ReactDOM from 'react-dom';
import {
    ComponentFrameworkMockGenerator,
    ComponentFrameworkMockGeneratorReact,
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

class TestReactControl extends TestControl {
    static last: TestReactControl;
    constructor() {
        super();
        TestReactControl.last = this;
    }
    updateView() {
        super.updateView();
        return createElement('span', {}, this.updates) as any;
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

    describe('notifyOutputChanged', () => {
        it('updates the view immediately when called outside updateView', () => {
            control().outputs = { text: 'changed' };
            control().notifyOutputChanged();
            expect(control().updates).toEqual(2);
            expect(mockGenerator.context.parameters.text.raw).toEqual('changed');
            expect(mockGenerator.onOutputChanged.calledOnceWithExactly({ text: 'changed' })).toBeTruthy();
        });

        it('waits for updateView to finish when called inside it', () => {
            let finished = false;
            const order: string[] = [];
            TestControl.onUpdateView = (current) => {
                order.push('start');
                if (!finished) {
                    current.outputs = { text: 'from updateView' };
                    current.notifyOutputChanged();
                    // State that is saved after the notification, as the DetailsList of the Creator Kit does
                    finished = true;
                }
                order.push('end');
            };
            mockGenerator.ExecuteUpdateView();
            expect(order).toEqual(['start', 'end', 'start', 'end']);
            expect(mockGenerator.context.parameters.text.raw).toEqual('from updateView');
            expect(mockGenerator.onOutputChanged.callCount).toEqual(1);
        });

        it('does not block or overflow the stack when every updateView notifies', () => {
            TestControl.onUpdateView = (current) => current.notifyOutputChanged();
            expect(() => mockGenerator.ExecuteUpdateView()).not.toThrow();
            const updates = control().updates;
            jest.advanceTimersToNextTimer();
            expect(control().updates).toBeGreaterThan(updates);
        });

        it('keeps working after an updateView that throws', () => {
            TestControl.onUpdateView = () => {
                throw new Error('Broken control');
            };
            expect(() => mockGenerator.ExecuteUpdateView()).toThrow('Broken control');
            TestControl.onUpdateView = undefined;
            const updates = control().updates;
            control().notifyOutputChanged();
            expect(control().updates).toEqual(updates + 1);
        });

        it('waits for updateView to finish in virtual controls', () => {
            const generator = new ComponentFrameworkMockGeneratorReact<IInputs, IOutputs>(TestReactControl as any, {
                text: StringPropertyMock,
                lookup: LookupPropertyMock,
            });
            let finished = false;
            TestControl.onUpdateView = (current) => {
                if (!finished) {
                    current.outputs = { text: 'virtual' };
                    current.notifyOutputChanged();
                    finished = true;
                }
            };
            generator.context._SetCanvasItems({ text: 'initial' });
            generator.ExecuteInit();
            const container = document.createElement('div');
            ReactDOM.render(generator.ExecuteUpdateView(), container);
            jest.runOnlyPendingTimers();
            expect(generator.context.parameters.text.raw).toEqual('virtual');
            expect(container.textContent).toEqual('' + TestReactControl.last.updates);
            ReactDOM.unmountComponentAtNode(container);
        });

        it('clears a value when the output is null', () => {
            control().outputs = { text: null as unknown as string };
            control().notifyOutputChanged();
            expect(mockGenerator.context.parameters.text.raw).toBeNull();
            expect(mockGenerator.context.updatedProperties).toContain('text');
        });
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

    describe('setControlState', () => {
        it('replaces the keys that are already saved and keeps the others', () => {
            mockGenerator.context.mode.setControlState({ page: 1, view: 'grid' });
            mockGenerator.context.mode.setControlState({ page: 2 });
            expect(mockGenerator.state).toEqual({ page: 2, view: 'grid' });
        });
    });

    describe('getString', () => {
        it('decodes XML entities', () => {
            mockGenerator.SetControlResource(
                '<root><data name="Title"><value>Rows &amp; columns &lt;all&gt;</value></data></root>',
            );
            expect(mockGenerator.context.resources.getString('Title')).toEqual('Rows & columns <all>');
        });
    });

    describe('security', () => {
        it('is filled in for a column that is not secured', () => {
            expect(mockGenerator.context.parameters.text.security).toEqual({
                editable: true,
                readable: true,
                secured: false,
            });
        });
    });
});
