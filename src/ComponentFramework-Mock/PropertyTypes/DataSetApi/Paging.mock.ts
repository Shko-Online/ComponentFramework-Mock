/*
    Copyright (c) 2022 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { stub } from 'sinon';
import type { SinonStub } from 'sinon';

export class PagingMock implements ComponentFramework.PropertyHelper.DataSetApi.Paging {
    /**
     * The page size that will be used from the next refresh.
     */
    _pageSize: number;
    /**
     * Loads the pages between `firstPageNumber` and `lastPageNumber`. Mocked by the dataset.
     */
    _requestLoad?: () => void;
    totalResultCount: number;
    firstPageNumber: number;
    lastPageNumber: number;
    pageSize: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    loadNextPage: SinonStub<[loadOnlyNewPage?: boolean], void>;
    loadPreviousPage: SinonStub<[loadOnlyNewPage?: boolean], void>;
    reset: SinonStub<[], void>;
    setPageSize: SinonStub<[pageSize: number], void>;
    loadExactPage: SinonStub<[pageNumber: number], void>;

    constructor() {
        this.totalResultCount = -1;
        this.firstPageNumber = 1;
        this.lastPageNumber = 1;
        this.hasNextPage = false;
        this.hasPreviousPage = false;
        this._pageSize = 10;
        this.pageSize = 10;
        this.loadNextPage = stub();
        this.loadNextPage.callsFake((loadOnlyNewPage?: boolean) => {
            const { hasNextPage } = this;
            if (hasNextPage) {
                this.lastPageNumber++;
                if (loadOnlyNewPage) this.firstPageNumber = this.lastPageNumber;
                this._requestLoad?.();
            }
            return hasNextPage;
        });
        this.loadPreviousPage = stub();
        this.loadPreviousPage.callsFake((loadOnlyNewPage?: boolean) => {
            const { hasPreviousPage } = this;
            if (hasPreviousPage) {
                this.firstPageNumber--;
                if (loadOnlyNewPage) this.lastPageNumber = this.firstPageNumber;
                this._requestLoad?.();
            }
            return hasPreviousPage;
        });
        this.setPageSize = stub();
        this.setPageSize.callsFake((pageSize: number) => {
            this._pageSize = pageSize;
        });
        this.loadExactPage = stub();
        this.loadExactPage.callsFake((pageNumber: number) => {
            this.firstPageNumber = pageNumber;
            this.lastPageNumber = pageNumber;
            this._requestLoad?.();
        });
        this.reset = stub();
        this.reset.callsFake(() => {
            this.firstPageNumber = 1;
            this.lastPageNumber = 1;
            this._requestLoad?.();
        });
    }

    /**
     * Updates the paging information and returns the rows of the loaded pages.
     * Pages that don't exist anymore, such as after filtering, are replaced by the last one.
     */
    _GetLoadedRows<T>(rows: T[]): T[] {
        this.pageSize = this._pageSize;
        this.totalResultCount = rows.length;
        const pageCount = Math.max(1, Math.ceil(rows.length / this.pageSize));
        this.lastPageNumber = Math.min(Math.max(this.lastPageNumber, 1), pageCount);
        this.firstPageNumber = Math.min(Math.max(this.firstPageNumber, 1), this.lastPageNumber);
        this.hasNextPage = this.lastPageNumber < pageCount;
        this.hasPreviousPage = this.firstPageNumber > 1;
        return rows.slice((this.firstPageNumber - 1) * this.pageSize, this.lastPageNumber * this.pageSize);
    }
}
