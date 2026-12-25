/*
    Copyright (c) 2022 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { stub } from 'sinon';
import type { SinonStub } from 'sinon';
import { isSupportedLink } from './linkRows';

type LinkEntityExposedExpression = ComponentFramework.PropertyHelper.DataSetApi.LinkEntityExposedExpression;

const isSameLink = (
    link: LinkEntityExposedExpression,
    { name, from, to, linkType, alias }: LinkEntityExposedExpression,
) =>
    link.name === name &&
    link.from === from &&
    link.to === to &&
    link.linkType === linkType &&
    (!alias || link.alias === alias);

export class LinkingMock implements ComponentFramework.PropertyHelper.DataSetApi.Linking {
    /** The linked tables. They are used in the next refresh of the dataset. */
    _LinkedEntities: LinkEntityExposedExpression[];
    getLinkedEntities: SinonStub<[], LinkEntityExposedExpression[]>;
    addLinkedEntity: SinonStub<[expression: LinkEntityExposedExpression], void>;

    constructor() {
        this._LinkedEntities = [];
        this.addLinkedEntity = stub();
        this.addLinkedEntity.callsFake((expression) => {
            const { _LinkedEntities: links } = this;
            // A control can add the same link in every updateView
            if (links.some((link) => isSameLink(link, expression))) return;

            // Dataverse generates the alias from the name of the table and the position of the link
            const link = { ...expression, alias: expression.alias || `${expression.name}${links.length + 1}` };
            if (!isSupportedLink(link)) {
                console.warn(`The link '${link.alias}' is ignored: link type '${link.linkType}' is not mocked`);
                return;
            }
            if (links.some(({ alias }) => alias === link.alias)) {
                console.warn(`The link '${link.alias}' is ignored: there is another linked entity with this alias`);
                return;
            }
            links.push(link);
        });
        this.getLinkedEntities = stub();
        this.getLinkedEntities.callsFake(() => this._LinkedEntities.map((link) => ({ ...link })));
    }
}
