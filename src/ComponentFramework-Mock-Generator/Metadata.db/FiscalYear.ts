/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

/** How the fiscal year is divided */
export type FiscalPeriodTemplate = 'Annually' | 'SemiAnnually' | 'Quarterly' | 'Monthly' | 'FourWeek';

/**
 * The fiscal year settings of the organization
 * https://learn.microsoft.com/power-platform/admin/work-fiscal-year-settings
 */
export interface FiscalYearSettings {
    /** The month the fiscal year starts in, from 1 (January) to 12 (December) */
    startMonth: number;
    /** The day of the month the fiscal year starts on */
    startDay: number;
    /** How the fiscal year is divided */
    periodTemplate: FiscalPeriodTemplate;
    /** Whether a fiscal year is named after the calendar year it starts in, or the one it ends in */
    nameBasedOn: 'StartDate' | 'EndDate';
}

/** A period that starts at the first date and ends before the second one */
export type DateRange = [start: Date, end: Date];

/** The settings of a new environment: the fiscal year is the calendar year, divided in quarters */
export const getDefaultFiscalYearSettings = (): FiscalYearSettings => ({
    startMonth: 1,
    startDay: 1,
    periodTemplate: 'Quarterly',
    nameBasedOn: 'StartDate',
});

const FOUR_WEEKS = 28;
const PERIODS_IN_YEAR: { [template in FiscalPeriodTemplate]: number } = {
    Annually: 1,
    SemiAnnually: 2,
    Quarterly: 4,
    Monthly: 12,
    FourWeek: 13,
};

/**
 * Finds the fiscal years and the fiscal periods of an organization.
 * The periods are numbered from 1 in every year.
 */
export class FiscalCalendar {
    private readonly settings: FiscalYearSettings;
    private readonly periodsInYear: number;

    constructor(settings: FiscalYearSettings) {
        this.settings = settings;
        this.periodsInYear = PERIODS_IN_YEAR[settings.periodTemplate];
    }

    /** The name of the fiscal year of a date */
    getYear(date: Date): number {
        const year = date.getFullYear() + this.nameOffset;
        return date < this.getYearStart(year) ? year - 1 : year;
    }

    /** The number of the fiscal period of a date */
    getPeriod(date: Date): number {
        const year = this.getYear(date);
        let period = this.periodsInYear;
        while (period > 1 && date < this.getPeriodStart(year, period)) period--;
        return period;
    }

    /** A number of fiscal years, starting from the given one */
    getYears(year: number, count = 1): DateRange {
        return [this.getYearStart(year), this.getYearStart(year + count)];
    }

    /**
     * A number of fiscal periods, starting from the given one.
     * The period can be outside of the year: 0 is the last period of the year before.
     */
    getPeriods(year: number, period: number, count = 1): DateRange {
        return [this.getPeriodStart(year, period), this.getPeriodStart(year, period + count)];
    }

    private get nameOffset() {
        const startsWithTheYear = this.settings.startMonth === 1 && this.settings.startDay === 1;
        return this.settings.nameBasedOn === 'EndDate' && !startsWithTheYear ? 1 : 0;
    }

    private getYearStart(year: number): Date {
        return this.addMonths(year, 0);
    }

    private getPeriodStart(year: number, period: number): Date {
        const periodYear = year + Math.floor((period - 1) / this.periodsInYear);
        const index = period - 1 - (periodYear - year) * this.periodsInYear;
        if (this.settings.periodTemplate !== 'FourWeek') {
            return this.addMonths(periodYear, index * (12 / this.periodsInYear));
        }
        const start = this.getYearStart(periodYear);
        return new Date(start.getFullYear(), start.getMonth(), start.getDate() + index * FOUR_WEEKS);
    }

    /** The start of the year plus some months. A month without that day starts on its last one. */
    private addMonths(year: number, months: number): Date {
        const calendarYear = year - this.nameOffset;
        const month = this.settings.startMonth - 1 + months;
        const daysInMonth = new Date(calendarYear, month + 1, 0).getDate();
        return new Date(calendarYear, month, Math.min(this.settings.startDay, daysInMonth));
    }
}
