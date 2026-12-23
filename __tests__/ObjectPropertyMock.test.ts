/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { describe, expect, it } from '@jest/globals';
import { ComponentFrameworkMockGenerator, ImagePropertyMock, ObjectPropertyMock } from '../src';

interface IInputs {
    image: ComponentFramework.PropertyTypes.Property;
    data: ComponentFramework.PropertyTypes.Property;
}
class Control implements ComponentFramework.StandardControl<IInputs, { data?: any }> {
    outputs = {};
    init() {
        // Nothing to initialize
    }
    updateView() {
        // Nothing to render
    }
    getOutputs() {
        return this.outputs;
    }
    destroy() {
        // Nothing to clean up
    }
}
const image = { fileUrl: 'https://shko.online/logo.png' };

describe('ObjectPropertyMock and ImagePropertyMock', () => {
    const create = () =>
        new ComponentFrameworkMockGenerator<IInputs, { data?: any }>(Control, {
            image: ImagePropertyMock,
            data: ObjectPropertyMock,
        });

    it('are empty until they get a value', () => {
        const mockGenerator = create();
        mockGenerator.ExecuteInit();
        expect(mockGenerator.context.parameters.image.raw).toBeNull();
        expect(mockGenerator.context.parameters.image.type).toEqual('Image');
        expect(mockGenerator.context.parameters.data.type).toEqual('Object');
    });

    it('pass the value to the control', () => {
        const mockGenerator = create();
        mockGenerator.context._SetCanvasItems({ image, data: { items: [1, 2] } });
        mockGenerator.ExecuteInit();
        expect(mockGenerator.context.parameters.image.raw).toEqual(image);
        expect(mockGenerator.context.parameters.data.raw).toEqual({ items: [1, 2] });
    });

    it('can be changed with UpdateValues, _SetValue and the outputs', () => {
        const mockGenerator = create();
        mockGenerator.context._SetCanvasItems({ image, data: null });
        mockGenerator.ExecuteInit();
        mockGenerator.UpdateValues({ image: { fileUrl: 'other.png' } });
        expect(mockGenerator.context.updatedProperties).toEqual(['image', 'parameters']);
        mockGenerator.ExecuteUpdateView();
        expect(mockGenerator.context.parameters.image.raw).toEqual({ fileUrl: 'other.png' });
        mockGenerator.context._parameters.image._SetValue(null);
        (mockGenerator.control as unknown as Control).outputs = { data: ['a', 'b'] };
        mockGenerator.notifyOutputChanged();
        expect(mockGenerator.context.parameters.image.raw).toBeNull();
        expect(mockGenerator.context.parameters.data.raw).toEqual(['a', 'b']);
    });
});
