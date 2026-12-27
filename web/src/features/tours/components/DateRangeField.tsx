"use client";

import { format } from "date-fns";
import { CalendarDays } from "lucide-react";
import { DayPicker, type DateRange } from "react-day-picker";
import { DISPLAY_DATE_FORMAT, ICON_SIZE } from "@/constants";

interface DateRangeFieldProps {
  readonly range: DateRange | undefined;
  readonly onChange: (range: DateRange | undefined) => void;
}

export const DateRangeField = ({ range, onChange }: DateRangeFieldProps) => {
  const label = range?.from === undefined ? "Choose your dates"
    : range.to === undefined ? `${format(range.from, DISPLAY_DATE_FORMAT)} - select an end date`
      : `${format(range.from, DISPLAY_DATE_FORMAT)} - ${format(range.to, DISPLAY_DATE_FORMAT)}`;
  return (
    <div className="space-y-2">
      <p className="field-title">When are you touring? <span>Required</span></p>
      <details className="date-picker">
        <summary className="date-summary" title={label}><CalendarDays size={ICON_SIZE.calendar} aria-hidden="true" /><span>{label}</span></summary>
        <div className="calendar-popover">
          <p className="calendar-help">Select a start date and an end date.</p>
          <DayPicker mode="range" selected={range} onSelect={onChange} disabled={{ before: new Date() }} excludeDisabled />
        </div>
      </details>
    </div>
  );
};
