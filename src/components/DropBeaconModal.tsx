import { useEffect, useState } from 'preact/hooks';
import { CHALLENGE_TEMPLATES, type StarterCardSpec } from '../lib/templates';
import type { Challenge, NhsStepId } from '../lib/types';

interface Props {
  pickedLat: number;
  pickedLng: number;
  hasCustomPin: boolean;
  hidden?: boolean;
  cloneFrom?: Challenge | null;
  onStartPickOnMap: () => void;
  onUseGpsPin: () => void;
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
  onClose,
  onCreate,
}: Props) {
  const [templateKey, setTemplateKey] = useState(cloneFrom?.template_key || CHALLENGE_TEMPLATES[0].key);
  const [title, setTitle] = useState(cloneFrom ? cloneFrom.title + ' (Round 2)' : '');
  const [placeLabel, setPlaceLabel] = useState(cloneFrom?.place_label || '');
  const [goal, setGoal] = useState(cloneFrom?.goal || '');
  const [isUndated, setIsUndated] = useState(true);
  const [startsAt, setStartsAt] = useState('');
  const [durationMins, setDurationMins] = useState(cloneFrom?.duration_mins || 90);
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

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (title.trim().length < 3 || placeLabel.trim().length < 2) {
      setError('Add a title and public meeting spot.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreate({
        title: title.trim(),
        goal: goal.trim() || title.trim(),
        template_key: selectedTemplate.key,
        place_label: placeLabel.trim(),
        lat: pickedLat,
        lng: pickedLng,
        nhs_steps: cloneFrom?.nhs_steps || selectedTemplate.defaultSteps,
        starts_at: isUndated || !startsAt ? null : new Date(startsAt).toISOString(),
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

        <div class="pin-picker-box">
          <div class="pin-coords">
            <strong>{hasCustomPin ? 'Custom spot selected' : 'Pin at map centre'}</strong>
            <span class="small muted">
              {pickedLat.toFixed(4)}, {pickedLng.toFixed(4)}
            </span>
          </div>
          <div class="pin-btn-row">
            <button type="button" class="btn-pill-action" onClick={onStartPickOnMap}>
              Pick on Map
            </button>
            <button type="button" class="btn-pill-subtle" onClick={onUseGpsPin}>
              Use My GPS
            </button>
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
                setIsUndated((e.target as HTMLInputElement).checked);
              }}
            />
            <span>Leave undated (squad picks time)</span>
          </label>

          {!isUndated && (
            <label class="field-label">
              Date & Time
              <input
                type="datetime-local"
                class="paper-input"
                value={startsAt}
                onInput={function (e) {
                  setStartsAt((e.target as HTMLInputElement).value);
                }}
              />
            </label>
          )}

          <button type="submit" class="btn-tactile full-width" disabled={busy}>
            {busy ? 'Dropping...' : 'Drop Challenge'}
          </button>
        </form>
      </div>
    </div>
  );
}
