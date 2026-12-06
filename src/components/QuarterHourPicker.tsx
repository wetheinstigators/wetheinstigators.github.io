const QUARTER_MINS = [0, 15, 30, 45];
const HOURS = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
  12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23,
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

function dayKey(d: Date): string {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function formatDayOption(d: Date): string {
  return WEEKDAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}

export function snapToQuarterHour(date: Date): Date {
  const d = new Date(date.getTime());
  d.setSeconds(0, 0);
  const mins = d.getMinutes();
  const snapped = Math.ceil(mins / 15) * 15;
  if (snapped >= 60) {
    d.setHours(d.getHours() + 1, 0, 0, 0);
  } else {
    d.setMinutes(snapped, 0, 0);
  }
  return d;
}

export function defaultUpcomingSlotIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
}

function buildDayOptions(selectedDate: Date): Array<{ key: string; label: string }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const opts: Array<{ key: string; label: string }> = [];
  const selectedKey = dayKey(selectedDate);
  let hasSelected = false;

  for (let i = 0; i < 90; i++) {
    const d = new Date(today.getTime());
    d.setDate(today.getDate() + i);
    const key = dayKey(d);
    if (key === selectedKey) hasSelected = true;
    opts.push({ key: key, label: formatDayOption(d) });
  }

  if (!hasSelected) {
    opts.unshift({
      key: selectedKey,
      label: WEEKDAYS[selectedDate.getDay()] + ' ' + selectedDate.getDate() + ' ' + MONTHS[selectedDate.getMonth()],
    });
  }

  return opts;
}

interface Props {
  value: string;
  onChange: (iso: string) => void;
  ariaLabel?: string;
}

export function QuarterHourPicker({ value, onChange, ariaLabel }: Props) {
  const parsed = value ? new Date(value) : new Date(defaultUpcomingSlotIso());
  const validDate = isNaN(parsed.getTime()) ? new Date(defaultUpcomingSlotIso()) : parsed;

  const currentDay = dayKey(validDate);
  const currentHour = validDate.getHours();
  const rawMin = validDate.getMinutes();
  const currentMin = QUARTER_MINS.indexOf(rawMin) !== -1 ? rawMin : Math.floor(rawMin / 15) * 15;
  const dayOptions = buildDayOptions(validDate);

  function emit(nextDayKey: string, nextHour: number, nextMin: number) {
    const parts = nextDayKey.split('-');
    const y = Number(parts[0]);
    const m = Number(parts[1]) - 1;
    const d = Number(parts[2]);
    const next = new Date(y, m, d, nextHour, nextMin, 0, 0);
    onChange(next.toISOString());
  }

  return (
    <div class="qh-picker" role="group" aria-label={ariaLabel || 'Date and time'}>
      <select
        class="paper-input qh-day"
        aria-label="Day"
        value={currentDay}
        onChange={function (e) {
          emit((e.target as HTMLSelectElement).value, currentHour, currentMin);
        }}
      >
        {dayOptions.map(function (opt) {
          return (
            <option value={opt.key} key={opt.key}>
              {opt.label}
            </option>
          );
        })}
      </select>

      <select
        class="paper-input qh-hour"
        aria-label="Hour"
        value={currentHour}
        onChange={function (e) {
          emit(currentDay, Number((e.target as HTMLSelectElement).value), currentMin);
        }}
      >
        {HOURS.map(function (h) {
          return (
            <option value={h} key={h}>
              {pad2(h)}
            </option>
          );
        })}
      </select>

      <select
        class="paper-input qh-min"
        aria-label="Minutes"
        value={currentMin}
        onChange={function (e) {
          emit(currentDay, currentHour, Number((e.target as HTMLSelectElement).value));
        }}
      >
        {QUARTER_MINS.map(function (m) {
          return (
            <option value={m} key={m}>
              :{pad2(m)}
            </option>
          );
        })}
      </select>
    </div>
  );
}
