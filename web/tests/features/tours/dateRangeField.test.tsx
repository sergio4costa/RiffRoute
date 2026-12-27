import { fireEvent, render, screen } from "@testing-library/react";
import { DateRangeField } from "@/features/tours/components/DateRangeField";

it("disables past days but permits today and future dates", () => {
  jest.useFakeTimers().setSystemTime(new Date(2027, 0, 15, 12));
  const onChange = jest.fn();
  const { container } = render(<DateRangeField range={undefined} onChange={onChange} />);
  fireEvent.click(screen.getByText("Choose your dates"));
  const yesterday = container.querySelector('[data-day="2027-01-14"] button');
  const today = container.querySelector('[data-day="2027-01-15"] button');
  const tomorrow = container.querySelector('[data-day="2027-01-16"] button');
  expect(yesterday).toBeDisabled();
  expect(today).toBeEnabled();
  expect(tomorrow).toBeEnabled();
  if (today !== null) fireEvent.click(today);
  expect(onChange).toHaveBeenCalled();
  jest.useRealTimers();
});
