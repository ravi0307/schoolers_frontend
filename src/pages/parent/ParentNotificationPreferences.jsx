import { useEffect, useMemo, useState } from "react";
import { Info, RotateCcw, Save } from "lucide-react";
import PageHeader from "../../components/ui/PageHeader";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import { ErrorBanner, Pill, Spinner } from "../../components/ui/Primitives";
import { useToast } from "../../context/ToastContext";
import { useApi } from "../../hooks/useApi";
import * as communicationApi from "../../api/communication";
import { apiErrorMessage } from "../../api/client";
import {
  CHANNEL_ORDER,
  PREFERENCE_CATEGORIES,
  categoryLabel,
  channelLabel,
} from "../../utils/parentCommunication";
import comm from "../../components/parent/Communication.module.css";

const EMPTY_CHANNELS = {};

function draftFrom(preferences) {
  const draft = {};
  for (const entry of preferences || []) {
    draft[`${entry.category}:${entry.channel}`] = Boolean(entry.enabled);
  }
  return draft;
}

export default function ParentNotificationPreferences() {
  const toast = useToast();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  const {
    data: response,
    loading,
    error,
    refetch,
    setData,
  } = useApi(() => communicationApi.parentNotificationPreferences(), []);

  useEffect(() => {
    if (response?.preferences) setDraft(draftFrom(response.preferences));
  }, [response]);

  function storeSavedPreferences(updated) {
    // Keep metadata such as channels if the save response only returns
    // preferences; a failed follow-up GET must not restore stale values.
    setData((current) => ({ ...(current || {}), ...updated }));
    setDraft(draftFrom(updated.preferences));
  }

  const entries = useMemo(() => {
    const map = new Map();
    for (const entry of response?.preferences || []) {
      map.set(`${entry.category}:${entry.channel}`, entry);
    }
    return map;
  }, [response]);

  const dirty = useMemo(() => {
    if (!draft) return false;
    return [...entries.entries()].some(([key, entry]) => {
      if (entry.mandatory || !entry.available) return false;
      return draft[key] !== Boolean(entry.enabled);
    });
  }, [draft, entries]);

  function toggle(category, channel) {
    const key = `${category}:${channel}`;
    setDraft((current) => ({ ...current, [key]: !current[key] }));
  }

  function optionalPreferences(values) {
    return [...entries.entries()]
      .filter(([, entry]) => !entry.mandatory && entry.available)
      .map(([key, entry]) => ({
        category: entry.category,
        channel: entry.channel,
        enabled: Boolean(values[key]),
      }));
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const preferences = optionalPreferences(draft);
      const updated = await communicationApi.updateParentNotificationPreferences(preferences);
      storeSavedPreferences(updated);
      toast("Notification preferences saved");
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function resetDefaults() {
    setSaving(true);
    try {
      const defaults = {};
      for (const [key, entry] of entries) {
        if (!entry.mandatory && entry.available) defaults[key] = true;
      }
      const updated = await communicationApi.updateParentNotificationPreferences(
        optionalPreferences(defaults),
      );
      storeSavedPreferences(updated);
      toast("Preferences reset to default");
      refetch();
    } catch (err) {
      toast(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const channels = response?.channels || EMPTY_CHANNELS;
  const hasChannelInfo = Boolean(response?.channels);
  const availableChannels = CHANNEL_ORDER.filter((channel) => channels[channel]?.available);
  const unavailableChannels = CHANNEL_ORDER.filter(
    (channel) => channels[channel] && !channels[channel].available,
  );

  return (
    <main className={comm.page}>
      <PageHeader
        title="Notification Preferences"
        subtitle="Choose how your school reaches you. Critical updates are always delivered in the app."
        action={
          <Button variant="teal" loading={saving} onClick={save}>
            <Save size={16} aria-hidden="true" />
            Save preferences
          </Button>
        }
      />

      <Card className={comm.notice}>
        <Info aria-hidden="true" />
        <div>
          <b>
            {hasChannelInfo
              ? `${availableChannels.length} channel${availableChannels.length === 1 ? "" : "s"} currently available`
              : "Checking available channels"}
          </b>
          <p>
            {hasChannelInfo
              ? availableChannels.length
                ? `${availableChannels.map(channelLabel).join(" and ")} ${availableChannels.length === 1 ? "is" : "are"} active.`
                : "No delivery channel is configured for this school yet."
              : "Loading delivery channel availability."}
            {hasChannelInfo && unavailableChannels.length > 0
              ? ` ${unavailableChannels.map(channelLabel).join(" and ")} ${unavailableChannels.length === 1 ? "is" : "are"} not connected and stay switched off until the school enables a provider.`
              : ""}
          </p>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading || !draft ? (
        <Spinner label="Loading notification preferences" />
      ) : (
        <Card className={comm.preferencesCard}>
          <div className={comm.preferencesTop}>
            <div>
              <h2 className={comm.sectionTitle}>Delivery channels</h2>
              <p className={comm.sectionHint}>
                In-App is mandatory for every category so important notices are never missed.
              </p>
            </div>
            <div className={comm.headerActions}>
              <Button
                variant="outline"
                className={comm.preferenceAction}
                disabled={!dirty || saving}
                onClick={() => setDraft(draftFrom(response?.preferences))}
              >
                <RotateCcw size={15} aria-hidden="true" />
                Discard changes
              </Button>
              <Button
                variant="outline"
                className={comm.preferenceAction}
                disabled={saving}
                onClick={resetDefaults}
              >
                Reset to default
              </Button>
            </div>
          </div>

          <div className={comm.channelNotes}>
            {CHANNEL_ORDER.map((channel) => {
              const info = channels[channel] || {
                available: false,
                reason: "Availability has not been reported by the server.",
              };
              return (
                <div key={channel} className={comm.channelNote}>
                  <b>{channelLabel(channel)}</b>
                  <Pill tone={info.available ? "ok" : "mute"}>
                    {info.available ? "Available" : "Unavailable"}
                  </Pill>
                  {info.reason && <small>{info.reason}</small>}
                </div>
              );
            })}
          </div>

          <div className={comm.tableWrap}>
            <table className={comm.preferenceTable}>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  {CHANNEL_ORDER.map((channel) => (
                    <th scope="col" key={channel}>{channelLabel(channel)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PREFERENCE_CATEGORIES.map((category) => (
                  <tr key={category}>
                    <th scope="row">{categoryLabel(category)}</th>
                    {CHANNEL_ORDER.map((channel) => {
                      const entry = entries.get(`${category}:${channel}`);
                      if (!entry) return <td key={channel}>—</td>;
                      const key = `${category}:${channel}`;
                      const checked = Boolean(draft[key]);
                      const locked = entry.mandatory || !entry.available;
                      const title = entry.mandatory
                        ? "Required for all notifications"
                        : entry.available
                          ? undefined
                          : entry.reason || "This channel is unavailable";
                      return (
                        <td key={channel}>
                          <label className={comm.toggle} title={title}>
                            <input
                              type="checkbox"
                              className={comm.toggleInput}
                              checked={locked ? entry.mandatory : checked}
                              disabled={locked || saving}
                              onChange={() => toggle(category, channel)}
                              aria-label={`${channelLabel(channel)} for ${categoryLabel(category)}`}
                            />
                            <span>
                              {entry.mandatory
                                ? "Always on"
                                : entry.available
                                  ? checked ? "On" : "Off"
                                  : "Unavailable"}
                            </span>
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {response?.preferences?.length === 0 && (
            <EmptyState>Preferences are not configured for this school yet.</EmptyState>
          )}
          {dirty && (
            <p className={comm.unsaved}>You have unsaved changes. Use Save preferences to keep them.</p>
          )}
        </Card>
      )}
    </main>
  );
}
