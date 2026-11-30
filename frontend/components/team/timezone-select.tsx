'use client';
// Timezone picker: a searchable list of IANA zones when the browser provides them,
// otherwise a plain text field (e.g. "Asia/Kolkata").
import { useMemo } from 'react';
import { Input, Select } from '@/components/ui/form';

const COMMON = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney'];

function allZones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf;
    return typeof fn === 'function' ? fn('timeZone') : [];
  } catch {
    return [];
  }
}

export function TimezoneSelect({ id, value, onChange }: { id?: string; value: string; onChange: (tz: string) => void }) {
  const zones = useMemo(() => {
    const list = allZones();
    if (!list.length) return [];
    return [...new Set([value, ...list].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }, [value]);

  if (!zones.length) {
    return <Input id={id} value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="e.g. Asia/Kolkata" maxLength={64} autoComplete="off" />;
  }
  const common = COMMON.filter((z) => zones.includes(z));
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {common.length ? (
        <optgroup label="Common">
          {common.map((z) => <option key={`c-${z}`} value={z}>{z.replace(/_/g, ' ')}</option>)}
        </optgroup>
      ) : null}
      <optgroup label="All timezones">
        {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
      </optgroup>
    </Select>
  );
}
