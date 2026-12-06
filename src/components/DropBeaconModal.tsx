import { useEffect, useState } from 'preact/hooks';
import { CHALLENGE_TEMPLATES, type StarterCardSpec } from '../lib/templates';
import { searchAddresses, type AddressHit } from '../lib/geocoder';
import type { Challenge, NhsStepId } from '../lib/types';
import { QuarterHourPicker, defaultUpcomingSlotIso } from './QuarterHourPicker';

interface Props {
  pickedLat: number;
  pickedLng: number;
  hasCustomPin: boolean;
  hidden?: boolean;
  cloneFrom?: Challenge | null;
  onStartPickOnMap: () => void;
  onUseGpsPin: () => void;
  onSelectAddressCoords: (lat: number, lng: number) => void;
  onClose: () => void;
  onCreate: (data: {
    title: string;
    goal: string;
    template_key: string;
    place_label: string;
    lat: number;
    lng: number;
    nhs_steps: NhsStepId[];
    starts_at: string | null;
    duration_mins: number;
    backup_plan: string;
    accessibility_tags: string[];
    starterCards: StarterCardSpec[];
  }) => Promise<void>;
}

export function DropBeaconModal({
  pickedLat,
  pickedLng,
  hasCustomPin,
  hidden,
  cloneFrom,
  onStartPickOnMap,
  onUseGpsPin,
  onSelectAddressCoords,
  onClose,
  onCreate,
}: Props) {
  const [templateKey, setTemplateKey] = useState(cloneFrom?.template_key || CHALLENGE_TEMPLATES[0].key);
  const [title, setTitle] = useState(cloneFrom ? cloneFrom.title + ' (Round 2)' : '');
  const [placeLabel, setPlaceLabel] = useState(cloneFrom?.place_label || '');
  const [goal, setGoal] = useState(cloneFrom?.goal || '');
  const [isUndated, setIsUndated] = useState(true);
  const [startsAt, setStartsAt] = useState(function () {
    return defaultUpcomingSlotIso();
  });
  const [durationMins, setDurationMins] = useState(cloneFrom?.duration_mins || 90);

  const [addressQuery, setAddressQuery] = useState('');
  const [searchingAddr, setSearchingAddr] = useState(false);
  const [addrHits, setAddrHits] = useState<AddressHit[]>([]);
  const [addrStatus, setAddrStatus] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    function () {
      if (cloneFrom && !title) {
        setTitle(cloneFrom.title + ' (Round 2)');
      }
    },
    [cloneFrom]
  );

  const selectedTemplate =
    CHALLENGE_TEMPLATES.find(function (t) {
      return t.key === templateKey;
    }) || CHALLENGE_TEMPLATES[0];

  async function handleAddressSearch() {
    const q = addressQuery.trim();
    if (q.length < 2) return;
    setSearchingAddr(true);
    setAddrStatus(null);
    try {
      const hits = await searchAddresses(q, pickedLat, pickedLng);
      setAddrHits(hits);
      if (hits.length === 0) {
        setAddrStatus('No matching address found — try a nearby park, road, or postcode.');
      }
    } finally {
      setSearchingAddr(false);
    }
  }

  function handlePickAddressHit(hit: AddressHit) {
    onSelectAddressCoords(hit.lat, hit.lng);
    setAddressQuery(hit.label);
    setAddrHits([]);
    setAddrStatus('Pinned: ' + hit.label);
    if (!placeLabel.trim()) {
      setPlaceLabel(hit.label.slice(0, 100));
    }
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanPlace = placeLabel.trim();
    if (cleanTitle.length < 3 || cleanPlace.length < 2) {
      setError('Add a title (3+ chars) and public meeting spot.');
      return;
    }
    const rawGoal = goal.trim();
    const safeGoal = rawGoal.length >= 3 ? rawGoal : cleanTitle;

    setBusy(true);
    setError(null);
    try {
      await onCreate({
        title: cleanTitle,
        goal: safeGoal,
        template_key: selectedTemplate.key,
        place_label: cleanPlace,
        lat: pickedLat,
        lng: pickedLng,
        nhs_steps: cloneFrom?.nhs_steps || selectedTemplate.defaultSteps,
        starts_at: isUndated || !startsAt ? null : startsAt,
        duration_mins: durationMins,
        backup_plan: selectedTemplate.defaultBackup,
        accessibility_tags: [],
        starterCards: selectedTemplate.starterCards,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create challenge.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      class="modal-backdrop"
      style={hidden ? { display: 'none' } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Drop a challenge"
    >
      <div class="modal-card">
        <div class="modal-head">
          <h2>Drop a Challenge</h2>
          <button type="button" class="sheet-close static-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {/* Location Picker: Address search box above Pick on Map & Use My GPS */}
        <div class="pin-picker-box">
          <div class="field-label">
            Address or Place
            <div class="addr-search-row">
              <input
                type="search"
                class="paper-input"
                placeholder="Search address, park or postcode..."
                value={addressQuery}
                onInput={function (e) {
                  setAddressQuery((e.target as HTMLInputElement).value);
                }}
                onKeyDown={function (e) {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddressSearch();
                  }
                }}
              />
              <button
                type="button"
                class="btn-pill-action"
                disabled={searchingAddr || addressQuery.trim().length < 2}
                onClick={handleAddressSearch}
              >
                {searchingAddr ? '...' : 'Find'}
              </button>
            </div>
          </div>

          {addrHits.length > 0 && (
            <ul class="addr-results" role="listbox" aria-label="Address suggestions">
              {addrHits.map(function (hit, idx) {
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      class="addr-hit-btn"
                      onClick={function () {
                        handlePickAddressHit(hit);
                      }}
                    >
                      {hit.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {addrStatus && <div class="addr-status">{addrStatus}</div>}

          <div class="pin-btn-row">
            <button type="button" class="btn-pill-action" onClick={onStartPickOnMap}>
              Pick on Map
            </button>
            <button type="button" class="btn-pill-subtle" onClick={onUseGpsPin}>
              Use My GPS
            </button>
          </div>

          <div class="pin-coords">
            <span class="small muted">{hasCustomPin ? 'Pin set' : 'Map centre'}</span>
            <span class="small muted">
              {pickedLat.toFixed(4)}, {pickedLng.toFixed(4)}
            </span>
          </div>
        </div>

        {error && <div class="paper-notice error">{error}</div>}

        <form class="stack-form" onSubmit={handleSubmit}>
          <label class="field-label">
            Type
            <select
              class="paper-input"
              value={templateKey}
              onChange={function (e) {
                const k = (e.target as HTMLSelectElement).value;
                setTemplateKey(k);
                const tpl = CHALLENGE_TEMPLATES.find(function (t) {
                  return t.key === k;
                });
                if (tpl) setDurationMins(tpl.defaultDuration);
              }}
            >
              {CHALLENGE_TEMPLATES.map(function (t) {
                return (
                  <option value={t.key} key={t.key}>
                    {t.name}
                  </option>
                );
              })}
            </select>
          </label>

          <label class="field-label">
            Title
            <input
              type="text"
              class="paper-input"
              maxLength={80}
              placeholder="e.g. Saturday Canal Sweep"
              value={title}
              onInput={function (e) {
                setTitle((e.target as HTMLInputElement).value);
              }}
              required
            />
          </label>

          <label class="field-label">
            Public Meeting Spot
            <input
              type="text"
              class="paper-input"
              maxLength={100}
              placeholder="e.g. Mile End Lock Footbridge"
              value={placeLabel}
              onInput={function (e) {
                setPlaceLabel((e.target as HTMLInputElement).value);
              }}
              required
            />
          </label>

          <label class="field-label">
            Short Note (optional)
            <input
              type="text"
              class="paper-input"
              maxLength={160}
              placeholder="e.g. Clear 800m of towpath & share tea"
              value={goal}
              onInput={function (e) {
                setGoal((e.target as HTMLInputElement).value);
              }}
            />
          </label>

          <label class="self-check">
            <input
              type="checkbox"
              checked={isUndated}
              onChange={function (e) {
                const nextUndated = (e.target as HTMLInputElement).checked;
                setIsUndated(nextUndated);
                if (!nextUndated && !startsAt) {
                  setStartsAt(defaultUpcomingSlotIso());
                }
              }}
            />
            <span>Leave undated (squad picks time)</span>
          </label>

          {!isUndated && (
            <div class="field-label">
              Date & Time (15-min steps)
              <QuarterHourPicker
                value={startsAt}
                onChange={setStartsAt}
                ariaLabel="Challenge date and time"
              />
            </div>
          )}

          <button type="submit" class="btn-tactile full-width" disabled={busy}>
            {busy ? 'Dropping...' : 'Drop Challenge'}
          </button>
        </form>
      </div>
    </div>
  );
}
