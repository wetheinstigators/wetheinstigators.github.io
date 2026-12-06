import { useEffect, useState } from 'preact/hooks';
import { CHALLENGE_TEMPLATES } from '../lib/templates';
import { NHS_FIVE_STEPS, type Challenge, type NhsStepId } from '../lib/types';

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
    starterCards: Array<{ kind: string; title: string; is_required: boolean }>;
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
  const [steps, setSteps] = useState<NhsStepId[]>(cloneFrom?.nhs_steps || [1, 2, 4]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preserve form fields cleanly when returning from map pin pick
  useEffect(function () {
    if (cloneFrom && !title) {
      setTitle(cloneFrom.title + ' (Round 2)');
    }
  }, [cloneFrom]);

  const selectedTemplate =
    CHALLENGE_TEMPLATES.find(function (t) {
      return t.key === templateKey;
    }) || CHALLENGE_TEMPLATES[0];

  function toggleStep(id: NhsStepId) {
    if (steps.indexOf(id) !== -1) {
      if (steps.length > 1) {
        setSteps(
          steps.filter(function (s) {
            return s !== id;
          })
        );
      }
    } else {
      setSteps(steps.concat([id]));
    }
  }

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (title.trim().length < 3 || placeLabel.trim().length < 2 || goal.trim().length < 3) {
      setError('Please fill in Title, Public Meeting Spot, and Brief Goal.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreate({
        title: title.trim(),
        goal: goal.trim(),
        template_key: selectedTemplate.key,
        place_label: placeLabel.trim(),
        lat: pickedLat,
        lng: pickedLng,
        nhs_steps: steps,
        starts_at: isUndated || !startsAt ? null : new Date(startsAt).toISOString(),
        duration_mins: durationMins,
        backup_plan: selectedTemplate.defaultBackup,
        accessibility_tags: ['Beginner-Friendly'],
        starterCards: selectedTemplate.starterCards,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create beacon.');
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
      aria-label="Drop a new challenge"
    >
      <div class="modal-card">
        <div class="modal-head">
          <h2>Drop a Challenge</h2>
          <button type="button" class="icon-btn" onClick={onClose} aria-label="Close modal">
            X
          </button>
        </div>

        <p class="small muted no-margin">
          Pick a public spot (park, library, café, community hall). Leave the date blank to post an Open Beacon until a squad forms!
        </p>

        <div class="pin-picker-box">
          <div class="pin-coords">
            <strong>{hasCustomPin ? 'Pin placed on map' : 'Pin at current map centre'}</strong>
            <span class="small muted">
              {pickedLat.toFixed(4)}, {pickedLng.toFixed(4)}
            </span>
          </div>
          <div class="pin-btn-row">
            <button type="button" class="btn-sm" onClick={onStartPickOnMap}>
              Tap Spot on Map
            </button>
            <button type="button" class="btn-secondary btn-compact" onClick={onUseGpsPin}>
              Use My GPS
            </button>
          </div>
        </div>

        {error && <div class="notice error">{error}</div>}

        <form class="stack-form" onSubmit={handleSubmit}>
          <label class="field-label">
            1-Tap Template
            <select
              value={templateKey}
              onChange={function (e) {
                const k = (e.target as HTMLSelectElement).value;
                setTemplateKey(k);
                const tpl = CHALLENGE_TEMPLATES.find(function (t) {
                  return t.key === k;
                });
                if (tpl) {
                  setSteps(tpl.defaultSteps);
                  setDurationMins(tpl.defaultDuration);
                }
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
            Challenge Title *
            <input
              type="text"
              maxLength={80}
              placeholder="e.g. Saturday Canal Litter Sweep"
              value={title}
              onInput={function (e) { setTitle((e.target as HTMLInputElement).value); }}
              required
            />
          </label>

          <label class="field-label">
            Public Meeting Pin Label *
            <input
              type="text"
              maxLength={100}
              placeholder="e.g. Park Bandstand Entrance"
              value={placeLabel}
              onInput={function (e) { setPlaceLabel((e.target as HTMLInputElement).value); }}
              required
            />
          </label>

          <label class="field-label">
            Brief Goal *
            <textarea
              rows={2}
              maxLength={280}
              placeholder="What will the squad do together IRL?"
              value={goal}
              onInput={function (e) { setGoal((e.target as HTMLTextAreaElement).value); }}
              required
            />
          </label>

          <div class="field-label">
            NHS 5 Steps to Mental Wellbeing
            <div class="step-chips">
              {NHS_FIVE_STEPS.map(function (s) {
                const active = steps.indexOf(s.id) !== -1;
                return (
                  <button
                    type="button"
                    key={s.id}
                    class={'filter-chip' + (active ? ' active' : '')}
                    style={active ? { backgroundColor: s.color, borderColor: s.color, color: '#fff' } : {}}
                    onClick={function () { toggleStep(s.id); }}
                  >
                    {s.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <label class="checkbox-row">
            <input
              type="checkbox"
              checked={isUndated}
              onChange={function (e) { setIsUndated((e.target as HTMLInputElement).checked); }}
            />
            <span>Leave undated (Open Beacon — squad picks date)</span>
          </label>

          {!isUndated && (
            <label class="field-label">
              Target Launch Date & Time
              <input
                type="datetime-local"
                value={startsAt}
                onInput={function (e) { setStartsAt((e.target as HTMLInputElement).value); }}
              />
            </label>
          )}

          <button type="submit" class="btn-primary full-width" disabled={busy}>
            {busy ? 'Dropping Challenge...' : isUndated ? 'Drop Open Challenge' : 'Launch Scheduled Challenge'}
          </button>
        </form>
      </div>
    </div>
  );
}
